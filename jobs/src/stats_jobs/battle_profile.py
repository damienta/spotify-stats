"""One person's plays in a compact file, for the API to compare in a battle (stats_api.battles).

The stat documents stop at top 100s, which is too little to answer "who has the most artists the
other has never played?". The API has no DuckDB to read the listens with, so the job saves the
few fields battles need: names once each, then one number per play in parallel lists.
"""

from __future__ import annotations

import gzip
import json
from collections import Counter
from typing import Any

import duckdb

from stats_jobs.stats import STREAM_THRESHOLD_MS

# As in stats_api.battles (REAL_PLAYS): fewer plays than this isn't a real favourite.
ARTIST_PLAYS = 10


def battle_profile(con: duckdb.DuckDBPyConnection) -> dict[str, Any]:
    """`at` is the minute each play was logged, on the listener's clock, counted from 1970, so
    `at // 1440` is the day and `at % 1440` the time of day. Skips under 30 seconds are left out
    of the plays, and counted in `skips` as [day, skipped, all plays]. Only an uploaded history
    records them; `history` says there is one, so "who played it first?" can be answered."""
    artists: dict[str, int] = {}
    albums: dict[tuple[int, str], int] = {}
    songs: dict[tuple[int, str], int] = {}
    song_rows: list[list[Any]] = []
    at, song, sec = [], [], []
    for minute, track, artist, album, track_id, ms in con.execute(
        """
        SELECT epoch(played_at_local)::BIGINT // 60, track_name, artist_name, album_name,
               track_id, ms_played
        FROM listens
        WHERE ms_played >= $threshold AND track_name IS NOT NULL AND artist_name IS NOT NULL
        ORDER BY played_at_local, listen_id
        """,
        {"threshold": STREAM_THRESHOLD_MS},
    ).fetchall():
        a = artists.setdefault(artist, len(artists))
        b = albums.setdefault((a, album or ""), len(albums))
        s = songs.get((a, track))
        if s is None:
            s = songs[(a, track)] = len(songs)
            song_rows.append([track, a, b, track_id])
        at.append(minute)
        song.append(s)
        sec.append(round(ms / 1000))
    skips = con.execute(
        """
        SELECT epoch(played_at_local)::BIGINT // 86400, count(*) FILTER (ms_played < $threshold),
               count(*)
        FROM listens
        WHERE source = 'export' AND track_name IS NOT NULL AND artist_name IS NOT NULL
        GROUP BY 1 ORDER BY 1
        """,
        {"threshold": STREAM_THRESHOLD_MS},
    ).fetchall()
    return {
        "history": bool(skips),
        "skips": [list(row) for row in skips],
        "artists": list(artists),
        "albums": [[name, a] for a, name in albums],
        "songs": song_rows,
        "at": at,
        "song": song,
        "sec": sec,
    }


def most_played(profile: dict[str, Any], count: int) -> list[str]:
    """The track ids of someone's most-played songs, then one song by each other artist they play
    a fair amount: it's through a song that battles find out who an artist is."""
    plays = Counter(profile["song"])
    songs = [s for s, _ in plays.most_common()]
    artist_plays: Counter[int] = Counter()
    best: dict[int, int] = {}
    for s in songs:
        artist = profile["songs"][s][1]
        artist_plays[artist] += plays[s]
        best.setdefault(artist, s)
    others = [best[a] for a, n in artist_plays.most_common() if n >= ARTIST_PLAYS]
    ids = (profile["songs"][s][3] for s in dict.fromkeys([*songs[:count], *others]))
    return [i for i in ids if i]


def pack(profile: dict[str, Any]) -> bytes:
    body = json.dumps(profile, ensure_ascii=False, separators=(",", ":")).encode()
    return gzip.compress(body)
