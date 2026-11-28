import json
from datetime import UTC, datetime

import pytest

from stats_ingest.storage import album_stat_name, artist_stat_name, track_stat_name
from stats_jobs.artists import PAGES_FROM_EACH
from stats_jobs.catalog import Catalog, enrich
from stats_jobs.documents import build_documents, mark_song_pages
from stats_jobs.stats import TopRow, connect
from stats_jobs.tracks import page_tracks, track_pages

NOW = datetime(2026, 10, 1, tzinfo=UTC)


def listen(n, track, played_at, artist="A", album="Debut", ms_played=60_000):
    return {
        "listen_id": f"l{n}",
        "user_id": "u1",
        "played_at": played_at,
        "track_id": f"{artist}-{track}",
        "track_name": track,
        "artist_name": artist,
        "album_name": album,
        "source": "export",
        "ms_played": ms_played,
    }


@pytest.fixture
def con(tmp_path):
    rows = [
        # Three days in a row, then a gap, then one more day: a streak of 3.
        listen(1, "Single", "2026-09-01T10:00:00Z"),
        listen(2, "Single", "2026-09-02T10:00:00Z"),
        listen(3, "Single", "2026-09-02T11:00:00Z"),
        listen(4, "Single", "2026-09-02T12:00:00Z"),
        listen(5, "Single", "2026-09-03T10:00:00Z", album="Single - Single"),
        listen(6, "Single", "2026-09-10T10:00:00Z"),
        # A skip: played, but not a stream.
        listen(7, "Single", "2026-09-11T10:00:00Z", ms_played=5_000),
        listen(8, "Other", "2026-09-12T10:00:00Z", ms_played=30_000),
        listen(9, "Theirs", "2026-09-13T10:00:00Z", artist="B"),
    ]
    path = tmp_path / "listens.jsonl"
    path.write_text("\n".join(json.dumps(r) for r in rows))
    return connect(path)


def test_a_song_page_has_your_records_with_it(con):
    docs = build_documents(con, "u1", NOW)
    page = docs[track_stat_name("Single", "A")]["data"]

    assert (page["name"], page["artist_name"], page["album_name"]) == ("Single", "A", "Debut")
    assert page["streams"] == 6
    assert page["minutes"] == pytest.approx(6 + 5 / 60, abs=1e-4)
    assert page["first_played"].startswith("2026-09-01")
    assert page["last_played"].startswith("2026-09-11")
    assert (page["most_in_a_day"], page["most_in_a_day_on"]) == (3, "2026-09-02")
    assert page["longest_streak"] == 3
    assert page["skip_rate"] == pytest.approx(1 / 7, abs=1e-4)
    assert page["ranks"]["4_weeks"] == 1
    # Your favourite song by A, out of everything you've played by A.
    assert page["artist_rank"] == 1
    assert page["artist_minutes"] == pytest.approx(6 + 5 / 60 + 0.5, abs=1e-4)
    assert docs[track_stat_name("Other", "A")]["data"]["artist_rank"] == 2


def test_the_same_song_name_by_different_artists_is_different_pages(con):
    docs = build_documents(con, "u1", NOW)

    assert docs[track_stat_name("Theirs", "B")]["data"]["artist_name"] == "B"
    assert track_stat_name("single", "a") == track_stat_name("Single", "A")
    assert track_stat_name("Single", "A") != track_stat_name("Single", "B")


def test_pages_are_for_the_top_songs_of_every_range_once_each():
    def rows(*names):
        return [TopRow(n, "A", 1, 1.0) for n in names]

    many = [f"Song {n}" for n in range(PAGES_FROM_EACH + 10)]
    stats = {
        "top_tracks#4_weeks": rows("New", "Both"),
        "top_tracks#all_time": rows("Both", *many),
    }

    keys = page_tracks(stats)

    assert keys[:2] == [("New", "A"), ("Both", "A")]
    assert len(keys) == 2 + PAGES_FROM_EACH - 1


def test_no_listens_no_pages(con):
    assert track_pages(con, {}) == {}


def test_song_pages_get_the_cover_and_link(con):
    def fetch(path):
        return {
            "external_urls": {"spotify": f"https://open.spotify.com{path}"},
            "album": {"images": [{"url": "https://i.scdn.co/cover", "width": 300}]},
            "artists": [{"id": "a", "name": "A"}],
        }

    docs = build_documents(con, "u1", NOW)
    enrich(docs, Catalog(fetch))
    page = docs[track_stat_name("Single", "A")]["data"]

    assert page["image"] == "https://i.scdn.co/cover"
    assert page["url"] == "https://open.spotify.com/tracks/A-Single"


def test_songs_on_artist_and_album_pages_say_whether_they_have_a_page(con):
    docs = build_documents(con, "u1", NOW)
    del docs[track_stat_name("Other", "A")]
    mark_song_pages(docs)
    songs = docs[artist_stat_name("A")]["data"]["top_tracks"]

    assert [(t["name"], t["page"]) for t in songs] == [("Single", True), ("Other", False)]
    album = docs[album_stat_name("Debut", "A")]["data"]["top_tracks"]
    assert all("page" in t for t in album)
