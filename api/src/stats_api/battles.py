"""Battles: two people's listening compared over a few random, funny rounds.

The stats job saves everyone's plays in a compact file (stats_jobs.battle_profile). A battle
reads two of them, keeps only the days both people have plays for, and draws rounds from four
decks. Every number shown is counted from those plays; a round that can't be decided fairly
returns None and another is drawn. See docs/plans/battles.md.
"""

from __future__ import annotations

import gzip
import json
import random
import re
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import date, timedelta
from functools import cached_property
from statistics import median
from typing import Any

from stats_api.friends import name_key, taste_match
from stats_api.genres import broad_genres
from stats_api.roasts import AWARD_LINES, DRAW_LINES, ROASTS

DAY = 1440
EPOCH = date(1970, 1, 1)
LENGTHS = {
    5: {"A": 1, "B": 1, "C": 2, "D": 1},
    10: {"A": 2, "B": 2, "C": 3, "D": 3},
    15: {"A": 4, "B": 4, "C": 4, "D": 3},
}
# Fewer rounds than this isn't a battle.
MIN_ROUNDS = 3
# Fewer plays than this isn't a favourite, however high it ranks for someone new.
REAL_PLAYS = 10
# Numbers within 5% of each other make a dull round: used only if there are too few others.
CLOSE = 0.05
# How much music each side shows while people guess.
EXAMPLES = 3
# Fewer plays than this with a known release year isn't enough to judge someone's era by.
MIN_DATED = 100
# Genres and fame count only when known for artists making up this much of someone's listening.
MOSTLY = 0.5
# A genre is part of someone's listening from this share of it.
REAL_GENRE = 0.05
# Under 100 views a day, an artist's Wikipedia page is one hardly anyone reads.
HIDDEN_GEM_VIEWS = 3000
# These carry the date they were put out again, not when the music was made.
REISSUE = re.compile(
    r"remaster|anniversary|deluxe|re-?issue|greatest hits|best of|essential|collection|\blive\b",
    re.IGNORECASE,
)


class NotEnough(Exception):
    """The two people don't have enough listening over the same days."""


def unpack(body: bytes) -> dict[str, Any]:
    return json.loads(gzip.decompress(body))


# Track id -> the key of each artist on it -> their genres and monthly Wikipedia views, where
# those have been looked up (stats_jobs.artist_facts).
Facts = dict[str, dict[str, dict[str, Any]]]


class Side:
    """One player's plays between two days, counted the ways the rounds need."""

    def __init__(
        self,
        name: str,
        profile: dict[str, Any],
        first: int,
        last: int,
        years: dict[str, int] | None = None,
        facts: Facts | None = None,
    ) -> None:
        self.name = name
        self.first, self.last = first, last
        names = profile["artists"]
        self.keys = [name_key(a) for a in names]
        self.names = dict(zip(self.keys, names, strict=True))
        self.albums, self.songs = profile["albums"], profile["songs"]
        self.profile = profile
        # Track id -> the year it came out, where that's been looked up.
        self.years = years or {}
        self.facts = facts or {}
        # Whether they've uploaded their Spotify history, so "first" really means first.
        self.history = bool(profile.get("history"))
        self.plays = [
            (at, s, sec)
            for at, s, sec in zip(profile["at"], profile["song"], profile["sec"], strict=True)
            if first <= at // DAY <= last
        ]
        self.total = sum(sec for *_, sec in self.plays)
        self.artist_plays: Counter[str] = Counter()
        self.artist_secs: Counter[str] = Counter()
        self.song_plays: Counter[int] = Counter()
        for _, s, sec in self.plays:
            key = self.artist_of(s)
            self.artist_plays[key] += 1
            self.artist_secs[key] += sec
            self.song_plays[s] += 1

    def artist_of(self, song: int) -> str:
        return self.keys[self.songs[song][1]]

    def song_name(self, song: int) -> str:
        return f"{self.songs[song][0]} by {self.names[self.artist_of(song)]}"

    @cached_property
    def top(self) -> list[str]:
        """Artists by time listened."""
        return [k for k, _ in self.artist_secs.most_common()]

    @cached_property
    def artist_song(self) -> dict[str, int]:
        """Each artist's most-played song, to find a picture with."""
        best: dict[str, int] = {}
        for s, _ in self.song_plays.most_common():
            best.setdefault(self.artist_of(s), s)
        return best

    @cached_property
    def artist_days(self) -> dict[str, set[int]]:
        days: dict[str, set[int]] = defaultdict(set)
        for at, s, _ in self.plays:
            days[self.artist_of(s)].add(at // DAY)
        return days

    @cached_property
    def first_ever(self) -> dict[str, int]:
        """The day each artist was first played, from before these two's shared days too."""
        first: dict[str, int] = {}
        for at, s in zip(self.profile["at"], self.profile["song"], strict=True):
            first.setdefault(self.artist_of(s), at // DAY)
        return first

    @cached_property
    def song_year(self) -> dict[int, int]:
        """The year each song came out, for those known and not on a reissue."""
        found = {}
        for s in self.song_plays:
            title, _, album, track_id = self.songs[s]
            year = self.years.get(track_id)
            if year and not REISSUE.search(f"{title} {self.albums[album][0]}"):
                found[s] = year
        return found

    @cached_property
    def artist_facts(self) -> dict[str, dict[str, Any]]:
        found: dict[str, dict[str, Any]] = {}
        for s in self.song_plays:
            key = self.artist_of(s)
            facts = self.facts.get(self.songs[s][3], {}).get(key)
            if facts:
                found.setdefault(key, facts)
        return found

    def _mostly_known(self, keys: Iterable[str]) -> bool:
        return sum(self.artist_secs[k] for k in keys) >= MOSTLY * self.total > 0

    @cached_property
    def genres(self) -> dict[str, list[str]]:
        """Each artist's broad genres, or nothing if that's not known for most listening."""
        found = {k: broad_genres(f["genres"]) for k, f in self.artist_facts.items()}
        found = {k: genres for k, genres in found.items() if genres}
        return found if self._mostly_known(found) else {}

    @cached_property
    def genre_shares(self) -> dict[str, float]:
        """How much of their listening is to artists of each genre, out of those known. An artist
        counts fully towards each of theirs, so these add up to more than one."""
        known = sum(self.artist_secs[k] for k in self.genres)
        secs: Counter[str] = Counter()
        for key, genres in self.genres.items():
            for genre in genres:
                secs[genre] += self.artist_secs[key]
        return {genre: n / known for genre, n in secs.items() if n >= REAL_GENRE * known}

    @cached_property
    def fame(self) -> dict[str, int]:
        """Each artist's monthly Wikipedia views, or nothing if not known for most listening."""
        found = {k: f["views"] for k, f in self.artist_facts.items()}
        return found if self._mostly_known(found) else {}

    @cached_property
    def last_played(self) -> dict[str, int]:
        return {self.artist_of(s): at // DAY for at, s, _ in self.plays}

    # The next few read every play, and a battle can try the same round several times.

    @cached_property
    def album_runs(self) -> float:
        """How often the next play is another song from the same album."""
        same = 0
        previous = previous_album = None
        for _, s, _ in self.plays:
            album = self.songs[s][2]
            if album == previous_album and s != previous and self.albums[album][0]:
                same += 1
            previous, previous_album = s, album
        return same / max(len(self.plays) - 1, 1)

    @cached_property
    def busiest_day(self) -> tuple[tuple[int, int], int]:
        """The day and song with the most plays of one song in a day, and how many."""
        return Counter((at // DAY, s) for at, s, _ in self.plays).most_common(1)[0]

    @cached_property
    def biggest_month(self) -> tuple[float, tuple[int, int], str] | None:
        """The largest share one artist took of a month: the share, the month and the artist."""
        month_of: dict[int, tuple[int, int]] = {}
        months: dict[tuple[int, int], Counter[str]] = defaultdict(Counter)
        plays: Counter[tuple[int, int]] = Counter()
        for at, s, sec in self.plays:
            day = at // DAY
            month = month_of.get(day)
            if month is None:
                on = EPOCH + timedelta(days=day)
                month = month_of[day] = (on.year, on.month)
            months[month][self.artist_of(s)] += sec
            plays[month] += 1
        return max(
            (
                (artists[key] / sum(artists.values()), month, key)
                for month, artists in months.items()
                if plays[month] >= 60  # A quiet month is easily taken over.
                for key in [artists.most_common(1)[0][0]]
            ),
            default=None,
        )


@dataclass
class Score:
    """One player's result: `value` decides it, `shown` and `detail` are what's displayed."""

    value: float
    shown: str
    detail: str = ""
    # The artist, song or album it's about, for its name and picture.
    kind: str | None = None
    name: str | None = None
    track_id: str | None = None
    # That artist's key, so no artist comes up twice in a battle.
    artist: str | None = None
    # Fills in {quote} in the question: the line to guess the subject of, or a genre.
    quote: str = ""
    # What's shown while people guess: some music and what it is, never a number.
    hint: str = ""
    examples: list[dict[str, Any]] = field(default_factory=list)

    def __post_init__(self) -> None:
        if self.name:
            self.hint = self.hint or self.name
            self.examples = [{"kind": self.kind, "name": self.name, "track_id": self.track_id}]


@dataclass
class Draw:
    """What a round can use: both players, chance, and artists this battle has already used."""

    a: Side
    b: Side
    rng: random.Random
    used: set[str]
    # Music already shown as an example, so the same few pictures don't come up every round.
    shown: set[str] = field(default_factory=set)

    def both(self, score: Callable[[Side, Side], Score | None]) -> tuple[Score, Score] | None:
        a, b = score(self.a, self.b), score(self.b, self.a)
        if not (a and b):
            return None
        # As many examples for one as for the other: three against none would give it away.
        n = min(len(a.examples), len(b.examples))
        a.examples, b.examples = a.examples[:n], b.examples[:n]
        return a, b

    def artists(self, side: Side, keys: Iterable[str], hint: str) -> dict[str, Any]:
        """Up to three of `keys` as examples, best first. `side` must have played them."""
        return self._examples([about_artist(side, k) for k in keys], hint)

    def songs(self, side: Side, songs: Iterable[int], hint: str) -> dict[str, Any]:
        return self._examples([about_song(side, s) for s in songs], hint)

    def _examples(self, found: list[dict[str, Any]], hint: str) -> dict[str, Any]:
        fresh = [f for f in found if f["name"] not in self.shown]
        repeats = [f for f in found if f["name"] in self.shown]
        examples = [
            {"kind": f["kind"], "name": f["name"], "track_id": f["track_id"]}
            for f in (fresh + repeats)[:EXAMPLES]
        ]
        return {"hint": hint, "examples": examples}

    def some(self, items: Iterable[Any]) -> list[Any]:
        """A few at random, for "one or two plays" and the like, where none stands out."""
        found = sorted(items)
        return self.rng.sample(found, min(len(found), 3 * EXAMPLES))


def time_shown(secs: float) -> str:
    if secs < 60:
        return "0m" if not secs else "under 1m"
    if secs < 3600:
        return f"{secs // 60:.0f}m"
    hours = secs / 3600
    return f"{hours:.1f}h" if hours < 10 else f"{hours:,.0f}h"


def percent(share: float) -> str:
    return f"{100 * share:.0f}%"


def day_shown(day: int) -> str:
    d = EPOCH + timedelta(days=day)
    return f"{d.day} {d:%B %Y}"


def month_shown(day: int) -> str:
    return f"{EPOCH + timedelta(days=day):%b %Y}"


def wait_shown(days: int) -> str:
    if days >= 2 * 365:
        return f"{days / 365:.1f} years"
    if days >= 60:
        return f"{days / 30.4:.0f} months"
    return f"{days} {'day' if days == 1 else 'days'}"


def about_artist(side: Side, key: str) -> dict[str, Any]:
    """`side` must have played the artist."""
    track_id = side.songs[side.artist_song[key]][3]
    return {"kind": "artist", "name": side.names[key], "track_id": track_id, "artist": key}


def about_song(side: Side, song: int, kind: str = "track", name: str = "") -> dict[str, Any]:
    title, _, _, track_id = side.songs[song]
    return {
        "kind": kind,
        "name": name or title,
        "track_id": track_id,
        "artist": side.artist_of(song),
    }


# The rounds. Each returns both players' scores, or None when this pair can't play it.

Scores = tuple[Score, Score] | None


def _swapped_favourites(d: Draw) -> tuple[str, str] | None:
    """An artist from each top 10, at the same random rank: b's for a to answer for, and a's
    for b. Random, so it isn't always the obvious number one."""
    ranks = list(range(min(10, len(d.a.top), len(d.b.top))))
    d.rng.shuffle(ranks)
    for r in ranks:
        for_a, for_b = d.b.top[r], d.a.top[r]
        real = min(d.b.artist_plays[for_a], d.a.artist_plays[for_b]) >= REAL_PLAYS
        if real and for_a != for_b and not {for_a, for_b} & d.used:
            return for_a, for_b
    return None


def _most(side: Side) -> Callable[[str], float]:
    return lambda key: -side.artist_secs[key]


def _whose(them: Side, key: str) -> str:
    return f"{them.names[key]}, {them.name}'s no. {them.top.index(key) + 1}"


def biggest_fan(d: Draw) -> Scores:
    def score(me: Side, them: Side, key: str) -> Score:
        secs = me.artist_secs[key]
        whose = _whose(them, key)
        return Score(secs, time_shown(secs), f"of {whose}", hint=whose, **about_artist(them, key))

    keys = _swapped_favourites(d)
    return (score(d.a, d.b, keys[0]), score(d.b, d.a, keys[1])) if keys else None


def stalker(d: Draw) -> Scores:
    def score(me: Side, them: Side) -> Score:
        secs = sum(me.artist_secs[k] for k in them.top[:25])
        theirs = sorted((k for k in them.top[:25] if me.artist_secs[k]), key=_most(me))
        clue = d.artists(me, theirs, f"{them.name}'s favourites that {me.name} plays most")
        return Score(secs, time_shown(secs), f"of {them.name}'s top 25 artists", **clue)

    return d.both(score)


def repeat_offender(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        song, plays = me.song_plays.most_common(1)[0]
        name = me.song_name(song)
        return Score(plays, f"{plays:,} plays", f"of {name}", hint=name, **about_song(me, song))

    return d.both(score)


def obsession(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        key = me.top[0]
        secs = me.artist_secs[key]
        return Score(secs, time_shown(secs), f"of {me.names[key]}", **about_artist(me, key))

    return d.both(score)


def longest_run(days: set[int]) -> int:
    best = run = 0
    previous = None
    for day in sorted(days):
        run = run + 1 if previous is not None and day == previous + 1 else 1
        best, previous = max(best, run), day
    return best


def dedicated_fan(d: Draw) -> Scores:
    def score(me: Side, them: Side, key: str) -> Score:
        run = longest_run(me.artist_days.get(key, set()))
        shown = f"{run} {'day' if run == 1 else 'days'} in a row"
        whose = _whose(them, key)
        return Score(run, shown, f"of {whose}", hint=whose, **about_artist(them, key))

    keys = _swapped_favourites(d)
    return (score(d.a, d.b, keys[0]), score(d.b, d.a, keys[1])) if keys else None


def music_addict(d: Draw) -> Scores:
    days = max(d.a.last - d.a.first + 1, 1)
    return d.both(
        lambda me, _: Score(
            me.total,
            time_shown(me.total),
            f"about {time_shown(me.total / days)} a day",
            **d.artists(me, me.top[:9], "Most played"),
        )
    )


def music_twin(d: Draw) -> Scores:
    def score(me: Side, them: Side) -> Score:
        share = sum(s for k, s in me.artist_secs.items() if k in them.artist_secs) / me.total
        shared = [k for k in me.top if k in them.artist_secs]
        clue = d.artists(me, shared[:9], f"{me.name}'s most played of the artists you share")
        detail = f"of listening goes to artists {them.name} plays too"
        return Score(share, percent(share), detail, **clue)

    return d.both(score)


def _shared(d: Draw) -> list[str]:
    """Artists both have really played, that this battle hasn't used."""
    return sorted(
        k
        for k, n in d.a.artist_plays.items()
        if min(n, d.b.artist_plays[k]) >= REAL_PLAYS and k not in d.used
    )


def _time_on(me: Side, key: str) -> Score:
    secs = me.artist_secs[key]
    return Score(secs, time_shown(secs), f"of {me.names[key]}", **about_artist(me, key))


def shared_obsession(d: Draw) -> Scores:
    shared = _shared(d)
    if not shared:
        return None
    key = max(shared, key=lambda k: d.a.artist_secs[k] + d.b.artist_secs[k])
    return _time_on(d.a, key), _time_on(d.b, key)


def secret_admirer(d: Draw) -> Scores:
    def score(me: Side, them: Side) -> Score | None:
        rare = [
            k
            for k in them.top[:10]
            if 1 <= me.artist_plays[k] < REAL_PLAYS <= them.artist_plays[k] and k not in d.used
        ]
        if not rare:
            return None
        key = max(rare, key=lambda k: me.artist_plays[k])
        plays = me.artist_plays[key]
        shown = f"{plays} {'play' if plays == 1 else 'plays'}"
        whose = _whose(them, key)
        return Score(plays, shown, f"of {whose}", hint=whose, **about_artist(them, key))

    return d.both(score)


def musical_betrayal(d: Draw) -> Scores:
    def score(me: Side, them: Side) -> Score | None:
        ignored = [
            k
            for k in me.top[:10]
            if them.artist_secs[k] < CLOSE * me.artist_secs[k] and k not in d.used
        ]
        if not ignored:
            return None
        key = ignored[0]
        secs = me.artist_secs[key]
        detail = f"of {me.names[key]}. {them.name}: {time_shown(them.artist_secs[key])}"
        return Score(secs, time_shown(secs), detail, **about_artist(me, key))

    return d.both(score)


def taste_thief(d: Draw) -> Scores:
    def score(me: Side, them: Side) -> Score | None:
        top = me.top[:50]
        if len(top) < 10:
            return None
        known = [k for k in top if k in them.artist_plays]
        share = len(known) / len(top)
        detail = f"of a top {len(top)} that {them.name} plays too"
        clue = d.artists(me, known[:9], f"{me.name}'s favourites that {them.name} plays too")
        return Score(share, percent(share), detail, **clue)

    return d.both(score)


def opposites(d: Draw) -> Scores:
    def score(me: Side, them: Side) -> Score:
        new = [k for k in me.top if k not in them.artist_plays]
        clue = d.artists(me, new[:9], f"New to {them.name}")
        return Score(len(new), f"{len(new):,} artists", f"{them.name} has never played", **clue)

    return d.both(score)


def three_am(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        late = Counter(me.artist_of(s) for at, s, _ in me.plays if at % DAY < 5 * 60)
        share = late.total() / len(me.plays)
        clue = d.artists(me, [k for k, _ in late.most_common(9)], "Played after midnight")
        return Score(share, percent(share), "between midnight and 5am", **clue)

    return d.both(score)


def morning_person(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        first: dict[int, int] = {}
        openers: Counter[str] = Counter()
        for at, s, _ in me.plays:
            if at % DAY >= 4 * 60 and at // DAY not in first:  # Before 4am is still last night.
                first[at // DAY] = at % DAY
                openers[me.artist_of(s)] += 1
        if len(first) < 5:
            return None
        usual = round(median(first.values()))
        clue = d.artists(me, [k for k, _ in openers.most_common(9)], "Often first on")
        shown = f"{usual // 60:02d}:{usual % 60:02d}"
        return Score(usual, shown, "usual first play of the day", **clue)

    scores = d.both(score)
    # The clock doesn't suit "within 5%": call it when it's 10 minutes or more.
    return scores if scores and abs(scores[0].value - scores[1].value) >= 10 else None


def repeat_button(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        (day, song), plays = me.busiest_day
        detail = f"of {me.song_name(song)} on {day_shown(day)}"
        name = me.song_name(song)
        return Score(plays, f"{plays} plays", detail, hint=name, **about_song(me, song))

    return d.both(score)


def one_hit_wonder(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        old = me.last - 90
        once = [k for k, p in me.artist_plays.items() if p == 1 and me.last_played[k] <= old]
        clue = d.artists(me, d.some(once), "Played once, then dropped")
        detail = "played once, over 3 months ago, and never again"
        return Score(len(once), f"{len(once):,} artists", detail, **clue)

    return d.both(score)


def commitment_issues(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        few = [k for k, p in me.artist_plays.items() if p <= 2]
        clue = d.artists(me, d.some(few), "Barely played")
        return Score(len(few), f"{len(few):,} artists", "with only one or two plays", **clue)

    return d.both(score)


def main_character(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        if not me.biggest_month:
            return None
        share, (year, month), key = me.biggest_month
        detail = f"of {date(year, month, 1):%B %Y} was {me.names[key]}"
        return Score(share, percent(share), detail, **about_artist(me, key))

    return d.both(score)


def one_album_wonder(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        secs: Counter[int] = Counter()
        lead: dict[int, int] = {}
        for _, s, sec in me.plays:
            album = me.songs[s][2]
            if me.albums[album][0]:
                secs[album] += sec
                lead.setdefault(album, s)
        if not secs:
            return None
        album, n = secs.most_common(1)[0]
        name = me.albums[album][0]
        about = about_song(me, lead[album], "album", name)
        return Score(n, time_shown(n), f"of {name}", **about)

    return d.both(score)


def musical_hoarder(d: Draw) -> Scores:
    return d.both(
        lambda me, _: Score(
            len(me.song_plays),
            f"{len(me.song_plays):,} songs",
            "all different",
            **d.songs(me, d.some(me.song_plays), "A few of them"),
        )
    )


def commitment_award(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        once = [s for s, p in me.song_plays.items() if p == 1]
        clue = d.songs(me, d.some(once), "Played once")
        return Score(len(once), f"{len(once):,} songs", "played exactly once", **clue)

    return d.both(score)


def marathon(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        best, began_at, start, end = 0.0, 0.0, None, 0.0
        for at, _, sec in me.plays:  # `at` is when a play finished.
            began = at - sec / 60
            if start is None or began - end > 30:
                start = began
            end = at
            if end - start > best:
                best, began_at = end - start, start
        on = Counter(me.artist_of(s) for at, s, _ in me.plays if began_at < at <= began_at + best)
        clue = d.artists(me, [k for k, _ in on.most_common(9)], "What was on")
        detail = f"without a break, on {day_shown(int(began_at // DAY))}"
        return Score(best, time_shown(best * 60), detail, **clue)

    return d.both(score)


def biggest_devotee(d: Draw) -> Scores:
    shared = _shared(d)
    key = d.rng.choice(shared) if shared else None
    return (_time_on(d.a, key), _time_on(d.b, key)) if key else None


def artist_rivalry(d: Draw) -> Scores:
    def score(me: Side, key: str) -> Score:
        plays = me.artist_plays[key]
        return Score(plays, f"{plays:,} plays", f"of {me.names[key]}", **about_artist(me, key))

    shared = _shared(d)
    key = d.rng.choice(shared) if shared else None
    return (score(d.a, key), score(d.b, key)) if key else None


def artist_collector(d: Draw) -> Scores:
    return d.both(
        lambda me, _: Score(
            len(me.artist_plays),
            f"{len(me.artist_plays):,} artists",
            "and counting",
            **d.artists(me, d.some(me.artist_plays), "A few of them"),
        )
    )


def ultimate_fan(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        key = me.top[0]
        share = me.artist_secs[key] / me.total
        detail = f"of all listening is {me.names[key]}"
        return Score(share, percent(share), detail, **about_artist(me, key))

    return d.both(score)


# The History rounds: only for two people who have both uploaded their Spotify history. Without
# it "who played them first?" would mean "who joined this app first?".


def _found(d: Draw, key: str) -> tuple[Score, Score]:
    def score(me: Side) -> Score:
        day = me.first_ever[key]
        detail = f"first played {me.names[key]} on {day_shown(day)}"
        return Score(day, month_shown(day), detail, **about_artist(me, key))

    return score(d.a), score(d.b)


def day_one(d: Draw) -> Scores:
    shared = _shared(d)
    if not shared:
        return None
    return _found(d, max(shared, key=lambda k: d.a.artist_secs[k] + d.b.artist_secs[k]))


def first_blood(d: Draw) -> Scores:
    shared = _shared(d)
    return _found(d, d.rng.choice(shared)) if shared else None


def loyalist(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score:
        month: dict[int, int] = {}
        for day in range(me.first, me.last + 1):
            on = EPOCH + timedelta(days=day)
            month[day] = on.year * 12 + on.month
        run, key = max(
            (longest_run({month[day] for day in days}), k) for k, days in me.artist_days.items()
        )
        shown = f"{run} {'month' if run == 1 else 'months'}"
        return Score(run, shown, f"in a row of {me.names[key]}", **about_artist(me, key))

    return d.both(score)


def latecomer(d: Draw) -> Scores:
    shared = _shared(d)

    def score(me: Side, them: Side) -> Score | None:
        late = {k: me.first_ever[k] - them.first_ever[k] for k in shared}
        key = max(shared, key=lambda k: late[k], default=None)
        if key is None or late[key] <= 0:
            return None
        detail = f"behind {them.name} on {me.names[key]}"
        return Score(late[key], wait_shown(late[key]), detail, **about_artist(me, key))

    return d.both(score)


def _picked_up(d: Draw, detail: str, hint: str, counts: Callable[[int], bool]) -> Scores:
    """How many shared artists each started after the other, `counts` saying how many days
    after still counts. A negative number of days means they were first."""
    shared = _shared(d)

    def score(me: Side, them: Side) -> Score:
        mine = [k for k in shared if counts(me.first_ever[k] - them.first_ever[k])]
        names = {"me": me.name, "them": them.name}
        clue = d.artists(me, sorted(mine, key=_most(me)), hint.format(**names))
        return Score(len(mine), f"{len(mine):,} artists", detail.format(**names), **clue)

    return d.both(score) if shared else None


def copycat(d: Draw) -> Scores:
    detail = "started after {them} already played them"
    return _picked_up(d, detail, "{them} had them first", lambda late: late > 0)


def influencer(d: Draw) -> Scores:
    detail = "that {them} picked up within a year"
    return _picked_up(d, detail, "{me}, then {them}", lambda late: -365 <= late < 0)


def trendsetter(d: Draw) -> Scores:
    shared = _shared(d)

    def score(me: Side, them: Side) -> Score:
        first = [k for k in shared if me.first_ever[k] < them.first_ever[k]]
        share = len(first) / len(shared)
        clue = d.artists(me, sorted(first, key=_most(me)), f"{me.name} played them first")
        return Score(share, percent(share), "of the artists you share, played first", **clue)

    return d.both(score) if len(shared) >= 5 else None


def short_attention_span(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        days = [s for s in me.profile.get("skips", []) if me.first <= s[0] <= me.last]
        plays = sum(n for *_, n in days)
        if plays < 100:
            return None
        share = sum(skipped for _, skipped, _ in days) / plays
        clue = d.artists(me, me.top[:9], "Most played")
        return Score(share, percent(share), "of songs skipped within 30 seconds", **clue)

    return d.both(score)


def forgotten_favourite(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        gone = [k for k, day in me.last_played.items() if day <= me.last - 365]
        if not gone:
            return None
        key = max(gone, key=lambda k: me.artist_secs[k])
        secs = me.artist_secs[key]
        detail = f"of {me.names[key]}, then nothing since {month_shown(me.last_played[key])}"
        return Score(secs, time_shown(secs), detail, **about_artist(me, key))

    return d.both(score)


def comeback(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        best = max(
            (
                (after - before, key)
                for key, n in me.artist_plays.items()
                if n >= REAL_PLAYS
                for days in [sorted(me.artist_days[key])]
                for before, after in zip(days, days[1:], strict=False)
            ),
            default=None,
        )
        if not best:
            return None
        gap, key = best
        detail = f"without {me.names[key]}, then back for more"
        return Score(gap, wait_shown(gap), detail, **about_artist(me, key))

    return d.both(score)


# How old someone's music is, from the songs whose release year is known (their most played).


def _dated(me: Side) -> int:
    return sum(me.song_plays[s] for s in me.song_year)


def nostalgia_merchant(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        plays = _dated(me)
        if plays < MIN_DATED:
            return None
        average = sum(year * me.song_plays[s] for s, year in me.song_year.items()) / plays
        regulars = [s for s in me.song_year if me.song_plays[s] >= 3]
        oldest = sorted(regulars, key=lambda s: (me.song_year[s], -me.song_plays[s]))
        clue = d.songs(me, oldest[:9], "Oldest songs on repeat")
        return Score(average, f"{average:.0f}", "average year their music came out", **clue)

    return d.both(score)


def time_traveller(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        plays = _dated(me)
        if plays < MIN_DATED:
            return None
        old = [s for s, _ in me.song_plays.most_common() if me.song_year.get(s, 2000) < 2000]
        share = sum(me.song_plays[s] for s in old) / plays
        clue = d.songs(me, old[:9], "Their pick of the last century")
        return Score(share, percent(share), "of plays are from before 2000", **clue)

    return d.both(score)


# What kind of music it is, and how famous, from Wikipedia.


def rabbit_hole(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        shares = me.genre_shares
        if not shares:
            return None
        # Their top artist of each genre, so the pictures show the range.
        tops = [
            next(k for k in me.top if genre in me.genres.get(k, ()))
            for genre in sorted(shares, key=lambda g: -shares[g])
        ]
        count = len(shares)
        return Score(
            count,
            f"{count} {'genre' if count == 1 else 'genres'}",
            "each at least 5% of listening",
            **d.artists(me, dict.fromkeys([*tops, *me.top[:9]]), "Some of their favourites"),
        )

    return d.both(score)


def genre_rivalry(d: Draw) -> Scores:
    shared = sorted(set(d.a.genre_shares) & set(d.b.genre_shares))
    if not shared:
        return None
    genre = d.rng.choice(shared)

    def score(me: Side, _: Side) -> Score:
        share = me.genre_shares[genre]
        fits = [k for k in me.top if genre in me.genres.get(k, ())]
        clue = d.artists(me, fits[:9], f"Their {genre}")
        return Score(share, percent(share), f"of listening is {genre}", quote=genre, **clue)

    return d.both(score)


def views_shown(views: float) -> str:
    if views >= 1_000_000:
        return f"{views / 1_000_000:.1f}M"
    if views >= 1000:
        return f"{views / 1000:.{0 if views >= 10_000 else 1}f}K"
    return f"{views:.0f}"


def mainstreamer(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        if not me.fame:
            return None
        # Half their listening is to artists more famous than this one, and half to less.
        left = sum(me.artist_secs[k] for k in me.fame) / 2
        for key in sorted(me.fame, key=lambda k: (me.fame[k], k)):
            left -= me.artist_secs[key]
            if left <= 0:
                break
        views = me.fame[key]
        clue = d.artists(me, me.top[:9], "Most played")
        detail = "a month on a typical artist's Wikipedia"
        return Score(views, f"{views_shown(views)} views", detail, **clue)

    return d.both(score)


def underground_expert(d: Draw) -> Scores:
    def score(me: Side, _: Side) -> Score | None:
        regulars = [k for k in me.fame if me.artist_plays[k] >= REAL_PLAYS]
        if not regulars:
            return None
        count = sum(me.fame[k] < HIDDEN_GEM_VIEWS for k in regulars)
        obscure = sorted(regulars, key=lambda k: (me.fame[k], -me.artist_secs[k]))
        return Score(
            count,
            f"{count} {'artist' if count == 1 else 'artists'}",
            "with under 100 Wikipedia views a day",
            **d.artists(me, obscure[:9], "Their least famous regulars"),
        )

    return d.both(score)


def the_roast(d: Draw) -> Scores:
    """A line about one of them, to guess who. Never the ones their awards will use."""
    values = award_values(d.a), award_values(d.b)
    ending = {award["title"] for award in awards(d.a, d.b).values()}
    apart = [
        title
        for title in values[0]
        if title in values[1]
        and title not in ending
        and abs(values[0][title][0] - values[1][title][0])
        >= 0.1 * max(values[0][title][0], values[1][title][0])
    ]
    if not apart:
        return None
    title = d.rng.choice(apart)
    quote = d.rng.choice(AWARD_LINES[title]).format(name="This person")

    def score(me: Side, _: Side) -> Score:
        value, shown, detail = award_values(me)[title]
        clue = d.artists(me, me.top[:9], "Most played")
        return Score(value, shown, detail, quote=quote, **clue)

    return d.both(score)


@dataclass(frozen=True)
class Round:
    id: str
    title: str
    question: str
    deck: str
    # Rounds that measure nearly the same thing share a family; a battle uses each once.
    family: str
    play: Callable[[Draw], Scores]
    # The winner needs at least this much, or it's too small to be funny.
    floor: float
    lowest_wins: bool = False
    # Too obvious to be interesting: only drawn when the decks run short.
    spare: bool = False
    # Needs both people's uploaded Spotify history.
    history: bool = False


HOUR = 3600
ROUNDS = [
    Round("biggest_fan", "The Biggest Fan", "Bigger fan of the other's artist?",
          "A", "artist hours", biggest_fan, HOUR / 2),
    Round("stalker", "The Stalker", "More time on the other's favourites?",
          "A", "their taste", stalker, HOUR),
    Round("repeat_offender", "The Repeat Offender", "More plays of one song?",
          "A", "repeats", repeat_offender, 10),
    Round("obsession", "The Obsession", "More hours on one artist?",
          "A", "one artist", obsession, HOUR),
    Round("dedicated_fan", "The Dedicated Fan", "Longer streak with the other's artist?",
          "A", "loyalty", dedicated_fan, 2),
    Round("music_addict", "The Music Addict", "More hours of music?",
          "A", "totals", music_addict, HOUR, spare=True),
    Round("music_twin", "The Music Twin", "More into the artists you share?",
          "B", "overlap", music_twin, 0.02),
    Round("shared_obsession", "The Shared Obsession", "Who loves {artist} more?",
          "B", "shared artist", shared_obsession, HOUR / 2),
    Round("secret_admirer", "The Secret Admirer", "More secret plays of the other's favourite?",
          "B", "secret plays", secret_admirer, 2),
    Round("musical_betrayal", "The Musical Betrayal", "More into someone the other ignores?",
          "B", "betrayal", musical_betrayal, HOUR / 2),
    Round("taste_thief", "The Taste Thief", "Whose favourites does the other know?",
          "B", "overlap", taste_thief, 0.02),
    Round("opposites", "The Opposites", "More artists the other never played?",
          "B", "never played", opposites, 5),
    Round("three_am", "The 3AM Listener", "More after midnight?",
          "C", "time of day", three_am, 0.03),
    Round("morning_person", "The Morning Person", "Earlier first play of the day?",
          "C", "time of day", morning_person, 0, lowest_wins=True),
    Round("repeat_button", "The Repeat Button", "More repeats in one day?",
          "C", "repeats", repeat_button, 4),
    Round("one_hit_wonder", "The One-Hit Wonder", "More artists dropped after one play?",
          "C", "one and done", one_hit_wonder, 3),
    Round("commitment_issues", "Musical Commitment Issues", "More artists barely played?",
          "C", "one and done", commitment_issues, 5),
    Round("main_character", "The Main Character", "Bigger one-artist month?",
          "C", "takeover", main_character, 0.05),
    Round("one_album_wonder", "The One Album Wonder", "More hours on one album?",
          "C", "album", one_album_wonder, HOUR),
    Round("musical_hoarder", "The Musical Hoarder", "More different songs?",
          "C", "variety", musical_hoarder, 20),
    Round("commitment_award", "The Commitment Issues Award", "More one-play songs?",
          "C", "one and done", commitment_award, 10),
    Round("marathon", "The Marathon", "Longer without a break?",
          "C", "session", marathon, 60),
    Round("biggest_devotee", "Biggest Devotee", "More hours of {artist}?",
          "D", "artist hours", biggest_devotee, HOUR / 2),
    Round("artist_rivalry", "The Artist Rivalry", "More plays of {artist}?",
          "D", "artist plays", artist_rivalry, 10),
    Round("artist_collector", "The Artist Collector", "More different artists?",
          "D", "variety", artist_collector, 10),
    Round("ultimate_fan", "The Ultimate Fan", "Leans harder on one artist?",
          "D", "one artist", ultimate_fan, 0.03),
    Round("the_roast", "The Roast", "Who's this? “{quote}”",
          "C", "roast", the_roast, 0),
    Round("nostalgia_merchant", "The Nostalgia Merchant", "Older music?",
          "C", "age", nostalgia_merchant, 0, lowest_wins=True),
    Round("time_traveller", "The Time Traveller", "More from before 2000?",
          "C", "age", time_traveller, 0.03),
    Round("rabbit_hole", "The Rabbit Hole", "More kinds of music?",
          "C", "genres", rabbit_hole, 3),
    Round("genre_rivalry", "The Genre Rivalry", "More {quote}?",
          "D", "genres", genre_rivalry, 0.1),
    Round("mainstreamer", "The Mainstreamer", "More mainstream?",
          "C", "fame", mainstreamer, 1000),
    Round("underground_expert", "The Underground Expert", "More hidden gems?",
          "C", "fame", underground_expert, 3),
    Round("day_one", "The Day One", "Who found {artist} first?",
          "A", "who was first", day_one, 0, lowest_wins=True, history=True),
    Round("loyalist", "The Loyalist", "More months loyal to one artist?",
          "A", "loyalty", loyalist, 3, history=True),
    Round("latecomer", "The Latecomer", "Later to the other's artist?",
          "A", "who was first", latecomer, 30, history=True),
    Round("copycat", "The Copycat", "Copied more artists?",
          "B", "influence", copycat, 3, history=True),
    Round("influencer", "The Influencer", "Passed on more artists?",
          "B", "influence", influencer, 3, history=True),
    Round("trendsetter", "The Trendsetter", "First to more shared artists?",
          "B", "influence", trendsetter, 0.1, history=True),
    Round("short_attention_span", "The Short Attention Span", "Skips more songs?",
          "C", "skips", short_attention_span, 0.05, history=True),
    Round("first_blood", "First Blood", "Who played {artist} first?",
          "D", "who was first", first_blood, 0, lowest_wins=True, history=True),
    Round("forgotten_favourite", "The Forgotten Favourite", "Bigger favourite, now abandoned?",
          "D", "gone quiet", forgotten_favourite, 2 * HOUR, history=True),
    Round("comeback", "The Comeback", "Longer break, then back again?",
          "D", "gone quiet", comeback, 90, history=True),
]  # fmt: skip


def decide(round_: Round, a: Score, b: Score, close: float = CLOSE) -> str | None:
    """ "a" or "b", or None if it's too close to call or too small to matter."""
    high = max(a.value, b.value)
    if high < round_.floor or a.value == b.value or a.shown == b.shown:
        return None
    if round_.lowest_wins:
        return "a" if a.value < b.value else "b"
    if abs(a.value - b.value) < close * high:
        return None
    return "a" if a.value > b.value else "b"


def roast(round_id: str, winner: Side, loser: Side, won: Score, lost: Score, rng: Any) -> str:
    return rng.choice(ROASTS[round_id]).format(
        w=winner.name, l=loser.name, ws=won.shown, ls=lost.shown, wa=won.name, la=lost.name
    )


def draw_rounds(
    a: Side, b: Side, length: int, rng: random.Random, last: dict[str, Any] | None = None
) -> list[dict[str, Any]]:
    """Up to `length` rounds: so many from each deck, one per family, no artist twice, and
    neither person winning over 70% of them, or always guessing the bigger listener would beat
    the game. Rounds and artists from `last` (these two's previous battle) come back only if it
    runs out. Still short? Then close calls, then one-sided, then a second from a family."""
    last_rounds = {r["id"] for r in (last or {}).get("rounds", [])}
    last_artists = {r[side]["artist"] for r in (last or {}).get("rounds", []) for side in "ab"} - {
        None
    }
    used: set[str] = set()
    families: set[str] = set()
    shown: set[str] = set()
    most_wins = max(length * 7 // 10, 3)
    playable = [r for r in ROUNDS if not r.history or (a.history and b.history)]
    drawn: list[dict[str, Any]] = []

    def attempt(round_: Round, close: float, balanced: bool) -> bool:
        for avoid in (used | last_artists, used) if last_artists - used else (used,):
            scores = round_.play(Draw(a, b, rng, avoid, shown))
            if not scores or {s.artist for s in scores} & avoid:
                continue
            winner = decide(round_, *scores, close)
            if not winner:
                continue
            if balanced and sum(r["winner"] == winner for r in drawn) >= most_wins:
                continue
            sides = (a, b) if winner == "a" else (b, a)
            results = scores if winner == "a" else scores[::-1]
            families.add(round_.family)
            used.update(s.artist for s in scores if s.artist)
            shown.update(e["name"] for s in scores for e in s.examples)
            drawn.append(
                {
                    "id": round_.id,
                    "title": round_.title,
                    "question": _question(round_, scores[0]),
                    "a": vars(scores[0]),
                    "b": vars(scores[1]),
                    "winner": winner,
                    "roast": roast(round_.id, *sides, *results, rng),
                }
            )
            return True
        return False

    def take(
        rounds: list[Round],
        wanted: int,
        close: float = CLOSE,
        balanced: bool = True,
        one_per_family: bool = True,
    ) -> None:
        order = sorted(rounds, key=lambda r: (r.spare, r.id in last_rounds, rng.random()))
        for round_ in order:
            if wanted <= 0:
                return
            drawn_ids = {r["id"] for r in drawn}
            if round_.id in drawn_ids or (one_per_family and round_.family in families):
                continue
            if attempt(round_, close, balanced):
                wanted -= 1

    # Deck D is the smallest and shares families with the others, so it draws first.
    for deck in "DABC":
        take([r for r in playable if r.deck == deck and not r.spare], LENGTHS[length][deck])
    take(playable, length - len(drawn))
    take(playable, length - len(drawn), close=0)
    take(playable, length - len(drawn), close=0, balanced=False)
    take(playable, length - len(drawn), close=0, balanced=False, one_per_family=False)
    rng.shuffle(drawn)
    add_twists(drawn, rng)
    return drawn


def _question(round_: Round, score: Score, artist: str | None = None) -> str:
    return round_.question.format(artist=artist or score.name, quote=score.quote)


def add_twists(rounds: list[dict[str, Any]], rng: random.Random) -> None:
    """Special rounds: the same data, asked another way. One round is worth double. One about an
    artist you share hides who it is ("mystery"), and one shows both numbers and asks which is
    yours ("blind", `flip` saying whether side b's comes first). Short battles get one of those."""
    if not rounds:
        return
    for r in rounds:
        r.update(points=1, special=None, flip=False)
    rng.choice(rounds)["points"] = 2
    by_id = {r.id: r for r in ROUNDS}
    fits: dict[str, Callable[[dict[str, Any]], bool]] = {
        "mystery": lambda r: "{artist}" in by_id[r["id"]].question,
        # The Roast's line is the question, so it can't be asked with the names taken off.
        "blind": lambda r: r["id"] != "the_roast",
    }
    order = ["mystery", "blind"]
    if len(rounds) <= 5:
        order = [rng.choice(order)]
    for kind in order:
        plain = [r for r in rounds if not r["special"] and fits[kind](r)]
        if not plain:
            continue
        r = rng.choice(plain)
        r["special"] = kind
        if kind == "mystery":
            r["question"] = _question(by_id[r["id"]], Score(**r["a"]), "this artist")
        else:
            r["flip"] = rng.random() < 0.5


# The ending.


def award_values(side: Side) -> dict[str, tuple[float, str, str]]:
    """Each award's number for this player, how it's shown, and what it is. The Gatekeeper is
    left out for someone whose artists aren't known."""
    plays, songs = len(side.plays), len(side.song_plays)
    top5 = sum(n for _, n in side.song_plays.most_common(5)) / plays
    daily = side.total / (side.last - side.first + 1)
    runs = side.album_runs
    gatekeeper = {}
    if side.fame:
        gems = sum(side.artist_plays[k] for k, v in side.fame.items() if v < HIDDEN_GEM_VIEWS)
        share = gems / plays
        # The 0.1 keeps 1% against 0% from looking like the biggest gap there is.
        gatekeeper = {
            "The Gatekeeper": (0.1 + share, percent(share), "of plays are artists few look up")
        }
    return {
        **gatekeeper,
        "The NPC": (plays / songs, f"{plays / songs:.1f} plays", "of each song, on average"),
        "The One Song Merchant": (top5, percent(top5), "of plays are the same 5 songs"),
        "The Album Purist": (runs, percent(runs), "of plays follow another from the same album"),
        "The Unemployed DJ": (daily, time_shown(daily), "a day"),
        "The Walking Spotify Playlist": (
            songs / plays,
            f"{100 * songs / plays:.0f}",
            "different songs in every 100 plays",
        ),
    }


def awards(a: Side, b: Side) -> dict[str, dict[str, str]]:
    """One each, never the same: whichever sets a player furthest apart from the other."""
    values = {"a": award_values(a), "b": award_values(b)}

    def best(me: str, them: str, taken: str | None) -> str:
        return max(
            (n for n in values[me] if n in values[them] and n != taken),
            key=lambda n: values[me][n][0] / max(values[them][n][0], 0.001),
        )

    first = best("a", "b", None)
    second = best("b", "a", first)
    return {
        "a": {"title": first, "because": " ".join(values["a"][first][1:])},
        "b": {"title": second, "because": " ".join(values["b"][second][1:])},
    }


def verdict(names: dict[str, str], won: dict[str, dict[str, str]], winner: str | None, rng: Any):
    """The closing roast, made from each player's award."""
    lines = [] if winner else [rng.choice(DRAW_LINES)]
    order = ("a", "b") if winner != "b" else ("b", "a")
    lines += [rng.choice(AWARD_LINES[won[p]["title"]]).format(name=names[p]) for p in order]
    return " ".join(lines)


def days_of(profile: dict[str, Any]) -> tuple[int, int] | None:
    return (profile["at"][0] // DAY, profile["at"][-1] // DAY) if profile["at"] else None


def battle(
    a: tuple[str, dict[str, Any]],
    b: tuple[str, dict[str, Any]],
    length: int,
    rng: random.Random,
    last: dict[str, Any] | None = None,
    years: dict[str, int] | None = None,
    facts: Facts | None = None,
) -> dict[str, Any]:
    """The whole battle between two (name, profile) pairs. Only days inside both people's
    history count, so ten uploaded years don't beat two months by default."""
    spans = days_of(a[1]), days_of(b[1])
    if not spans[0] or not spans[1]:
        raise NotEnough
    first, last_day = max(s[0] for s in spans), min(s[1] for s in spans)
    left = Side(*a, first, last_day, years, facts)
    right = Side(*b, first, last_day, years, facts)
    if min(len(left.plays), len(right.plays)) < 20:
        raise NotEnough
    rounds = draw_rounds(left, right, length, rng, last)
    if len(rounds) < MIN_ROUNDS:
        raise NotEnough
    score = {side: sum(r["winner"] == side for r in rounds) for side in "ab"}
    winner = None if score["a"] == score["b"] else max(score, key=score.__getitem__)
    won = awards(left, right)
    tastes = [
        [{"name": s.names[k], "hours": secs / 3600} for k, secs in s.artist_secs.items()]
        for s in (left, right)
    ]
    return {
        "from": (EPOCH + timedelta(days=first)).isoformat(),
        "to": (EPOCH + timedelta(days=last_day)).isoformat(),
        "rounds": rounds,
        "score": score,
        "winner": winner,
        "taste_match": taste_match(*tastes),
        "awards": won,
        "verdict": verdict({"a": a[0], "b": b[0]}, won, winner, rng),
    }
