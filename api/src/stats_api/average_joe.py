"""Average Joe, the bot anyone can battle.

His listening is invented, and the app must always say so: there aren't enough users to work out
a real average. He plays famous artists, some of what you play (so rounds about shared artists
work) and the odd one-hit wonder: about 20 songs a day, over the same days as you, up to a year.
Everything is drawn from the player's id and the date, so he stays the same person from one
battle to the next.
"""

# ruff: noqa: E501 (the song tables read best one artist to a line)
from __future__ import annotations

import random
from collections import Counter
from typing import Any

from stats_api.battles import DAY, days_of
from stats_api.friends import name_key

NAME = "Average Joe"

# artist -> (song, album, its id on Spotify, so he has pictures like anyone else)
FAMOUS: dict[str, list[tuple[str, str, str]]] = {
    "Ed Sheeran": [("Shape of You", "÷", "7qiZfU4dY1lWllzX7mPBI3"), ("Perfect", "÷", "0tgVpDi06FyKpA1z0VMD4v"), ("Bad Habits", "=", "6PQ88X9TkUIAUIZJHW2upE")],
    "Coldplay": [("Yellow", "Parachutes", "3AJwUDP919kvQ9QcozQPxg"), ("Fix You", "X&Y", "7LVHVU3tWfcxj5aiPFEW4Q"), ("Clocks", "A Rush of Blood to the Head", "0BCPKOYdS2jbQ8iyB56Zns")],
    "Taylor Swift": [("Anti-Hero", "Midnights", "0V3wPSX9ygBnCm8psDIegu"), ("Cruel Summer", "Lover", "1BxfuPKGuaTgP7aM0Bbdwr"), ("Lover", "Lover", "1dGr1c8CrMLDpV6mPbImSI")],
    "The Weeknd": [("Blinding Lights", "After Hours", "0VjIjW4GlUZAMYd2vXMi3b"), ("Save Your Tears", "After Hours", "5QO79kh1waicV47BqGRL3g"), ("Starboy", "Starboy", "7MXVkk9YMctZqd1Srtv4MB")],
    "Drake": [("One Dance", "Views", "1zi7xx7UVEFkmKfv06H8x0"), ("Hotline Bling", "Views", "0wwPcA6wtMf6HUMpIRdeP7"), ("God's Plan", "Scorpion", "6DCZcSspjsKoFjzjrWoCdn")],
    "Adele": [("Hello", "25", "62PaSfnXSMyLshYJrlTuL3"), ("Rolling in the Deep", "21", "1c8gk2PeTE04A1pIDH9YMk"), ("Someone Like You", "21", "1zwMYTA5nlNjZxYrvBB2pV")],
    "Dua Lipa": [("Levitating", "Future Nostalgia", "39LLxExYz6ewLAcYrzQQyP"), ("Don't Start Now", "Future Nostalgia", "3PfIrDoz19wz7qK7tYeu62")],
    "Harry Styles": [("As It Was", "Harry's House", "4Dvkj6JhhA12EX05fT7y2e"), ("Watermelon Sugar", "Fine Line", "6UelLqGlWMcVH1E5c4H7lY")],
    "Rihanna": [("Umbrella", "Good Girl Gone Bad", "49FYlytm3dAAraYgpoJZux")],
    "Bruno Mars": [("Grenade", "Doo-Wops & Hooligans", "2tJulUYLDKOg9XrtVkMgcJ"), ("24K Magic", "24K Magic", "6b8Be6ljOzmkOmFslEb23P")],
    "Oasis": [("Wonderwall", "(What's The Story) Morning Glory?", "1qPbGZqppFwLwcBC1JQ6Vr")],
    "Fleetwood Mac": [("Dreams", "Rumours", "0ofHAoxe9vBkTCp2UQIavz"), ("The Chain", "Rumours", "5e9TFTbltYBg2xThimr0rU"), ("Go Your Own Way", "Rumours", "4xh7W7tlNMIczFhupCPniY")],
    "Arctic Monkeys": [("Do I Wanna Know?", "AM", "5FVd6KXrgO9B3JPmC8OPst"), ("R U Mine?", "AM", "2AT8iROs4FQueDv2c8q2KE")],
    "SZA": [("Kill Bill", "SOS", "1Qrg8KqiBpW07V7PNxwwwL"), ("Snooze", "SOS", "4iZ4pt7kvcaH6Yo8UoZ4s2")],
    "Beyoncé": [("Halo", "I AM...SASHA FIERCE", "4JehYebiI9JE8sR8MisGVb"), ("Crazy In Love", "Dangerously In Love", "5IVuqXILoxVWvWEPm82Jxr")],
}  # fmt: skip
ONE_OFFS = [
    ("Lou Bega", "Mambo No. 5", "6x4tKaOzfNJpEJHySoiJcs"),
    ("Eiffel 65", "Blue (Da Ba Dee)", "2yAVzRiEQooPEJ9SYx11L3"),
    ("Rick Astley", "Never Gonna Give You Up", "4PTG3Z6ehGkBFwjybzWkR8"),
    ("Carly Rae Jepsen", "Call Me Maybe", "20I6sIOMTCkB6w7ryavxtO"),
    ("Gotye", "Somebody That I Used To Know", "1qDrWA6lyx8cLECdZE7TV7"),
    ("a-ha", "Take on Me", "2WfaOiMkCvy7F5fcp2zZ8L"),
    ("PSY", "Gangnam Style", "03UrZgTINDqvnUMbbIMhql"),
    ("Vanilla Ice", "Ice Ice Baby", "3XVozq1aeqsJwpXrEZrDJ9"),
    ("Aqua", "Barbie Girl", "5ZrDlcxIDZyjOzHdYW1ydr"),
    ("Baha Men", "Who Let The Dogs Out", "1H5tvpoApNDxvxDexoaAUo"),
    ("Wheatus", "Teenage Dirtbag", "25FTMokYEbEWHEdss5JLZS"),
    ("Sisqo", "Thong Song", "5Mmk2ii6laakqfeCT7OnVD"),
]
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
