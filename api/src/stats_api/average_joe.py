"""Average Joe, the bot anyone can battle.

His listening is invented, and the app must always say so: there aren't enough users to work out
a real average. He plays famous artists, some of what you play (so rounds about shared artists
work) and the odd one-hit wonder: about 20 songs a day, over the same days as you, up to a year.
Everything is drawn from the player's id and the date, so he stays the same person from one
battle to the next.
"""

from __future__ import annotations

import random
from collections import Counter
from typing import Any

from stats_api.battles import DAY, days_of
from stats_api.friends import name_key
from stats_ingest.famous import FAMOUS, ONE_OFFS

NAME = "Average Joe"

PLAYS_A_DAY = 20
BORROWED = 10
# Longer than this and his few favourites would pile up thousands of plays each.
MAX_DAYS = 365


def average_joe(user_id: str, you: dict[str, Any]) -> dict[str, Any]:
    """A profile like the job's (stats_jobs.battle_profile), for the days `you` have."""
    artists: list[str] = []
    albums: list[list[Any]] = []
    songs: list[list[Any]] = []

    def add(artist: str, tracks: list[tuple[str, str, str | None]]) -> list[int]:
        a = len(artists)
        artists.append(artist)
        mine: dict[str, int] = {}
        added = []
        for title, album, track_id in tracks:
            if album not in mine:
                mine[album] = len(albums)
                albums.append([album, a])
            added.append(len(songs))
            songs.append([title, a, mine[album], track_id])
        return added

    regulars = [add(name, tracks) for name, tracks in FAMOUS.items()]
    # Artists you've known longest, so he doesn't change whenever your favourites do.
    plays = Counter(you["songs"][s][1] for s in you["song"])
    order = dict.fromkeys(you["songs"][s][1] for s in you["song"])
    famous = {name_key(n) for n in FAMOUS}
    borrowed = [a for a in order if plays[a] >= 10 and name_key(you["artists"][a]) not in famous][
        :BORROWED
    ]
    for a in borrowed:
        theirs = [s for s in you["songs"] if s[1] == a][:8]
        tracks = [
            (title, you["albums"][album][0], track_id) for title, _, album, track_id in theirs
        ]
        regulars.append(add(you["artists"][a], tracks))
    # The rest of his listening wanders through about half of the other artists you play.
    others = [
        a
        for a in order
        if a not in borrowed
        and name_key(you["artists"][a]) not in famous
        and random.Random(f"joe:{user_id}:{you['artists'][a]}").random() < 0.5
    ]
    by_artist: dict[int, list[Any]] = {}
    for s in you["songs"]:
        by_artist.setdefault(s[1], []).append(s)
    wandering = [
        s
        for a in others
        for s in add(
            you["artists"][a],
            [(title, you["albums"][album][0], tid) for title, _, album, tid in by_artist[a]],
        )
    ]
    one_offs = [add(artist, [(song, "", track_id)])[0] for artist, song, track_id in ONE_OFFS]

    taste = random.Random(f"joe:{user_id}")
    taste.shuffle(regulars)
    weights = [1 / (rank + 6) for rank in range(len(regulars))]

    first, last = days_of(you) or (0, -1)
    first = max(first, last - MAX_DAYS + 1)
    at, song, sec = [], [], []
    for day in range(first, last + 1):
        rng = random.Random(f"joe:{user_id}:{day}")
        weekend = (day + 3) % 7 >= 5  # 1970-01-01 was a Thursday.
        minute = (9 * 60 if weekend else 7 * 60 + 40) + rng.randrange(40)
        count = max(0, round(rng.gauss(PLAYS_A_DAY, 7)))
        for n in range(count):
            if n == count // 3:  # The morning's over; the rest is after work.
                minute = max(minute, 17 * 60 + 30 + rng.randrange(150))
            if rng.random() < 0.01:
                s = rng.choice(one_offs)
            elif song and rng.random() < 0.08:
                s = song[-1]
            elif wandering and rng.random() < 0.45:
                s = rng.choice(wandering)
            else:
                s = rng.choice(rng.choices(regulars, weights)[0])
            length = 170 + (s * 37) % 80
            minute += length // 60 + 1
            at.append(day * DAY + minute)
            song.append(s)
            sec.append(length)
    return {
        "artists": artists,
        "albums": albums,
        "songs": songs,
        "at": at,
        "song": song,
        "sec": sec,
    }
