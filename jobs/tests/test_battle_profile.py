import gzip
import json

from stats_jobs.battle_profile import battle_profile, most_played, pack
from stats_jobs.stats import connect


def write(path, rows, source="export"):
    base = {"user_id": "u1", "album_name": "Album", "source": source}
    path.write_text(
        "".join(json.dumps({**base, "listen_id": str(n), **r}) + "\n" for n, r in enumerate(rows)),
        encoding="utf-8",
    )
    return connect(path)


def play(at, track, artist="Nova Lane", ms=200_000, track_id="t1"):
    return {
        "played_at": at,
        "track_name": track,
        "artist_name": artist,
        "ms_played": ms,
        "track_id": track_id,
    }


def test_names_are_kept_once_and_times_are_on_the_listeners_clock(tmp_path):
    con = write(
        tmp_path / "l.jsonl",
        [
            play("2026-07-01T23:30:00Z", "Two", track_id="t2"),
            play("2026-01-01T00:10:00Z", "One"),
            play("2026-01-01T00:20:00Z", "One", track_id="other-release"),
            play("2026-01-02T00:00:00Z", "Skipped", ms=5_000),
        ],
    )

    p = json.loads(gzip.decompress(pack(battle_profile(con))))

    assert p["artists"] == ["Nova Lane"]
    assert p["albums"] == [["Album", 0]]
    assert p["songs"] == [["One", 0, 0, "t1"], ["Two", 0, 0, "t2"]]
    assert p["song"] == [0, 0, 1]
    assert most_played(p, 1) == ["t1"]
    # And one song by any other artist with ten plays, however far down it is.
    songs = [["Hit", 0, 0, "t1"], *([f"S{n}", 1, 1, f"s{n}"] for n in range(5)), ["X", 2, 2, "x"]]
    spread = {"songs": songs, "song": [0] * 20 + [1, 2, 3, 4, 5] * 2 + [2] + [6] * 9}
    assert most_played(spread, 1) == ["t1", "s1"]
    assert p["sec"] == [200, 200, 200]
    # 23:30 UTC in July is 00:30 in London, the next day.
    assert [m % 1440 for m in p["at"]] == [10, 20, 30]
    # 1 January 2026 is day 20454: two plays, then a skip the day after.
    assert p["history"] is True
    assert p["skips"] == [[20454, 0, 2], [20455, 1, 1], [20636, 0, 1]]


def test_without_an_uploaded_history_there_are_no_skips(tmp_path):
    p = battle_profile(write(tmp_path / "l.jsonl", [play("2026-01-01T00:10:00Z", "One")], "api"))

    assert p["history"] is False
    assert p["skips"] == []
