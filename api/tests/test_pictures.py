import json

import boto3
import pytest
from fastapi.testclient import TestClient

from stats_api.app import Settings, app, get_bucket, get_pictures, get_s3, get_settings
from stats_api.pictures import Pictures, found_key
from stats_api.sessions import sign
from stats_ingest.catalog import CATALOG_KEY, FOUND_PREFIX, PAUSED_KEY, Catalog, RateLimited
from stats_ingest.spotify import SpotifyConfig

SETTINGS = Settings(
    SpotifyConfig("client-id", "client-secret", "https://api.example/auth/callback"),
    session_secret="test-secret",
)
TRACK = {
    "external_urls": {"spotify": "https://open.spotify.com/track/t1"},
    "album": {
        "external_urls": {"spotify": "https://open.spotify.com/album/al1"},
        "images": [{"url": "https://i.scdn.co/cover", "width": 300}],
    },
    "artists": [{"id": "a1", "name": "Nova Lane"}],
}
ARTIST = {
    "external_urls": {"spotify": "https://open.spotify.com/artist/a1"},
    "images": [{"url": "https://i.scdn.co/photo", "width": 320}],
}


class FakeSpotify:
    def __init__(self, limited=False):
        self.calls = []
        self.limited = limited

    def __call__(self, path):
        self.calls.append(path)
        if self.limited:
            raise RateLimited("wait", 3600)
        return TRACK if path.startswith("/tracks/") else ARTIST


@pytest.fixture
def spotify():
    return FakeSpotify()


@pytest.fixture
def client(aws, spotify):
    pictures = Pictures()
    pictures.fetch = spotify  # never the real Spotify
    app.dependency_overrides = {
        get_settings: lambda: SETTINGS,
        get_s3: lambda: boto3.client("s3"),
        get_bucket: lambda: "data",
        get_pictures: lambda: pictures,
    }
    yield TestClient(app)
    app.dependency_overrides = {}


def auth(user_id="alice"):
    token = sign(SETTINGS.session_secret, {"sub": user_id}, "session", ttl_s=60)
    return {"Authorization": f"Bearer {token}"}


def ask(client, *items):
    response = client.post("/me/pictures", json={"items": list(items)}, headers=auth())
    assert response.status_code == 200, response.text
    return response.json()["pictures"]


def s3_json(key):
    return json.loads(boto3.client("s3").get_object(Bucket="data", Key=key)["Body"].read())


def found_files():
    listing = boto3.client("s3").list_objects_v2(Bucket="data", Prefix=FOUND_PREFIX)
    return sorted(o["Key"] for o in listing.get("Contents", []))


def test_rows_get_pictures_and_what_was_found_is_kept_for_the_job(client, spotify):
    pictures = ask(
        client,
        {"kind": "track", "track_id": "t1", "name": "Night drive"},
        {"kind": "artist", "track_id": "t1", "name": "nova lane"},
        {"kind": "album", "track_id": "t1", "name": "Night drive"},
    )

    assert [p["image"] for p in pictures] == [
        "https://i.scdn.co/cover",
        "https://i.scdn.co/photo",
        "https://i.scdn.co/cover",
    ]
    assert spotify.calls == ["/tracks/t1", "/artists/a1"]
    assert found_files() == [found_key("artists", "a1"), found_key("tracks", "t1")]


def test_the_shared_file_answers_first(client, spotify):
    body = {"tracks": {"t1": {"url": "u", "album_url": "a", "image": "img", "artists": []}}}
    boto3.client("s3").put_object(Bucket="data", Key=CATALOG_KEY, Body=json.dumps(body).encode())

    assert ask(client, {"kind": "track", "track_id": "t1"})[0]["image"] == "img"
    assert spotify.calls == []


def test_what_another_container_found_isnt_asked_again(aws, spotify):
    first, second = Pictures(), Pictures()
    first.fetch, second.fetch = spotify, spotify
    item = [{"kind": "track", "track_id": "t1", "name": ""}]
    s3 = boto3.client("s3")

    first.find(item, s3=s3, bucket="data", spotify=SETTINGS.spotify)
    second.find(item, s3=s3, bucket="data", spotify=SETTINGS.spotify)

    assert spotify.calls == ["/tracks/t1"]


def test_rows_without_a_track_id_get_nothing(client, spotify):
    assert ask(client, {"kind": "artist", "name": "Nobody"}) == [None]
    assert spotify.calls == []


def test_a_back_off_is_shared_and_respected(aws):
    limited = FakeSpotify(limited=True)
    pictures = Pictures()
    pictures.fetch = limited
    s3 = boto3.client("s3")
    items = [{"kind": "track", "track_id": f"t{n}", "name": ""} for n in range(3)]

    assert pictures.find(items, s3=s3, bucket="data", spotify=SETTINGS.spotify) == [None] * 3
    assert len(limited.calls) == 1
    assert s3_json(PAUSED_KEY)["paused_until"] > 0

    later = Pictures()
    later.fetch = FakeSpotify()
    later.find(items, s3=s3, bucket="data", spotify=SETTINGS.spotify)
    assert later.fetch.calls == []


def test_a_request_is_capped(client):
    too_many = [{"kind": "track", "track_id": f"t{n}"} for n in range(11)]
    assert client.post("/me/pictures", json={"items": too_many}, headers=auth()).status_code == 422
    assert client.post("/me/pictures", json={"items": []}).status_code == 401


def test_the_job_merges_what_the_api_found_and_tidies_up(client):
    ask(client, {"kind": "artist", "track_id": "t1", "name": "Nova Lane"})
    s3 = boto3.client("s3")
    s3.put_object(Bucket="data", Key=PAUSED_KEY, Body=json.dumps({"paused_until": 5}).encode())

    catalog = Catalog.load(s3, "data", fetch=FakeSpotify(limited=True))
    assert catalog.tracks["t1"]["image"] == "https://i.scdn.co/cover"
    assert catalog.artists["a1"]["image"] == "https://i.scdn.co/photo"
    assert catalog.paused_until == 5
    catalog.save(s3, "data")

    assert found_files() == []
    saved = s3_json(CATALOG_KEY)
    assert set(saved["tracks"]) == {"t1"} and set(saved["artists"]) == {"a1"}


def test_battles_get_the_facts_about_each_tracks_artists(aws):
    s3 = boto3.client("s3")
    artists = [{"id": "a1", "name": "Nova  LANE"}, {"id": "a2", "name": "Not Looked Up"}]
    known = {"genres": ["jazz"], "views": 5, "checked_at": 1}
    body = {"tracks": {"t1": {"artists": artists}, "t2": None}, "facts": {"a1": known}}
    s3.put_object(Bucket="data", Key=CATALOG_KEY, Body=json.dumps(body))
    assert Pictures().facts(s3, "data") == {"t1": {"nova lane": known}}
