"""What Average Joe plays (stats_api.average_joe). Here so the stats job can look up when these
songs came out, along with everyone else's."""

# ruff: noqa: E501 (the song tables read best one artist to a line)
from __future__ import annotations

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

FAMOUS_IDS = [
    *(track_id for songs in FAMOUS.values() for *_, track_id in songs),
    *(track_id for *_, track_id in ONE_OFFS),
]
