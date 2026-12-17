"""Adding pictures, links and tracklists to the stat documents, from the shared catalogue
(stats_ingest.catalog, which the API uses too for pictures looked up on demand)."""

from __future__ import annotations

from typing import Any

from stats_ingest.catalog import (
    CATALOG_KEY,
    LOOKUP_BUDGET,
    MIN_GAP_S,
    RUN_LIMIT_S,
    Catalog,
    RateLimited,
    pick_image,
    spotify_fetch,
)

__all__ = [
    "CATALOG_KEY",
    "LOOKUP_BUDGET",
    "LISTS",
    "MIN_GAP_S",
    "RUN_LIMIT_S",
    "Catalog",
    "RateLimited",
    "add_tracklists",
    "enrich",
    "pick_image",
    "spotify_fetch",
]


# Lists that get pictures: stat name -> (kind, the field holding the name).
LISTS = {
    "top_artists": ("artist", "name"),
    "top_tracks": ("track", "name"),
    "top_albums": ("album", "name"),
    "on_repeat": ("track", "track_name"),
    "discoveries": ("artist", "artist_name"),
}
# The windows the app shows most get looked up first; past years and Wrapped last.
WINDOW_ORDER = [
    "4_weeks",
    "today",
    "this_week",
    "this_month",
    "6_months",
    "12_months",
    "this_year",
    "all_time",
]


def _rows(documents: dict[str, dict[str, Any]]) -> list[tuple[tuple, str, str, dict[str, Any]]]:
    """Every row that can have a picture, in the order to look them up: #1 of every recent
    list, then every #2, and so on, then past years."""
    found = []
    for stat_name, doc in documents.items():
        base, _, window = stat_name.partition("#")
        lists = {base: doc["data"]} if base in LISTS else {}
        if base == "wrapped":
            lists = {name: doc["data"].get(name) or [] for name in LISTS}
        if base == "artist":
            # The page's own picture, then its songs' and albums' covers.
            lists = {
                "top_artists": [doc["data"]],
                "top_tracks": doc["data"]["top_tracks"],
                "top_albums": doc["data"].get("top_albums", []),
            }
        if base == "track":
            # A song page: its cover and link.
            lists = {"top_tracks": [doc["data"]]}
        if base == "album":
            # The cover (found through one of its tracks), then its songs' covers.
            lists = {"top_albums": [doc["data"]], "top_tracks": doc["data"]["top_tracks"]}
        past = window not in WINDOW_ORDER
        order = WINDOW_ORDER.index(window) if not past else len(WINDOW_ORDER)
        for name, rows in lists.items():
            kind, name_field = LISTS[name]
            for rank, row in enumerate(rows):
                found.append(((past, rank, order, stat_name), kind, row.get(name_field), row))
    return sorted(found, key=lambda f: f[0])


def enrich(documents: dict[str, dict[str, Any]], catalog: Catalog) -> int:
    """Add `image` and `url` to every list row the catalogue can describe, in place, then
    tracklists to album pages. Returns how many rows got a picture."""
    pictured = 0
    for _, kind, name, row in _rows(documents):
        details = catalog.describe(kind, row.get("track_id"), name)
        row.update(details)
        pictured += bool(details.get("image"))
    add_tracklists(documents, catalog)
    return pictured


def _song(name: str) -> str:
    return " ".join(name.casefold().split())


def add_tracklists(documents: dict[str, dict[str, Any]], catalog: Catalog) -> None:
    """Give each album page the album's songs in order, with your minutes and streams for
    each (0 for songs you've never played). Needs the page's album link, which `enrich` has
    just added; pages without one wait for a later run."""
    pages = [doc["data"] for name, doc in documents.items() if name.startswith("album#")]
    # Your best-ranked albums first, in case the run's lookup budget runs out.
    pages.sort(key=lambda p: min([r for r in p["ranks"].values() if r] or [10**6]))
    for page in pages:
        url = page.get("url")
        songs = catalog.tracklist(url.rstrip("/").rsplit("/", 1)[-1]) if url else None
        if not songs:
            continue
        # Plays are matched by track id, or failing that by name: the same song can have
        # different ids on a single and on the album.
        by_id = {t["track_id"]: t for t in page["top_tracks"] if t.get("track_id")}
        by_name = {_song(t["name"]): t for t in page["top_tracks"]}
        page["tracklist"] = [
            {
                "number": s["number"],
                "disc": s["disc"],
                "name": s["name"],
                "url": f"https://open.spotify.com/track/{s['id']}" if s.get("id") else None,
                "hours": played.get("hours", 0),
                "streams": played.get("streams", 0),
                # Whether the song has its own page (stats_jobs.documents.mark_song_pages).
                "page": played.get("page", False),
                # Your hours on it in each shorter range, for the range buttons.
                "hours_by_range": {
                    window: hours.get(played.get("name"), 0)
                    for window, hours in (page.get("track_hours") or {}).items()
                },
            }
            for s in songs
            for played in [by_id.get(s.get("id")) or by_name.get(_song(s["name"])) or {}]
        ]
