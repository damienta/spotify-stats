# ruff: noqa: E501
import random
import re
from collections import Counter

import pytest

from stats_api import battles
from stats_api.average_joe import average_joe
from stats_api.battles import (
    DAY,
    LENGTHS,
    ROUNDS,
    Draw,
    NotEnough,
    Side,
    battle,
    decide,
    draw_rounds,
)
from stats_api.genres import broad_genres
from stats_api.roasts import AWARD_LINES, ROASTS

BY_ID = {r.id: r for r in ROUNDS}
START = 20_000  # A day in 2024.


def profile(plays):
    """From (day, minute, artist, song, seconds) or the same with an album."""
    artists, albums, songs, rows = {}, {}, {}, []
    for day, minute, artist, song, sec, *album in plays:
        a = artists.setdefault(artist, len(artists))
        b = albums.setdefault((album[0] if album else f"{artist} LP", a), len(albums))
        s = songs.setdefault((song, a, b, f"id-{song}"), len(songs))
        rows.append(((START + day) * DAY + minute, s, sec))
    rows.sort()
    return {
        "artists": list(artists),
        "albums": [list(k) for k in albums],
        "songs": [list(k) for k in songs],
        "at": [r[0] for r in rows],
        "song": [r[1] for r in rows],
        "sec": [r[2] for r in rows],
    }


def side(name, plays):
    return Side(name, profile(plays), START, START + 400)


def play(round_id, a, b, used=(), seed=1):
    scores = BY_ID[round_id].play(
        Draw(side("Ann", a), side("Bob", b), random.Random(seed), set(used))
    )
    return scores and (scores[0].value, scores[1].value)


def many(n, artist, song="Song", day=0, minute=600, sec=200, album=None):
    extra = [] if album is None else [album]
    return [(day, minute + i * 4, artist, song, sec, *extra) for i in range(n)]


A = many(12, "Both") + many(3, "Mine", "M1", day=1) + many(1, "Mine", "M2", day=2)
B = many(20, "Both") + many(4, "Yours", "Y1", day=1)


@pytest.mark.parametrize(
    ("round_id", "a", "b", "expected"),
    [
        # Rank 1 is shared, so it's rank 2.
        ("biggest_fan", A + many(8, "Both", day=3) + many(11, "Mine"), B + many(11, "Yours") + many(2, "Mine"), (0, 400)),
        ("biggest_fan", A, B, None),  # Four plays isn't a favourite.
        ("stalker", A, B, (12 * 200, 20 * 200)),
        ("repeat_offender", A, B, (12, 20)),
        ("obsession", A, B, (2400, 4000)),
        ("dedicated_fan", A, B, None),
        ("music_addict", A, B, (3200, 4800)),
        ("music_twin", A, B, (12 / 16, 20 / 24)),
        ("shared_obsession", A, B, (2400, 4000)),
        ("secret_admirer", A, B, None),
        ("secret_admirer", many(11, "Mine") + many(2, "Yours"), many(11, "Yours") + many(1, "Mine"), (2, 1)),
        ("musical_betrayal", A, B, (800, 800)),
        ("taste_thief", A, B, None),
        ("opposites", A, B, (1, 1)),
        ("three_am", many(3, "X", minute=60) + many(1, "X"), B, (0.75, 0)),
        ("repeat_button", A, B, (12, 20)),
        ("one_hit_wonder", many(1, "Once") + many(5, "X", day=300), B, (1, 0)),
        ("commitment_issues", A + many(2, "Two"), B, (1, 0)),
        ("main_character", A, B, None),
        ("main_character", many(45, "X") + many(15, "Y", day=1), many(60, "Z"), (0.75, 1)),
        ("one_album_wonder", many(3, "X", album="LP") + many(9, "X", "S2", 1, album=""), B, (600, 4000)),
        ("musical_hoarder", A, B, (3, 2)),
        ("commitment_award", A, B, (1, 0)),
        ("biggest_devotee", A, B, (2400, 4000)),
        ("biggest_devotee", many(9, "Both"), B, None),
        ("artist_rivalry", A, B, (12, 20)),
        ("artist_collector", A, B, (2, 2)),
        ("ultimate_fan", A, B, (12 / 16, 20 / 24)),
    ],
)  # fmt: skip
def test_rounds_count_the_right_thing(round_id, a, b, expected):
    assert play(round_id, a, b) == (expected and pytest.approx(expected))


def test_one_hit_wonder_only_counts_artists_from_over_three_months_ago():
    plays = many(1, "Old") + many(1, "New", day=390) + many(5, "Regular", day=399)
    assert play("one_hit_wonder", plays, plays) == (1, 1)


def test_dedicated_fan_is_days_in_a_row():
    fan = [p for d in (0, 1, 2, 5, 6) for p in many(1, "Yours", day=d)] + many(10, "Mine", "M")
    owner = many(10, "Yours", "Y") + many(1, "Mine")
    assert play("dedicated_fan", fan, owner) == (3, 1)


def test_morning_person_is_the_earliest_and_ignores_the_night_before():
    early = [p for d in range(5) for p in many(1, "X", day=d, minute=420)]
    early += many(1, "X", day=0, minute=30)
    late = [p for d in range(5) for p in many(1, "X", day=d, minute=600)]
    assert play("morning_person", early, late) == (420, 600)
    a, b = BY_ID["morning_person"].play(Draw(side("A", early), side("B", late), random, set()))
    assert a.shown == "07:00"
    assert decide(BY_ID["morning_person"], a, b) == "a"
    assert play("morning_person", early[:4], late) is None


def test_marathon_stops_at_a_half_hour_break_and_crosses_midnight():
    night = [(0, 1430, "X", "S", 600), (1, 0, "X", "S", 600), (1, 10, "X", "S", 600)]
    after = [(1, 60, "X", "S", 600)]
    # Finishes at 23:50, 00:00 and 00:10; the next starts at 00:50.
    assert play("marathon", night + after, night[:1]) == (40 - 10, 10)


def test_too_close_or_too_small_has_no_winner():
    fan = BY_ID["biggest_fan"]
    score = lambda v: battles.Score(v, str(v))  # noqa: E731
    assert decide(fan, score(10_000), score(9_600)) is None
    assert decide(fan, score(10_000), score(9_000)) == "a"
    assert decide(fan, score(100), score(0)) is None


def listener(seed, days=200, offset=0):
    """A made-up person. How much and how widely they listen varies, as it does for people."""
    rng = random.Random(seed)
    artists, busiest = rng.randrange(40, 120), rng.randrange(8, 40)
    names = [f"Artist {n + offset}" for n in range(artists)]
    plays = []
    for day in range(days):
        minute = rng.randrange(1000)
        for _ in range(rng.randrange(4, busiest)):
            artist = names[min(int(rng.expovariate(0.08)), artists - 1)]
            if rng.random() < 0.02:  # Something a friend put on.
                artist = f"Artist {rng.randrange(60)}"
            minute += rng.randrange(3, 9)
            plays.append((day, minute, artist, f"{artist} {rng.randrange(6)}", 200))
    binge = rng.randrange(3, 15)
    plays += many(binge, names[3], f"{names[3]} 0", day=days // 2, minute=1100)
    return profile(plays)


def check_rules(rounds, length):
    assert len(rounds) <= length
    ids = [r["id"] for r in rounds]
    assert len(set(ids)) == len(ids)
    # Fifteen rounds can need a second one from a family; ten shouldn't.
    if length <= 10:
        assert max(Counter(BY_ID[i].family for i in ids).values()) == 1
    # An artist may be on both sides of one round, never in two rounds.
    per_round = [{r[s]["artist"] for s in "ab"} - {None} for r in rounds]
    assert sum(map(len, per_round)) == len(set().union(*per_round))
    assert not re.search(r"[{}]", "".join(r["roast"] + r["question"] for r in rounds))
    for r in rounds:
        # The clue is fair (as much for one as the other) and never the answer.
        assert len(r["a"]["examples"]) == len(r["b"]["examples"]) <= 3
        for s in "ab":
            assert r[s]["hint"]
            assert r[s]["shown"] not in r[s]["hint"]


GENRES = [
    "hip hop",
    "indie rock",
    "house",
    "pop",
    "jazz",
    "soul",
    "k pop",
    "reggae",
    "metal",
    "folk",
    "latin",
    "opera",
]


def test_a_thousand_random_battles_follow_the_rules():
    def sides(n):
        a, b = listener(n, days=130), listener(n + 100, days=130, offset=n * 12)
        ids = sorted({s[3] for p in (a, b) for s in p["songs"]})
        years = {i: 1970 + random.Random(i).randrange(55) for i in ids}
        # What the lookups know: about nine artists in ten.
        facts = {}
        for i in ids:
            key = i.removeprefix("id-").rsplit(" ", 1)[0].casefold()
            rng = random.Random(key)
            genres = [GENRES[min(int(rng.expovariate(0.4)), len(GENRES) - 1)] for _ in "ab"]
            if rng.random() < 0.9:
                facts[i] = {key: {"genres": genres, "views": int(10 ** rng.uniform(1, 6))}}
        return (
            Side("Ann", a, START, START + 129, years, facts),
            Side("Bob", b, START, START + 129, years, facts),
        )

    pairs = [sides(n) for n in range(5)]
    seen, lengths, obvious, clueless, lopsided = Counter(), Counter(), 0, 0, 0
    for seed in range(1000):
        length = (5, 10, 10, 15)[seed % 4]
        rounds = draw_rounds(*pairs[seed % 5], length, random.Random(seed))
        check_rules(rounds, length)
        seen.update(r["id"] for r in rounds)
        obvious += length <= 10 and any(r["id"] == "music_addict" for r in rounds)
        lengths[length, len(rounds)] += 1
        clueless += sum(not r["a"]["examples"] for r in rounds)
        wins = max(Counter(r["winner"] for r in rounds).values())
        lopsided += length <= 10 and wins > max(length * 0.7, 3)
    assert (lengths[5, 5], lengths[10, 10]) == (250, 500)
    # Fifteen can stop one short rather than use an artist twice.
    assert lengths[15, 15] > 200
    assert lengths[15, 15] + lengths[15, 14] == 250
    # Every round turns up, and the obvious one stays rare. Nobody here uploaded a history.
    assert set(seen) == {r.id for r in ROUNDS if not r.history}
    assert obvious < 150  # Of 750.
    # Nearly every round has music to show, and always tapping one name rarely wins. (It can
    # when one person leads nearly everything, and most at 15, which uses nearly every round.)
    assert clueless < 300  # Of about 10,000.
    assert lopsided < 100  # Of 750, from pairs where one leads nearly everything.


def historic(plays, skips=()):
    return Side("Ann", {**profile(plays), "history": True, "skips": skips}, START, START + 1000)


def ev(artist, *days):
    """One play of an artist on each of these days."""
    return [(d, 600, artist, f"{artist} S", 200) for d in days]


OLD = ev("Both", *range(0, 900, 30)) + ev("Gone", *range(100, 140)) + ev("Late", *range(500, 512))
NEW = ev("Both", *range(200, 220)) + ev("Gone", *range(120, 130), 700) + ev("Late", *range(50, 62))


@pytest.mark.parametrize(
    ("round_id", "expected"),
    [
        # "Both" is their biggest shared artist, by time.
        ("day_one", (START + 100, START + 120)),
        # Every 30 days from October 2024 to February 2027; April and May 2025 for Bob.
        ("loyalist", (29, 2)),
        ("latecomer", (450, 200)),
        ("copycat", (1, 2)),
        # Bob picked up "Both" and "Gone" within a year of Ann; Ann took 450 days over "Late".
        ("influencer", (2, 0)),
        ("trendsetter", None),  # Under five shared artists.
        ("short_attention_span", (0.25, 0.1)),
        ("forgotten_favourite", (40 * 200, 20 * 200)),
        ("comeback", (30, 571)),
    ],
)
def test_history_rounds_count_the_right_thing(round_id, expected):
    a = historic(OLD, [[START, 50, 200], [START - 5, 90, 90]])
    b = historic(NEW, [[START + 9, 10, 100]])
    scores = BY_ID[round_id].play(Draw(a, b, random.Random(1), set()))
    assert (scores and (scores[0].value, scores[1].value)) == (expected and pytest.approx(expected))


def test_first_means_first_ever_even_before_the_days_they_share():
    early = {**profile(ev("Both", 0) + ev("Both", *range(300, 320))), "history": True}
    late = {**profile(ev("Both", *range(250, 320))), "history": True}
    sides = (
        Side("Ann", early, START + 250, START + 320),
        Side("Bob", late, START + 250, START + 320),
    )
    a, b = BY_ID["first_blood"].play(Draw(*sides, random.Random(1), set()))
    assert (a.shown, a.value) == ("Oct 2024", START)
    assert decide(BY_ID["first_blood"], a, b) == "a"


def test_history_rounds_need_both_histories():
    a, b = listener(1, days=600), listener(2, days=600, offset=5)
    old = {"history": True, "skips": [[START + d, 3 + d % 5, 20] for d in range(600)]}

    def ids(one, two):
        sides = Side("Ann", one, START, START + 599), Side("Bob", two, START, START + 599)
        drawn = Counter()
        for seed in range(60):
            rounds = draw_rounds(*sides, 10, random.Random(seed))
            check_rules(rounds, 10)
            drawn.update(r["id"] for r in rounds)
        return drawn

    history = {r.id for r in ROUNDS if r.history}
    assert not history & set(ids({**a, **old}, b))
    assert len(history & set(ids({**a, **old}, {**b, **old}))) >= 5


def test_how_old_the_music_is_leaves_out_reissues_and_unknown_songs():
    old = (
        many(60, "X", "Old")
        + many(60, "X", "Hits", album="Greatest Hits")
        + many(9, "X", "Unknown")
    )
    a = old + many(40, "X", "New")
    b = many(100, "Y", "New")
    years = {"id-Old": 1980, "id-New": 2020, "id-Hits": 2015}

    def go(round_id, one, two):
        sides = (Side(n, profile(p), START, START, years) for n, p in (("Ann", one), ("Bob", two)))
        return BY_ID[round_id].play(Draw(*sides, random.Random(1), set()))

    ann, bob = go("nostalgia_merchant", a, b)
    assert (ann.shown, bob.shown) == ("1996", "2020")
    assert decide(BY_ID["nostalgia_merchant"], ann, bob) == "a"
    assert [s.value for s in go("time_traveller", a, b)] == [0.6, 0]
    assert go("time_traveller", a, many(99, "Y", "New")) is None  # Too few to judge by.


FACTS = {
    f"id-{artist}": {artist.casefold(): {"genres": genres, "views": views}}
    for artist, genres, views in [
        ("Rapper", ["hip hop", "pop rap", "house music"], 900_000),
        ("Singer", ["neo soul", "contemporary r&b", "pop", "disco"], 40_000),
        ("Band", ["indie rock"], 2_999),
        ("Nobody", [], 0),
    ]
}


def with_facts(name, plays, facts=FACTS):
    return Side(name, profile(plays), START, START + 400, None, facts)


def one_song_each(**plays):
    return [p for artist, n in plays.items() for p in many(n, artist, artist)]


def test_genre_and_fame_rounds_count_the_right_thing():
    ann = with_facts("Ann", one_song_each(Rapper=60, Singer=20, Band=20))
    bob = with_facts("Bob", one_song_each(Rapper=10, Singer=60, Nobody=30))

    def go(round_id, seed=1):
        return BY_ID[round_id].play(Draw(ann, bob, random.Random(seed), set()))

    # Ann: hip-hop, electronic, R&B, pop, indie. Bob: the same without indie.
    assert [s.value for s in go("rabbit_hole")] == [5, 4]
    seen = {}
    for seed in range(30):
        a, b = go("genre_rivalry", seed)
        assert a.quote == b.quote
        seen[a.quote] = (round(a.value, 2), round(b.value, 2))
    # Bob's unknown artist doesn't count against his genres.
    assert seen["hip-hop"] == (0.6, 0.14)
    assert seen["R&B and soul"] == (0.2, 0.86)
    assert "indie" not in seen  # Only Ann plays it.
    a, b = go("mainstreamer")
    assert (a.shown, b.shown) == ("900K views", "40K views")
    a, b = go("underground_expert")
    assert (a.shown, b.shown) == ("1 artist", "1 artist")
    assert battles.award_values(bob)["The Gatekeeper"][1] == "30%"


def test_genre_and_fame_need_most_of_both_peoples_listening_to_be_known():
    known = with_facts("Ann", one_song_each(Rapper=60))
    unknown = with_facts("Bob", one_song_each(Rapper=40, Mystery=60))
    draw = Draw(known, unknown, random.Random(1), set())
    for round_id in ("rabbit_hole", "genre_rivalry", "mainstreamer", "underground_expert"):
        assert BY_ID[round_id].play(draw) is None
    titles = {award["title"] for award in battles.awards(known, unknown).values()}
    assert "The Gatekeeper" not in titles


def test_the_gatekeeper_needs_a_real_gap():
    a = with_facts("Ann", one_song_each(Rapper=50, Band=50))
    b = with_facts("Bob", one_song_each(Rapper=100))
    assert battles.awards(a, b)["a"]["title"] == "The Gatekeeper"


@pytest.mark.parametrize(
    ("genres", "broad"),
    [
        (["pop rap", "hip hop", "contemporary r&b", "pop music"], ["hip-hop", "R&B and soul"]),
        (["british hip hop", "grime (music genre)"], ["hip-hop"]),
        (["k pop", "pop music"], ["K-pop and J-pop", "pop"]),
        (["new flamenco", "urbano music", "art pop"], ["Latin music", "pop"]),
        (["afrobeats", "reggae", "dancehall"], ["Afrobeats", "reggae and dancehall"]),
        (["indie rock", "garage rock", "post punk revival"], ["indie", "rock"]),
        (["alternative r&b", "trip hop", "jazz"], ["R&B and soul", "electronic music", "jazz and blues"]),
        (["jungle music", "drum and bass", "dubstep"], ["electronic music"]),
        (["rap metal", "folk punk", "blues rock"], ["metal and punk", "rock"]),
        (["synth pop", "dance pop", "electropop"], ["pop"]),
        (["rhythm and blues", "dub music", "spoken word"], ["R&B and soul", "reggae and dancehall"]),
    ],
)  # fmt: skip
def test_wikipedias_genres_sort_into_broad_ones(genres, broad):
    assert broad_genres(genres) == broad


def test_the_roast_never_gives_a_name_away_or_repeats_the_ending():
    turned_up = 0
    for seed in range(20):
        a = Side("Ann", listener(seed), START, START + 199)
        b = Side("Bob", listener(seed + 50), START, START + 199)
        scores = BY_ID["the_roast"].play(Draw(a, b, random.Random(seed), set()))
        if not scores:  # They're too alike to tell apart.
            continue
        turned_up += 1
        quote = scores[0].quote
        assert quote == scores[1].quote
        assert "This person" in quote
        ending = [award["title"] for award in battles.awards(a, b).values()]
        used = [line.format(name="This person") for title in ending for line in AWARD_LINES[title]]
        assert quote not in used
    assert turned_up >= 10


def test_twists():
    sides = (
        Side("Ann", listener(1), START, START + 199),
        Side("Bob", listener(2, offset=5), START, START + 199),
    )
    flips = set()
    for seed in range(120):
        length = (5, 10, 15)[seed % 3]
        rounds = draw_rounds(*sides, length, random.Random(seed))
        assert sorted(r["points"] for r in rounds) == [1] * (len(rounds) - 1) + [2]
        special = Counter(r["special"] for r in rounds if r["special"])
        assert max(special.values(), default=0) <= 1
        assert len(special) <= (1 if length == 5 else 2)
        if length > 5:
            assert special["blind"] == 1
        for r in rounds:
            if r["special"] == "mystery":
                assert r["a"]["name"] not in r["question"]
                assert "this artist" in r["question"]
            if r["special"] == "blind":
                assert r["id"] != "the_roast"
                flips.add(r["flip"])
    assert flips == {True, False}


def test_no_round_is_won_on_equal_numbers():
    a = listener(1)
    result = battle(("Ann", a), ("Bob", listener(3)), 10, random.Random(1))
    assert all(r["a"]["shown"] != r["b"]["shown"] for r in result["rounds"])
    with pytest.raises(NotEnough):
        battle(("Ann", a), ("Bob", listener(1)), 10, random.Random(1))


def test_a_rematch_brings_new_rounds():
    a, b = ("Ann", listener(1)), ("Bob", listener(2, offset=5))
    first = battle(a, b, 5, random.Random(1))
    again = battle(a, b, 5, random.Random(2), last=first)
    assert not {r["id"] for r in first["rounds"]} & {r["id"] for r in again["rounds"]}


def test_only_days_both_have_count():
    long, short = listener(1, days=300), listener(2, days=50)
    result = battle(("Ann", long), ("Bob", short), 5, random.Random(1))
    assert (result["from"], result["to"]) == ("2024-10-04", "2024-11-22")


def test_too_little_listening_is_refused():
    with pytest.raises(NotEnough):
        battle(("Ann", listener(1)), ("Bob", profile(many(5, "X"))), 5, random.Random(1))
    empty = profile([])
    with pytest.raises(NotEnough):
        battle(("Ann", empty), ("Bob", listener(1)), 5, random.Random(1))


def test_average_joe_is_the_same_person_every_time():
    you = listener(1)
    joe = average_joe("ann", you)
    assert joe == average_joe("ann", you)
    assert joe["at"] == sorted(joe["at"])
    assert {m // DAY for m in joe["at"]} <= set(range(START, START + 200))
    assert 15 < len(joe["at"]) / 200 < 25
    # Some of your artists, so you have something to fight over.
    assert 10 < len(set(joe["artists"]) & set(you["artists"])) < len(you["artists"])
    for length in LENGTHS:
        result = battle(("Ann", you), ("Average Joe", joe), length, random.Random(length))
        check_rules(result["rounds"], length)
        assert len(result["rounds"]) >= min(length, 10)


def test_average_joe_keeps_to_a_year_and_stays_average():
    joe = average_joe("ann", listener(1, days=1000))
    days = [m // DAY for m in joe["at"]]
    assert max(days) == START + 999
    assert min(days) >= START + 999 - 364
    assert max(Counter(joe["song"]).values()) < 365
    assert all(s[3] for s in joe["songs"])  # Everything he plays has a picture.


def test_every_round_and_award_has_something_to_say():
    assert set(ROASTS) == set(BY_ID)
    known = with_facts("Ann", one_song_each(Rapper=60))
    assert set(AWARD_LINES) == set(battles.award_values(known))
    result = battle(("Ann", listener(1)), ("Bob", listener(3)), 10, random.Random(1))
    assert result["score"]["a"] + result["score"]["b"] == 10
    assert "{" not in result["verdict"]
    assert all(len(lines) >= 2 for lines in (*ROASTS.values(), *AWARD_LINES.values()))
