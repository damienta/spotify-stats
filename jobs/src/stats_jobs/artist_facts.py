"""What kind of music each artist makes and how famous they are, for battles.

Spotify no longer says either. Wikidata knows which Wikipedia page belongs to a Spotify artist
id; the page's info box lists their genres, and how often it's read stands in for fame. Free, no
key, and only artist ids and page titles are sent, never anything about anyone's listening.

Kept once for everyone in the shared catalogue file (stats_ingest.catalog), as
`facts`: artist id → {genres, views, checked_at}. Twenty artists take three requests.
"""

from __future__ import annotations

import logging
import re
import time
from collections import Counter
from collections.abc import Callable
from typing import Any

import httpx

from stats_ingest.catalog import Catalog

log = logging.getLogger()

WIKIDATA = "https://www.wikidata.org/w/api.php"
WIKIPEDIA = "https://en.wikipedia.org/w/api.php"
# Wikimedia allows 10 requests a minute from clients that don't give contact details.
USER_AGENT = "listening-stats-bot/1.0"
MIN_GAP_S = 7.0
BATCH = 20
BATCHES_PER_RUN = 4
# A batch is about 25 seconds; never start one the run may not have time to finish and save.
BATCH_NEEDS_S = 60
REFRESH_S = 90 * 24 * 3600
VIEW_DAYS = 60  # The most Wikipedia gives for many pages at once.

Fetch = Callable[[str, dict[str, Any]], dict[str, Any]]


def wiki_fetch(
    http: httpx.Client,
    clock: Callable[[], float] = time.monotonic,
    sleep: Callable[[float], None] = time.sleep,
) -> Fetch:
    """GET from a wiki's API, spaced out. Raises when it refuses, so the run stops asking."""
    last = -MIN_GAP_S

    def fetch(url: str, params: dict[str, Any]) -> dict[str, Any]:
        nonlocal last
        wait = last + MIN_GAP_S - clock()
        if wait > 0:
            sleep(wait)
        last = clock()
        response = http.get(
            url,
            params={**params, "format": "json", "formatversion": 2},
            headers={"User-Agent": USER_AGENT},
        )
        response.raise_for_status()
        body = response.json()
        if "error" in body:  # These come with a 200.
            raise RuntimeError(f"{url}: {body['error'].get('code')}")
        return body

    return fetch


def info_box_genres(wikitext: str) -> list[str]:
    """The genres a page's info box links to, in its order: "hip hop", "contemporary r&b"."""
    text = re.sub(r"<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>", "", wikitext, flags=re.DOTALL)
    # Up to the next "| field =" or the end of the box.
    box = re.search(
        r"^\s*\|\s*genres?\s*=(.*?)(?=^\s*\|\s*[\w ]+=|^\s*\}\}\s*$|\Z)", text, re.S | re.M | re.I
    )
    links = re.findall(r"\[\[([^\]|#]+)", box[1]) if box else []
    return list(dict.fromkeys(re.sub(r"[-–_\s]+", " ", link).strip().lower() for link in links))


def look_up(ids: list[str], fetch: Fetch) -> dict[str, dict[str, Any]]:
    """Genres and monthly page views for each artist id. No page in English means no genres and
    no views.

    shortcut: an artist whose Wikidata entry lacks their Spotify id also counts as having no
    page. Rare for anyone well known; match by name too if someone famous turns up as unknown.
    """
    search = "haswbstatement:" + "|".join(f"P1902={i}" for i in ids)
    found = fetch(WIKIDATA, {"action": "query", "list": "search", "srsearch": search,
                             "srlimit": 50, "srprop": ""})  # fmt: skip
    entries = [hit["title"] for hit in found["query"]["search"]]
    pages: dict[str, str] = {}
    if entries:
        body = fetch(WIKIDATA, {"action": "wbgetentities", "ids": "|".join(entries),
                                "props": "claims|sitelinks", "sitefilter": "enwiki"})  # fmt: skip
        for entity in body["entities"].values():
            page = entity.get("sitelinks", {}).get("enwiki")
            for claim in entity.get("claims", {}).get("P1902", []) if page else []:
                artist_id = claim["mainsnak"].get("datavalue", {}).get("value")
                if artist_id in ids:
                    pages[artist_id] = page["title"]
    read = _read_pages(sorted(set(pages.values())), fetch) if pages else {}
    nothing = {"genres": [], "views": 0}
    return {i: read.get(pages[i], nothing) if i in pages else nothing for i in ids}


def _read_pages(titles: list[str], fetch: Fetch) -> dict[str, dict[str, Any]]:
    params = {"action": "query", "titles": "|".join(titles), "redirects": 1,
              "prop": "pageviews|revisions", "pvipdays": VIEW_DAYS,
              "rvprop": "content", "rvslots": "main", "rvsection": 0}  # fmt: skip
    text: dict[str, str] = {}
    views: dict[str, dict[str, int | None]] = {}
    moved: dict[str, str] = {}
    more: dict[str, Any] = {}
    while True:  # Long answers come in parts.
        body = fetch(WIKIPEDIA, {**params, **more})
        for change in (*body["query"].get("normalized", []), *body["query"].get("redirects", [])):
            moved[change["from"]] = change["to"]
        for page in body["query"]["pages"]:
            if page.get("revisions"):
                text[page["title"]] = page["revisions"][0]["slots"]["main"]["content"]
            views.setdefault(page["title"], {}).update(page.get("pageviews") or {})
        more = body.get("continue") or {}
        if not more:
            break
    counted = {t: [n for n in days.values() if n is not None] for t, days in views.items()}
    if not any(counted.values()):
        # An outage, not twenty unknown artists: don't remember it for months.
        raise RuntimeError("Wikipedia gave no page views")
    facts = {}
    for title in titles:
        final = moved.get(title, title)
        final = moved.get(final, final)
        days = counted.get(final) or [0]
        facts[title] = {
            "genres": info_box_genres(text.get(final, "")),
            "views": round(30 * sum(days) / len(days)),
        }
    return facts


def due(catalog: Catalog, now: float) -> list[str]:
    """Artists still to look up, those with the most songs in the catalogue first, then the ones
    whose fame is getting old. Lead artists only: that's who a play is filed under."""
    leads = Counter(
        track["artists"][0]["id"]
        for track in catalog.tracks.values()
        if track and track.get("artists")
    )
    new = [i for i, _ in leads.most_common() if i not in catalog.facts]
    old = [i for i in leads if catalog.facts.get(i, {}).get("checked_at", now) < now - REFRESH_S]
    return new + sorted(old, key=lambda i: catalog.facts[i]["checked_at"])


def add_facts(catalog: Catalog, fetch: Fetch, seconds_left: Callable[[], float]) -> int:
    """Look up a few batches of artists. Returns how many; stops at the first refusal, keeping
    what it has."""
    now = catalog.clock()
    waiting = due(catalog, now)[: BATCH * BATCHES_PER_RUN]
    added = 0
    for start in range(0, len(waiting), BATCH):
        if seconds_left() < BATCH_NEEDS_S:
            break
        batch = waiting[start : start + BATCH]
        try:
            found = look_up(batch, fetch)
        except Exception:
            log.exception("looking up artists on Wikipedia failed; stopping for this run")
            break
        for artist_id, facts in found.items():
            catalog.facts[artist_id] = {**facts, "checked_at": now}
        catalog.changed = True
        added += len(batch)
    return added
