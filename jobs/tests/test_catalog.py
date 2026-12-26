import boto3
import httpx

from stats_ingest.spotify import SpotifyConfig
from stats_jobs.catalog import CATALOG_KEY, Catalog, RateLimited, enrich, pick_image, spotify_fetch


def image(width):
    return {"url": f"https://i.scdn.co/{width}", "width": width, "height": width}


TRACK = {
    "external_urls": {"spotify": "https://open.spotify.com/track/t1"},
    "album": {
        "external_urls": {"spotify": "https://open.spotify.com/album/al1"},
        "images": [image(640), image(300), image(64)],
    },
    "artists": [{"id": "feat", "name": "Featured"}, {"id": "a1", "name": "Weston Estate"}],
}
ARTIST = {
    "external_urls": {"spotify": "https://open.spotify.com/artist/a1"},
    "images": [image(320)],
}


class FakeSpotify:
    def __init__(self, missing=(), limited=False):
        self.calls = []
        self.missing = set(missing)
        self.limited = limited

    def __call__(self, path):
        self.calls.append(path)
        if self.limited:
            raise RateLimited("wait")
        if path in self.missing:
            return None
        return TRACK if path.startswith("/tracks/") else ARTIST


def test_pick_image_prefers_the_smallest_big_enough():
    assert pick_image([image(640), image(300), image(64)]) == "https://i.scdn.co/300"
    assert pick_image([image(64)]) == "https://i.scdn.co/64"
    assert pick_image([]) is None


def test_tracks_albums_and_artists_get_pictures_and_links():
    catalog = Catalog(FakeSpotify())

    assert catalog.describe("track", "t1", None) == {
        "image": "https://i.scdn.co/300",
        "url": "https://open.spotify.com/track/t1",
    }
    assert catalog.describe("album", "t1", None)["url"].endswith("/album/al1")
    # The row's own artist, not the one featured first on the track.
    assert catalog.describe("artist", "t1", "Weston Estate") == {
        "image": "https://i.scdn.co/320",
        "url": "https://open.spotify.com/artist/a1",
    }


def test_artist_names_match_whatever_the_case():
    catalog = Catalog(FakeSpotify())

    assert catalog.describe("artist", "t1", "WESTON estate")["image"] == "https://i.scdn.co/320"


def test_a_track_without_a_cover_shows_its_lead_artist():
    bare = {**TRACK, "album": {**TRACK["album"], "images": []}, "artists": TRACK["artists"][1:]}
    spotify = FakeSpotify()
    catalog = Catalog(lambda path: bare if path.startswith("/tracks/") else spotify(path))

    assert catalog.describe("track", "t1", None)["image"] == "https://i.scdn.co/320"
    assert catalog.describe("album", "t1", None)["image"] == "https://i.scdn.co/320"
    # A track with its own cover doesn't look the artist up.
    plain = FakeSpotify()
    Catalog(plain).describe("track", "t1", None)
    assert plain.calls == ["/tracks/t1"]


def test_each_item_is_looked_up_once():
    spotify = FakeSpotify()
    catalog = Catalog(spotify)

    for _ in range(3):
        catalog.describe("artist", "t1", "Weston Estate")

    assert spotify.calls == ["/tracks/t1", "/artists/a1"]


def test_unknown_ids_are_remembered_and_rows_without_ids_skipped():
    spotify = FakeSpotify(missing={"/tracks/gone"})
    catalog = Catalog(spotify)

    assert catalog.describe("track", "gone", None) == {}
    assert catalog.describe("track", "gone", None) == {}
    assert catalog.describe("track", None, None) == {}
    assert spotify.calls == ["/tracks/gone"]


def test_lookups_stop_at_the_budget_or_when_rate_limited():
    within_budget = Catalog(FakeSpotify(), budget=1)
    within_budget.describe("track", "t1", None)
    assert within_budget.describe("track", "t2", None) == {}

    limited = FakeSpotify(limited=True)
    catalog = Catalog(limited)
    catalog.describe("track", "t1", None)
    catalog.describe("track", "t2", None)
    assert len(limited.calls) == 1


def doc(stat_name, data):
    return {"stat_name": stat_name, "data": data}


def test_enrich_fills_top_lists_and_wrapped_recent_windows_first():
    spotify = FakeSpotify()
    documents = {
        "top_tracks#year_2020": doc("top_tracks#year_2020", [{"track_id": "old"}]),
        "top_tracks#4_weeks": doc("top_tracks#4_weeks", [{"track_id": "new"}]),
        "wrapped#2025": doc("wrapped#2025", {"top_albums": [{"track_id": "w"}]}),
        "totals#4_weeks": doc("totals#4_weeks", {"streams": 1}),
    }

    pictured = enrich(documents, Catalog(spotify))

    assert pictured == 3
    assert spotify.calls[0] == "/tracks/new"
    assert documents["wrapped#2025"]["data"]["top_albums"][0]["image"] == "https://i.scdn.co/300"
    assert documents["totals#4_weeks"]["data"] == {"streams": 1}


def test_catalog_is_saved_to_and_loaded_from_s3(aws):
    s3 = boto3.client("s3")
    spotify = FakeSpotify()
    catalog = Catalog.load(s3, "data", spotify)
    catalog.describe("track", "t1", None)
    catalog.save(s3, "data")

    again = FakeSpotify()
    reloaded = Catalog.load(s3, "data", again)
    reloaded.describe("track", "t1", None)

    assert again.calls == []
    assert s3.head_object(Bucket="data", Key=CATALOG_KEY)["ContentType"] == "application/json"


def test_every_lists_number_one_comes_before_any_number_two():
    spotify = FakeSpotify()
    documents = {
        "top_albums#4_weeks": doc("top_albums#4_weeks", [{"track_id": "a1"}, {"track_id": "a2"}]),
        "top_tracks#6_months": doc("top_tracks#6_months", [{"track_id": "t1"}]),
        "on_repeat#4_weeks": doc("on_repeat#4_weeks", [{"track_id": "r1", "track_name": "x"}]),
    }

    enrich(documents, Catalog(spotify, budget=3))

    assert sorted(spotify.calls) == ["/tracks/a1", "/tracks/r1", "/tracks/t1"]
    assert "image" in documents["on_repeat#4_weeks"]["data"][0]


def test_discoveries_get_the_artists_picture():
    documents = {
        "discoveries#4_weeks": doc(
            "discoveries#4_weeks", [{"artist_name": "Weston Estate", "track_id": "t1"}]
        )
    }

    enrich(documents, Catalog(FakeSpotify()))

    assert documents["discoveries#4_weeks"]["data"][0]["url"].endswith("/artist/a1")


def test_a_long_rate_limit_is_remembered_until_it_ends(aws):
    s3 = boto3.client("s3")
    now = [1_000.0]

    def limited(path):
        raise RateLimited("wait", 86_400)

    catalog = Catalog(limited, clock=lambda: now[0])
    catalog.describe("track", "t1", None)
    catalog.save(s3, "data")

    spotify = FakeSpotify()
    later = Catalog.load(s3, "data", spotify)
    later.clock = lambda: now[0] + 3_600  # an hour on: still paused, Spotify isn't asked
    assert later.describe("track", "t1", None) == {}
    assert spotify.calls == []

    later.clock = lambda: now[0] + 86_401  # the next day: asking again
    assert later.describe("track", "t1", None)["url"].endswith("/track/t1")


# Steady lookups: spaced out, shared between users, and stopped in time.


def test_requests_are_spaced_out():
    now = [100.0]
    slept = []

    def handler(request):
        if request.url.path == "/api/token":
            return httpx.Response(200, json={"access_token": "t", "expires_in": 3600})
        return httpx.Response(200, json={"ok": True})

    http = httpx.Client(transport=httpx.MockTransport(handler))

    def sleep(s):
        slept.append(round(s, 2))
        now[0] += s

    fetch = spotify_fetch(
        http, SpotifyConfig("id", "secret", "uri"), gap_s=1.0, clock=lambda: now[0], sleep=sleep
    )
    fetch("/tracks/a")
    now[0] += 0.25  # building stats in between counts towards the gap
    fetch("/tracks/b")
    now[0] += 3  # a long gap already: no wait
    fetch("/tracks/c")

    assert slept == [0.75]


def test_each_user_gets_a_share_and_leftovers_carry_on():
    spotify = FakeSpotify()
    catalog = Catalog(spotify, budget=30)

    catalog.share(3)  # 10 each
    for n in range(15):
        catalog.track(f"first-{n}")
    assert catalog.lookups == 10

    catalog.share(2)  # 20 left over 2 users
    catalog.track("second-0")
    catalog.share(1)  # the second user needed 1, so the last one gets the other 19
    for n in range(25):
        catalog.track(f"third-{n}")

    assert catalog.lookups == 30
    assert catalog.deferred == 5 + 6


def test_no_lookups_after_the_time_limit():
    now = [0.0]
    catalog = Catalog(FakeSpotify(), clock=lambda: now[0], time_limit_s=60)

    assert catalog.track("t1")
    now[0] = 61
    assert catalog.track("t2") is None
    assert catalog.deferred == 1


def test_years_are_added_to_tracks_known_from_before():
    released = {"t1": "1997-05", "t2": "0000", "t3": "2011"}

    def fetch(path):
        track_id = path.rsplit("/", 1)[-1]
        kind = "compilation" if track_id == "t3" else "album"
        return {"album": {"release_date": released[track_id], "album_type": kind}}

    catalog = Catalog(fetch, tracks={"t1": {"image": "old"}, "t4": {"image": "kept"}, "t5": None})
    for track_id in ("t1", "t1", "t2", "t3", "t5"):
        catalog.add_year(track_id)
    assert [catalog.tracks[t]["year"] for t in ("t1", "t2", "t3")] == [1997, None, None]
    assert catalog.lookups == 3

    catalog.limit = catalog.lookups  # Out of lookups: what's known about it stays.
    catalog.add_year("t4")
    assert catalog.tracks["t4"] == {"image": "kept"}
