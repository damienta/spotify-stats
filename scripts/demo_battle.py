"""Write the demo's battle: the real game played on made-up listening, against Average Joe.

    uv run python scripts/demo_battle.py

Run it after changing the rounds or the roasts. The demo (lib/demo.ts, web and phone) deals some
of its rounds each time and picks which one is worth double.
"""

import json
import random
from pathlib import Path

from stats_api.average_joe import average_joe
from stats_api.battles import DAY, battle

ROOT = Path(__file__).parent.parent
FILES = [ROOT / app / "src" / "lib" / "demoBattle.json" for app in ("web", "mobile")]
ARTISTS = """Nova Lane, The Static, Kairo, Mellow Fox, Juno Park, Arlo Grey, Pale Sun, Velvet Hours,
Oslo Rain, Mira Vale, Tin Birds, Lilac Birds, Quiet Birds, Midnight Birds, Paper Avenue, Lumen Tide,
Coral Static, Hollow Pines, Glass Harbour, Kid Harbour, Slow Parade, Neon Orchard, Winter Kites,
Copper Moon, Static Bloom, North Pier, Golden Hour Club, Silver Tram, Odd Weather, Late Arrivals"""
WORDS = """Drive, Tide, Planes, Golden, Echoes, Burn, Satellites, Glass, Afterglow, Lights, Harbour,
Letters, Static, Summer, Home, Runaway, Neon, Rivers, Ghost, Halo""".replace("\n", " ").split(", ")
START, DAYS = 20_000, 200


def listener(rng: random.Random) -> dict:
    artists = [a.strip() for a in ARTISTS.replace("\n", " ").split(",")]
    songs = [
        [f"{rng.choice(WORDS)} {rng.choice(WORDS).lower()}", a, a, None]
        for a in range(len(artists))
        for _ in range(6)
    ]
    at, song, sec = [], [], []
    for day in range(START, START + DAYS):
        minute = rng.randrange(420, 1100)
        for _ in range(rng.randrange(6, 26)):
            artist = min(int(rng.expovariate(0.12)), len(artists) - 1)
            at.append(day * DAY + minute)
            song.append(artist * 6 + min(int(rng.expovariate(0.6)), 5))
            sec.append(rng.randrange(170, 250))
            minute += rng.randrange(3, 9)
    return {
        "artists": artists,
        "albums": [[f"{a} LP", n] for n, a in enumerate(artists)],
        "songs": songs,
        "at": at,
        "song": song,
        "sec": sec,
    }


def deal(seed: int) -> dict:
    rng = random.Random(seed)
    you = listener(rng)
    return battle(("Demo listener", you), ("Average Joe", average_joe("demo", you)), 15, rng)


def good(found: dict) -> bool:
    """Shows off every twist, and nobody runs away with it."""
    specials = {r["special"] for r in found["rounds"]}
    roast = any(r["id"] == "the_roast" for r in found["rounds"])
    close = abs(found["score"]["a"] - found["score"]["b"]) <= 3
    return len(found["rounds"]) == 15 and {"mystery", "blind"} <= specials and roast and close


found = next(b for b in map(deal, range(500)) if good(b))
SHOWN = ("shown", "detail", "hint", "examples")
for r in found["rounds"]:
    del r["points"]
    for side in "ab":
        r[side] = {k: r[side][k] for k in SHOWN}
        for example in r[side]["examples"]:
            example["track_id"] = None  # The demo never asks Spotify for anything.
for key in ("score", "winner"):
    del found[key]
for path in FILES:
    path.write_text(
        json.dumps(found, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n"
    )
print([r["id"] for r in found["rounds"]])
