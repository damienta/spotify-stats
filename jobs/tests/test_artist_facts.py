import httpx
import pytest

from stats_ingest.catalog import CATALOG_KEY, Catalog
from stats_jobs.artist_facts import (
    REFRESH_S,
    WIKIDATA,
    add_facts,
    due,
    info_box_genres,
    look_up,
    wiki_fetch,
)

BOX = """{{Infobox musical artist
| name = Someone
| genre = <!-- [[Polka]] needs a source -->{{flatlist|
* [[Hip-hop]]<ref>[[Some paper]]</ref>
* [[Contemporary R&B|R&B]]
* [[Political hip hop#Conscious hip hop|conscious hip hop]]
}}
| years_active = 2011
| label = [[Big Records]]
}}
'''Someone''' plays [[jazz]]."""


class FakeWiki:
    """Knows a1 (whose page has moved) and a2, which has no English page. Nobody else."""

    def __init__(self, days=(300, None, 100), fail=False):
        self.days, self.fail, self.calls = days, fail, []

    def __call__(self, url, params):
        self.calls.append(params)
        if self.fail:
            raise httpx.ConnectError("down")
        if params.get("list") == "search":
            known = [i for i in ("a1", "a2") if f"P1902={i}" in params["srsearch"]]
            return {"query": {"search": [{"title": f"Q{i}"} for i in known]}}
        if url == WIKIDATA:
            claim = {"mainsnak": {"datavalue": {"value": "a1"}}}
            blank = {"mainsnak": {}}
            page = {"enwiki": {"title": "Old Name"}}
            return {
                "entities": {
                    "Qa1": {"claims": {"P1902": [blank, claim]}, "sitelinks": page},
                    "Qa2": {"claims": {"P1902": [claim]}, "sitelinks": {}},
                }
            }
        page = {"title": "New Name"}
        if "pvipcontinue" not in params:
            page["revisions"] = [{"slots": {"main": {"content": BOX}}}]
            return {"query": {"pages": [page]}, "continue": {"pvipcontinue": "1"}}
        page["pageviews"] = {str(n): v for n, v in enumerate(self.days)}
        moved = [{"from": "Old Name", "to": "New Name"}]
        return {"query": {"pages": [page], "redirects": moved}}


def catalog(*artist_ids, facts=None):
    tracks = {f"t{n}": {"artists": [{"id": i, "name": i}]} for n, i in enumerate(artist_ids)}
    c = Catalog(lambda path: None, tracks={**tracks, "gone": None, "bare": {"artists": []}})
    c.facts = facts or {}
    return c


def test_genres_come_from_the_info_box_only():
    assert info_box_genres(BOX) == ["hip hop", "contemporary r&b", "political hip hop"]
    assert info_box_genres("{{hlist|[[Jazz]]}}") == []
    assert info_box_genres("| genre =\n| label = [[Big Records]]\n}}") == []
    assert info_box_genres("| genre = {{hlist\n|[[Neo soul]]\n|[[Funk]]}}\n}}") == [
        "neo soul",
        "funk",
    ]


def test_an_artist_gets_their_pages_genres_and_views():
    found = look_up(["a1", "a2", "a3"], FakeWiki())
    assert found["a1"]["genres"] == ["hip hop", "contemporary r&b", "political hip hop"]
    assert found["a1"]["views"] == 6000  # 200 a day; the day without a count is left out.
    assert found["a2"] == found["a3"] == {"genres": [], "views": 0}


def test_new_artists_come_before_old_facts_and_nobody_twice():
    facts = {
        "stale": {"checked_at": 5},
        "older": {"checked_at": 1},
        "fresh": {"checked_at": REFRESH_S},
    }
    c = catalog("fresh", "stale", "older", "once", "twice", "twice", facts=facts)
    assert due(c, REFRESH_S + 10) == ["twice", "once", "older", "stale"]


def test_a_run_stops_when_time_is_short_or_the_wiki_refuses():
    c = catalog(*(f"b{n}" for n in range(50)))
    assert add_facts(c, FakeWiki(), lambda: 59) == 0
    assert add_facts(c, FakeWiki(fail=True), lambda: 300) == 0
    assert not c.changed
    # A day when Wikipedia has no figures for anyone isn't remembered as "nobody's famous".
    known = catalog("a1")
    assert add_facts(known, FakeWiki(days=(None,)), lambda: 300) == 0
    assert known.facts == {}

    left = iter([300, 100, 50])
    assert add_facts(c, FakeWiki(), lambda: next(left)) == 40
    assert len(c.facts) == 40
    assert c.changed


def test_facts_are_saved_with_the_catalogue(aws):
    import boto3

    s3 = boto3.client("s3")
    c = catalog("a1")
    add_facts(c, FakeWiki(), lambda: 300)
    c.save(s3, "data")
    assert s3.head_object(Bucket="data", Key=CATALOG_KEY)
    assert Catalog.load(s3, "data", lambda path: None).facts == c.facts


def test_requests_are_spaced_out_and_refusals_raise():
    slept, now = [], [0.0]
    answers = [
        httpx.Response(200, json={"query": {}}),
        httpx.Response(200, json={"error": {"code": "maxlag"}}),
        httpx.Response(429),
    ]
    sent = []

    def handler(request):
        sent.append(request)
        return answers[len(sent) - 1]

    http = httpx.Client(transport=httpx.MockTransport(handler))
    fetch = wiki_fetch(http, clock=lambda: now[0], sleep=slept.append)
    fetch(WIKIDATA, {"action": "query"})
    with pytest.raises(RuntimeError, match="maxlag"):
        fetch(WIKIDATA, {})
    with pytest.raises(httpx.HTTPStatusError):
        fetch(WIKIDATA, {})
    assert slept == [7.0, 7.0]
    assert "stats" in sent[0].headers["User-Agent"]
