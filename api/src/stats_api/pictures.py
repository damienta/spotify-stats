"""Pictures looked up when the app shows a row that has none yet.

The hourly stats job adds pictures to the stat documents, a steady few at a time
(stats_ingest.catalog). Rows it hasn't reached yet would show initials for up to a few hours;
instead the app asks here, for the rows on screen only. Answers come from:

1. the shared catalogue file the job keeps (read at most every few minutes per container);
2. what the API has already looked up (one small file each under `catalog/found/`);
3. Spotify, a few lookups per request, spaced out, and never while Spotify has asked us to
   wait (the job's back-off and the API's own, in `catalog/found/paused.json`).

What's found here is written under `catalog/found/` for the job to merge into its file, so the
job never asks Spotify for it again and the API never writes the shared file.
"""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Callable
from typing import Any

import httpx

from stats_api.battles import Facts
from stats_api.friends import name_key
from stats_ingest.catalog import (
    CATALOG_KEY,
    FOUND_PREFIX,
    MISSING,
    PAUSED_KEY,
    Catalog,
    Fetch,
    spotify_fetch,
)
from stats_ingest.spotify import SpotifyConfig

log = logging.getLogger()

# Per request: a short burst at most, well inside the API's 15-second timeout.
LOOKUPS_PER_REQUEST = 12
REQUEST_LIMIT_S = 6
GAP_S = 0.3
# Rows per request; the app sends what's on screen in batches of this many.
MAX_ITEMS = 10
# How long a container trusts its copy of the shared catalogue file.
MAIN_FILE_TTL_S = 300


def found_key(kind: str, key: str) -> str:
    return f"{FOUND_PREFIX}{kind}-{key}.json"


class OnDemandCatalog(Catalog):
    """The job's catalogue, plus what the API found before: kept in small files, not the
    shared one."""

    def __init__(self, s3: Any, bucket: str, fetch: Fetch, **kwargs: Any) -> None:
        super().__init__(fetch, **kwargs)
        self.s3 = s3
        self.bucket = bucket

    def _remembered(self, kind: str, key: str) -> Any:
        try:
            body = self.s3.get_object(Bucket=self.bucket, Key=found_key(kind, key))["Body"]
        except self.s3.exceptions.NoSuchKey:
            return MISSING
        return json.loads(body.read())["entry"]

    def _learned(self, kind: str, key: str, value: Any) -> None:
        body = json.dumps({"kind": kind, "id": key, "entry": value}, ensure_ascii=False)
        self.s3.put_object(
            Bucket=self.bucket,
            Key=found_key(kind, key),
            Body=body.encode(),
            ContentType="application/json",
        )


class Pictures:
    """One per container: the shared file's contents and the app's Spotify token, kept warm
    between requests."""

    def __init__(self, clock: Callable[[], float] = time.time) -> None:
        self.clock = clock
        self.loaded_at = -MAIN_FILE_TTL_S
        self.tracks: dict[str, Any] = {}
        self.artists: dict[str, Any] = {}
        self.artist_facts: dict[str, Any] = {}
        self.paused_until = 0.0
        self.fetch: Fetch | None = None
        # Its own client, kept open: a request's client closes when the request ends.
        self.http: httpx.Client | None = None

    def _refresh(self, s3: Any, bucket: str) -> None:
        if self.clock() - self.loaded_at < MAIN_FILE_TTL_S:
            return
        try:
            body = json.loads(s3.get_object(Bucket=bucket, Key=CATALOG_KEY)["Body"].read())
        except s3.exceptions.NoSuchKey:
            body = {}
        self.tracks = body.get("tracks") or {}
        self.artists = body.get("artists") or {}
        self.artist_facts = body.get("facts") or {}
        self.paused_until = float(body.get("paused_until", 0))
        self.loaded_at = self.clock()

    def years(self, s3: Any, bucket: str) -> dict[str, int]:
        """When each track came out, for those the job has looked up."""
        self._refresh(s3, bucket)
        return {i: t["year"] for i, t in self.tracks.items() if t and t.get("year")}

    def facts(self, s3: Any, bucket: str) -> Facts:
        """The genres and fame of the artists on each track, for those the job has looked up."""
        self._refresh(s3, bucket)
        found = {}
        for track_id, track in self.tracks.items():
            known = {
                name_key(a["name"]): self.artist_facts[a["id"]]
                for a in (track or {}).get("artists", [])
                if a["id"] in self.artist_facts
            }
            if known:
                found[track_id] = known
        return found

    def _api_pause(self, s3: Any, bucket: str) -> float:
        try:
            return float(
                json.loads(s3.get_object(Bucket=bucket, Key=PAUSED_KEY)["Body"].read())[
                    "paused_until"
                ]
            )
        except s3.exceptions.NoSuchKey:
            return 0.0

    def find(
        self,
        items: list[dict[str, Any]],
        *,
        s3: Any,
        bucket: str,
        spotify: SpotifyConfig,
    ) -> list[dict[str, Any] | None]:
        """`{image, url}` for each `{kind, track_id, name}`, or None where there's none yet."""
        self._refresh(s3, bucket)
        paused_until = max(self.paused_until, self._api_pause(s3, bucket))

        def fetch(path: str) -> dict[str, Any] | None:
            # Only fetch the app's token when there's something to look up.
            if self.fetch is None:
                self.http = self.http or httpx.Client(timeout=5)
                self.fetch = spotify_fetch(self.http, spotify, gap_s=GAP_S)
            return self.fetch(path)

        catalog = OnDemandCatalog(
            s3,
            bucket,
            fetch,
            tracks=self.tracks,
            artists=self.artists,
            budget=LOOKUPS_PER_REQUEST,
            paused_until=paused_until,
            clock=self.clock,
            time_limit_s=REQUEST_LIMIT_S,
        )
        results: list[dict[str, Any] | None] = []
        for item in items:
            try:
                found = catalog.describe(item["kind"], item.get("track_id"), item.get("name"))
            except Exception:
                log.exception("looking up a picture failed")
                found = {}
            results.append(found if found.get("image") else None)
        if catalog.stopped and catalog.paused_until > paused_until:
            # Spotify asked us to wait: tell other containers and the job.
            s3.put_object(
                Bucket=bucket,
                Key=PAUSED_KEY,
                Body=json.dumps({"paused_until": catalog.paused_until}).encode(),
                ContentType="application/json",
            )
        return results
