"""Pictures and links for the top lists, from Spotify's catalogue, cached in S3.

Spotify only lets this app (in development mode) look tracks and artists up one at a time, and
no longer returns genres. So each track and artist is looked up once, ever, and kept in one
JSON file shared by every user: `catalog/spotify.json` in the data bucket.

Lookups are steady rather than bursts, because bursts are what made Spotify ask to back off
for nearly a day: at least `MIN_GAP_S` apart, at most `LOOKUP_BUDGET` a run and none after
`RUN_LIMIT_S`, with each user given a fair share (`share`) so the first user in the loop
can't use the whole run. Anything left over gets its picture on a later run. When Spotify
does say to back off, the file remembers until when, and no run asks again before then.

Pictures are Spotify's own image URLs (i.scdn.co), not copies: Spotify wants apps to show its
artwork from its servers.

    track id  → album cover, track and album links, the artists' ids, the year it came out
    artist id → artist photo and link (found through the artist's most-played track)
    album id  → the album's tracklist in order (for album pages; the id comes from a track's
                album link)

The file also holds `facts`, each artist's genres and fame, which come from Wikipedia
(stats_jobs.artist_facts).
"""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Callable
from typing import Any

import httpx

from stats_ingest.spotify import API_URL, SpotifyConfig, app_token

log = logging.getLogger()

CATALOG_KEY = "catalog/spotify.json"
# Pictures the API looked up on demand, one small file each, and its record of Spotify asking
# to back off. The stats job merges them into CATALOG_KEY and deletes them, so the API never
# writes the shared file (and can't race the job for it).
FOUND_PREFIX = "catalog/found/"
PAUSED_KEY = f"{FOUND_PREFIX}paused.json"
KINDS = ("tracks", "artists", "albums")
# What `_remembered` returns when there's nothing remembered (None means "Spotify doesn't
# know it").
MISSING = object()
# About one lookup a second for a couple of minutes an hour: steady, and well inside the
# stats job's 5-minute timeout.
LOOKUP_BUDGET = 150
MIN_GAP_S = 1.0
RUN_LIMIT_S = 150
# Each user's share is at least this many, so everyone's top items get pictures first.
MIN_SHARE = 10
# Longer waits than this end the run's lookups rather than stall the stats job.
MAX_RETRY_AFTER_S = 5
IMAGE_SIZE = 300

Fetch = Callable[[str], dict[str, Any] | None]


class RateLimited(Exception):
    def __init__(self, message: str, wait_s: float = 0) -> None:
        super().__init__(message)
        self.wait_s = wait_s


def spotify_fetch(
    http: httpx.Client,
    config: SpotifyConfig,
    gap_s: float = MIN_GAP_S,
    clock: Callable[[], float] = time.monotonic,
    sleep: Callable[[float], None] = time.sleep,
) -> Fetch:
    """GET a catalogue path such as `/tracks/<id>` as the app. None when it doesn't exist.
    Requests are at least `gap_s` apart; time spent building stats in between counts."""
    token = app_token(http, config)
    last = -gap_s

    def fetch(path: str) -> dict[str, Any] | None:
        nonlocal token, last
        for _ in range(3):
            wait = last + gap_s - clock()
            if wait > 0:
                sleep(wait)
            last = clock()
            if token.expired(time.time()):
                token = app_token(http, config)
            response = http.get(
                f"{API_URL}{path}", headers={"Authorization": f"Bearer {token.access_token}"}
            )
            if response.status_code == 429:
                wait = float(response.headers.get("Retry-After", "1"))
                if wait > MAX_RETRY_AFTER_S:
                    raise RateLimited(f"Spotify asked to wait {wait:.0f} s", wait)
                sleep(wait)
                continue
            if response.status_code in (400, 404):
                return None
            response.raise_for_status()
            return response.json()
        raise RateLimited("still rate limited", MAX_RETRY_AFTER_S)

    return fetch


def pick_image(images: list[dict[str, Any]] | None) -> str | None:
    """The smallest picture at least IMAGE_SIZE wide, or the biggest there is."""
    if not images:
        return None
    by_width = sorted(images, key=lambda i: i.get("width") or 0)
    big_enough = [i for i in by_width if (i.get("width") or 0) >= IMAGE_SIZE]
    return (big_enough[0] if big_enough else by_width[-1])["url"]


def _year(album: dict[str, Any]) -> int | None:
    """The year an album came out ("1981-12"). A compilation's says nothing about its songs."""
    released = str(album.get("release_date") or "")[:4]
    if album.get("album_type") == "compilation" or not released.isdigit():
        return None
    return int(released) or None  # Spotify says "0000" when it doesn't know.


def _track_entry(track: dict[str, Any]) -> dict[str, Any]:
    album = track.get("album") or {}
    return {
        "url": (track.get("external_urls") or {}).get("spotify"),
        "album_url": (album.get("external_urls") or {}).get("spotify"),
        "image": pick_image(album.get("images")),
        "artists": [{"id": a["id"], "name": a["name"]} for a in track.get("artists", [])],
        "year": _year(album),
    }


def _tracklist_entry(body: dict[str, Any]) -> list[dict[str, Any]]:
    # One page of up to 50 tracks covers all but the longest box sets.
    return [
        {
            "number": t.get("track_number"),
            "disc": t.get("disc_number") or 1,
            "name": t["name"],
            "id": t.get("id"),
        }
        for t in body.get("items", [])
    ]


def _artist_entry(artist: dict[str, Any]) -> dict[str, Any]:
    return {
        "url": (artist.get("external_urls") or {}).get("spotify"),
        "image": pick_image(artist.get("images")),
    }


class Catalog:
    def __init__(
        self,
        fetch: Fetch,
        tracks: dict[str, Any] | None = None,
        artists: dict[str, Any] | None = None,
        budget: int = LOOKUP_BUDGET,
        paused_until: float = 0,
        clock: Callable[[], float] = time.time,
        time_limit_s: float | None = None,
    ) -> None:
        self.fetch = fetch
        self.clock = clock
        # Unix time before which Spotify asked not to be asked again.
        self.paused_until = paused_until
        self.changed = False
        # A cached None means Spotify doesn't know the id, so it isn't asked again.
        self.tracks: dict[str, Any] = tracks or {}
        self.artists: dict[str, Any] = artists or {}
        self.albums: dict[str, Any] = {}
        self.facts: dict[str, Any] = {}
        self.budget = budget
        # The current user's share of the budget (see `share`); the whole budget until set.
        self.limit = budget
        # No lookups after this (clock time), so a run can't stall on pictures.
        self.deadline = clock() + time_limit_s if time_limit_s is not None else None
        # Files under FOUND_PREFIX merged by `load`, deleted by `save` once they're in the file.
        self.found_keys: list[str] = []
        self.lookups = 0
        # Lookups skipped for budget, time or a pause: pictures still waiting.
        self.deferred = 0
        self.stopped = False

    @classmethod
    def load(cls, s3: Any, bucket: str, fetch: Fetch, budget: int = LOOKUP_BUDGET) -> Catalog:
        try:
            body = json.loads(s3.get_object(Bucket=bucket, Key=CATALOG_KEY)["Body"].read())
        except s3.exceptions.NoSuchKey:
            body = {}
        catalog = cls(
            fetch,
            body.get("tracks"),
            body.get("artists"),
            budget,
            body.get("paused_until", 0),
            time_limit_s=RUN_LIMIT_S,
        )
        catalog.albums = body.get("albums") or {}
        catalog.facts = body.get("facts") or {}
        catalog._merge_found(s3, bucket)
        return catalog

    def _merge_found(self, s3: Any, bucket: str) -> None:
        """Fold in what the API looked up since the last run, and any back-off it was given."""
        for page in s3.get_paginator("list_objects_v2").paginate(
            Bucket=bucket, Prefix=FOUND_PREFIX
        ):
            for obj in page.get("Contents", []):
                key = obj["Key"]
                try:
                    body = json.loads(s3.get_object(Bucket=bucket, Key=key)["Body"].read())
                except Exception:
                    log.exception("reading %s failed", key)
                    continue
                if key == PAUSED_KEY:
                    self.paused_until = max(self.paused_until, float(body["paused_until"]))
                elif body.get("kind") in KINDS:
                    getattr(self, body["kind"]).setdefault(body["id"], body["entry"])
                self.found_keys.append(key)
                self.changed = True

    @property
    def paused(self) -> bool:
        return self.clock() < self.paused_until

    def share(self, users_left: int) -> None:
        """Give the next user their share of what's left of the run's budget: what's left
        split over the users still to go, and never less than MIN_SHARE. Whatever a user
        doesn't need is left for the ones after."""
        left = self.budget - self.lookups
        self.limit = self.lookups + max(MIN_SHARE, left // max(users_left, 1))

    def _can_look_up(self) -> bool:
        if self.stopped or self.paused:
            return False
        if self.deadline is not None and self.clock() >= self.deadline:
            return False
        return self.lookups < min(self.budget, self.limit)

    def save(self, s3: Any, bucket: str) -> None:
        if not self.changed:
            return
        body = json.dumps(
            {
                "tracks": self.tracks,
                "artists": self.artists,
                "albums": self.albums,
                "facts": self.facts,
                "paused_until": self.paused_until,
            },
            ensure_ascii=False,
        )
        s3.put_object(
            Bucket=bucket, Key=CATALOG_KEY, Body=body.encode(), ContentType="application/json"
        )
        self.changed = False
        # Only now they're safely in the file.
        for start in range(0, len(self.found_keys), 1000):
            batch = self.found_keys[start : start + 1000]
            s3.delete_objects(Bucket=bucket, Delete={"Objects": [{"Key": k} for k in batch]})
        self.found_keys = []

    # Hooks for the API's on-demand catalogue (stats_api.pictures): what it already found, and
    # what it has just learned. The job needs neither.
    def _remembered(self, kind: str, key: str) -> Any:
        return MISSING

    def _learned(self, kind: str, key: str, value: Any) -> None:
        return None

    def _lookup(
        self,
        kind: str,
        path: str,
        key: str,
        entry: Callable[[dict], Any],
        suffix: str = "",
    ) -> Any:
        cache: dict[str, Any] = getattr(self, kind)
        if key in cache:
            return cache[key]
        remembered = self._remembered(kind, key)
        if remembered is not MISSING:
            cache[key] = remembered
            return remembered
        if not self._can_look_up():
            self.deferred += 1
            return None
        self.lookups += 1
        try:
            found = self.fetch(f"{path}/{key}{suffix}")
        except RateLimited as e:
            log.warning("catalog lookups paused: %s", e)
            self.stopped = True
            self.paused_until = self.clock() + e.wait_s
            self.changed = True
            self.deferred += 1
            return None
        except Exception:
            log.exception("looking up %s/%s failed", path, key)
            return None
        cache[key] = entry(found) if found else None
        self.changed = True
        self._learned(kind, key, cache[key])
        return cache[key]

    def track(self, track_id: str) -> dict[str, Any] | None:
        return self._lookup("tracks", "/tracks", track_id, _track_entry)

    def add_year(self, track_id: str) -> None:
        """Make sure the track's year is known, asking again about tracks from before years were
        kept. If it can't be asked now, what's already known about the track stays."""
        known = self.tracks.get(track_id)
        if known and "year" not in known:
            del self.tracks[track_id]
            self.track(track_id)
            self.tracks.setdefault(track_id, known)
        else:
            self.track(track_id)

    def artist(self, artist_id: str) -> dict[str, Any] | None:
        return self._lookup("artists", "/artists", artist_id, _artist_entry)

    def tracklist(self, album_id: str) -> list[dict[str, Any]] | None:
        return self._lookup("albums", "/albums", album_id, _tracklist_entry, "/tracks?limit=50")

    def describe(self, kind: str, track_id: str | None, name: str | None) -> dict[str, Any]:
        """`image` and `url` for an artist, track or album, found through a track it plays on.
        For artists, `name` picks the right one when the track has featured artists."""
        track = self.track(track_id) if track_id else None
        if not track:
            return {}
        if kind == "artist":
            # Ignoring case: your history can say "Omah Lay" where Spotify now says "OMAH LAY".
            wanted = (name or "").casefold()
            match = next((a for a in track["artists"] if a["name"].casefold() == wanted), None)
            artist = self.artist(match["id"]) if match else None
            return {"image": artist["image"], "url": artist["url"]} if artist else {}
        url = track["url"] if kind == "track" else track["album_url"]
        # A few releases have no cover on Spotify; the lead artist's photo beats a blank tile.
        image = track["image"] or self._lead_artist_image(track)
        return {"image": image, "url": url}

    def _lead_artist_image(self, track: dict[str, Any]) -> str | None:
        lead = track["artists"][0] if track["artists"] else None
        artist = self.artist(lead["id"]) if lead else None
        return artist["image"] if artist else None
