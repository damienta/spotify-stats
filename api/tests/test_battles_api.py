import gzip
import json
import random

import boto3
import pytest
from fastapi.testclient import TestClient

from stats_api.app import (
    Settings,
    app,
    get_bucket,
    get_friends,
    get_s3,
    get_settings,
    get_stats_table,
    get_users,
)
from stats_api.friends import FriendsTable
from stats_api.sessions import sign
from stats_ingest.spotify import SpotifyConfig, Tokens
from stats_ingest.storage import UsersTable, battle_profile_key, new_user

SETTINGS = Settings(SpotifyConfig("id", "secret", "https://api.example/cb"), "test-secret")


def listener(seed):
    """A small battle profile: 60 days of a few artists, some of them shared by everyone."""
    rng = random.Random(seed)
    artists = ["Nova Lane", "Kid Harbour", *(f"Artist {seed}-{n}" for n in range(12))]
    at = sorted((20_000 + d) * 1440 + rng.randrange(1440) for d in range(60) for _ in range(8))
    return {
        "artists": artists,
        "albums": [["LP", a] for a in range(len(artists))],
        "songs": [[f"Song {a}", a, a, f"t{a}"] for a in range(len(artists))],
        "at": at,
        "song": [min(int(rng.expovariate(0.1 + seed / 20)), 13) for _ in at],
        "sec": [200] * len(at),
    }


def users():
    return UsersTable(boto3.resource("dynamodb").Table("users"))


def friends():
    return FriendsTable(boto3.resource("dynamodb").Table("friends"))


def put_profile(user_id, profile):
    body = gzip.compress(json.dumps(profile).encode())
    boto3.client("s3").put_object(Bucket="data", Key=battle_profile_key(user_id), Body=body)


@pytest.fixture
def client(aws):
    app.dependency_overrides = {
        get_settings: lambda: SETTINGS,
        get_users: users,
        get_friends: friends,
        get_stats_table: lambda: boto3.resource("dynamodb").Table("stats"),
        get_s3: lambda: boto3.client("s3"),
        get_bucket: lambda: "data",
    }
    for n, user_id in enumerate(("alice", "bob", "carol"), 1):
        users().put(new_user(user_id, user_id.title(), Tokens("a", "r", 9e9)))
        put_profile(user_id, listener(n))
    friends().add("alice", "bob")
    yield TestClient(app)
    app.dependency_overrides = {}


def auth(user_id="alice"):
    token = sign(SETTINGS.session_secret, {"sub": user_id}, "session", ttl_s=60)
    return {"Authorization": f"Bearer {token}"}


def fight(client, friend="bob", me="alice", rounds=5):
    body = {"friend_id": friend, "rounds": rounds}
    return client.post("/battles", json=body, headers=auth(me))


def listed(client, me="alice"):
    return client.get("/battles", headers=auth(me)).json()


def test_both_players_see_the_same_battle_from_their_own_side(client):
    response = fight(client)
    assert response.status_code == 201, response.text
    mine = response.json()
    theirs = client.get(f"/battles/{mine['id']}", headers=auth("bob")).json()

    assert len(mine["rounds"]) == 5
    assert (mine["you"], theirs["you"]) == ("a", "b")
    assert mine["opponent"] == {"user_id": "bob", "display_name": "Bob", "is_bot": False}
    assert theirs["opponent"]["display_name"] == "Alice"
    for part in ("rounds", "score", "winner", "verdict", "awards", "taste_match"):
        assert mine[part] == theirs[part]
    assert listed(client)["battles"][0]["id"] == listed(client, "bob")["battles"][0]["id"]


def test_the_record_counts_from_each_side(client):
    results = [fight(client).json() for _ in range(3)]
    won = sum(r["winner"] == "a" for r in results)
    lost = sum(r["winner"] == "b" for r in results)
    (mine,), (theirs,) = listed(client)["records"], listed(client, "bob")["records"]
    assert (mine["won"], mine["lost"], mine["drawn"]) == (won, lost, 3 - won - lost)
    assert (theirs["won"], theirs["lost"]) == (lost, won)


def test_anyone_can_battle_the_bot_and_its_labelled(client):
    result = client.post("/battles", json={}, headers=auth("carol")).json()
    assert result["opponent"] == {"user_id": None, "display_name": "Average Joe", "is_bot": True}
    assert len(result["rounds"]) == 10
    assert client.get(f"/battles/{result['id']}", headers=auth("carol")).status_code == 200


def test_strangers_and_friends_not_sharing_cant_be_battled(client):
    assert fight(client, "carol").status_code == 404
    assert fight(client, "nobody").status_code == 404
    assert fight(client, "alice").status_code == 404
    assert fight(client, "bot#other").status_code == 404
    battle_id = fight(client).json()["id"]
    assert client.get(f"/battles/{battle_id}", headers=auth("carol")).status_code == 404

    # Off hides past battles from both, whoever turned it off; back on shows them again.
    users().set_sharing("bob", False)
    for me, them in (("alice", "bob"), ("bob", "alice")):
        assert fight(client, them, me).status_code == 404
        assert listed(client, me) == {"battles": [], "records": []}
        assert client.get(f"/battles/{battle_id}", headers=auth(me)).status_code == 404
    users().set_sharing("bob", True)
    assert len(listed(client)["battles"]) == 1


def test_removing_a_friend_deletes_your_battles_together(client):
    fight(client)
    client.post("/battles", json={}, headers=auth())
    client.delete("/friends/bob", headers=auth())
    friends().add("alice", "bob")
    assert [b["opponent"]["is_bot"] for b in listed(client)["battles"]] == [True]
    assert listed(client, "bob")["battles"] == []


def test_deleting_your_account_leaves_nothing_behind(client):
    fight(client)
    client.post("/battles", json={}, headers=auth())
    assert client.delete("/me", headers=auth()).status_code == 204
    assert boto3.resource("dynamodb").Table("friends").scan()["Items"] == []
    keys = [o["Key"] for o in boto3.client("s3").list_objects_v2(Bucket="data")["Contents"]]
    assert keys == [battle_profile_key("bob"), battle_profile_key("carol")]


def test_not_ready_or_not_enough_says_so(client):
    boto3.client("s3").delete_object(Bucket="data", Key=battle_profile_key("bob"))
    assert "Bob's stats" in fight(client).json()["detail"]
    put_profile("bob", {**listener(2), "at": [1], "song": [0], "sec": [200]})
    assert fight(client).status_code == 409


def test_requests_are_checked(client):
    assert fight(client, rounds=7).status_code == 422
    assert client.post("/battles", json={}).status_code == 401
    assert client.get("/battles").status_code == 401
