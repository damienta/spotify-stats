"""A page for each of your top songs: how much, since when, and your records with it.

Like the album pages (stats_jobs.albums): built for the top `PAGES_FROM_EACH` songs of every
range the Top tab shows, each its own stats item keyed by
`stats_ingest.storage.track_stat_name`, so the API reads one small item per page.

A song is its name plus its artist, the same key the top tracks list uses.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import duckdb

from stats_ingest.storage import track_stat_name
from stats_jobs.artists import PAGES_FROM_EACH, RANK_WINDOWS
from stats_jobs.habits import Period
from stats_jobs.stats import STREAM_THRESHOLD_MS


@dataclass(frozen=True)
class TrackPage:
    name: str
    artist_name: str
    # The album you play it from most (a song can be on a single and an album).
    album_name: str | None
    minutes: float
    streams: int
    # Everything you've played by the artist, so the page can say how much of it is this song.
    artist_minutes: float
    # Where it ranks among the artist's songs you play, by minutes: 1 is your favourite.
    artist_rank: int
    first_played: str
    last_played: str
    # Your rank for this song in each range; None when outside its top 100.
    ranks: dict[str, int | None]
    minutes_by_month: list[Period]
    # Your record: the most streams in one day, and which day.
    most_in_a_day: int
    most_in_a_day_on: str | None
    # The most days in a row you streamed it.
    longest_streak: int
    # Plays stopped before a stream counts (30 seconds), out of every play: 0 to 1.
    skip_rate: float
    # How stats_jobs.catalog finds the cover and the song's link.
    track_id: str | None = None


def page_tracks(stats: dict[str, Any]) -> list[tuple[str, str]]:
    """Which songs get a page, as (song, artist): the top songs of every range, best-ranked
    first, once each."""
    keys: dict[tuple[str, str], None] = {}
    for window in RANK_WINDOWS:
        for row in stats.get(f"top_tracks#{window}", [])[:PAGES_FROM_EACH]:
            keys.setdefault((row.name, row.artist_name))
    return list(keys)


def track_pages(con: duckdb.DuckDBPyConnection, stats: dict[str, Any]) -> dict[str, TrackPage]:
    """Every song page, keyed by stat name. `stats` is what build_documents has so far."""
    keys = page_tracks(stats)
    if not keys:
        return {}
    ranks = {
        window: {
            (row.name, row.artist_name): n
            for n, row in enumerate(stats.get(f"top_tracks#{window}", []), 1)
        }
        for window in RANK_WINDOWS
    }
    con.execute(
        "CREATE OR REPLACE TEMP TABLE page_tracks AS "
        "SELECT unnest($tracks) AS track_name, unnest($artists) AS artist_name",
        {"tracks": [t for t, _ in keys], "artists": [a for _, a in keys]},
    )
    plays = "listens JOIN page_tracks USING (track_name, artist_name)"
    threshold = {"threshold": STREAM_THRESHOLD_MS}

    summary = con.execute(
        f"""
        SELECT
            track_name,
            artist_name,
            mode(album_name),
            sum(ms_played) / 60000.0,
            count(*) FILTER (WHERE ms_played >= $threshold),
            min(played_at_local)::VARCHAR,
            max(played_at_local)::VARCHAR,
            count(*) FILTER (WHERE ms_played < $threshold) / count(*),
            first(track_id ORDER BY ms_played DESC, track_id) FILTER (WHERE track_id IS NOT NULL)
        FROM {plays}
        GROUP BY track_name, artist_name
        """,
        threshold,
    ).fetchall()

    months: dict[tuple[str, str], list[Period]] = {}
    for track, artist, start, minutes in con.execute(
        f"""
        SELECT track_name, artist_name, date_trunc('month', played_at_local)::DATE,
            sum(ms_played) / 60000.0
        FROM {plays}
        GROUP BY 1, 2, 3
        ORDER BY 1, 2, 3
        """
    ).fetchall():
        months.setdefault((track, artist), []).append(Period(start, minutes))

    # Streams per day on the listener's clock: the best day, and runs of days in a row
    # (each run's days, minus their position in it, land on the same date).
    days = f"""
        SELECT track_name, artist_name, played_at_local::DATE AS day, count(*) AS streams
        FROM {plays}
        WHERE ms_played >= $threshold
        GROUP BY 1, 2, 3
    """
    best_day = {
        (track, artist): (streams, str(day))
        for track, artist, streams, day in con.execute(
            f"""
            SELECT track_name, artist_name, max(streams), first(day ORDER BY streams DESC, day)
            FROM ({days})
            GROUP BY 1, 2
            """,
            threshold,
        ).fetchall()
    }
    streaks = dict(
        ((track, artist), longest)
        for track, artist, longest in con.execute(
            f"""
            SELECT track_name, artist_name, max(run)
            FROM (
                SELECT track_name, artist_name, count(*) AS run
                FROM (
                    SELECT *, day - CAST(row_number() OVER (
                        PARTITION BY track_name, artist_name ORDER BY day
                    ) AS INTEGER) AS run_start
                    FROM ({days})
                )
                GROUP BY track_name, artist_name, run_start
            )
            GROUP BY 1, 2
            """,
            threshold,
        ).fetchall()
    )

    # Each song's place among its artist's songs, and the artist's total.
    artist_rank: dict[tuple[str, str], int] = {}
    artist_minutes: dict[str, float] = {}
    for track, artist, rank, total in con.execute(
        """
        SELECT track_name, artist_name,
            rank() OVER (PARTITION BY artist_name ORDER BY sum(ms_played) DESC),
            sum(sum(ms_played)) OVER (PARTITION BY artist_name) / 60000.0
        FROM listens
        WHERE artist_name IN (SELECT artist_name FROM page_tracks)
        GROUP BY track_name, artist_name
        """
    ).fetchall():
        artist_rank[(track, artist)] = rank
        artist_minutes[artist] = total

    pages = {}
    for track, artist, album, minutes, streams, first, last, skips, track_id in summary:
        key = (track, artist)
        most, on = best_day.get(key, (0, None))
        pages[track_stat_name(track, artist)] = TrackPage(
            name=track,
            artist_name=artist,
            album_name=album,
            minutes=minutes,
            streams=streams,
            artist_minutes=artist_minutes.get(artist, minutes),
            artist_rank=artist_rank.get(key, 1),
            first_played=first,
            last_played=last,
            ranks={w: ranks[w].get(key) for w in RANK_WINDOWS},
            minutes_by_month=months.get(key, []),
            most_in_a_day=most,
            most_in_a_day_on=on,
            longest_streak=streaks.get(key, 0),
            skip_rate=skips,
            track_id=track_id,
        )
    return pages
