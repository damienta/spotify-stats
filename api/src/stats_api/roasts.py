"""What battles say after each round, and at the end. All written by us, so they can't get a fact
wrong: only the names and numbers in braces come from the players' listening.

    {w} {l}    winner's and loser's names
    {ws} {ls}  what they scored, as shown ("41h", "12 plays")
    {wa} {la}  the artist, song or album each score is about (only rounds that have one)

About the listening, never the person. The numbers are already on screen in big type, so keep it to
one short line of about eight words. Keep at least two lines per round.
"""

ROASTS: dict[str, list[str]] = {
    "biggest_fan": [
        "{l}, {w} has it from here.",
        "{l}, at least pretend to like {la}.",
    ],
    "stalker": [
        "Somebody check {l}'s windows.",
        "{l} has a fan. {w} has a problem.",
    ],
    "repeat_offender": [
        "The song would like a day off.",
        "{w} knows other songs exist. Allegedly.",
    ],
    "obsession": [
        "That's not a favourite, that's a flatmate.",
        "{wa} owes {w} rent.",
    ],
    "dedicated_fan": [
        "{w} has better attendance than {l}.",
        "{w} kept turning up for {wa}.",
    ],
    "music_addict": [
        "{w} hasn't heard silence in months.",
        "{w}'s headphones want a pay rise.",
    ],
    "music_twin": [
        "{w} is {l}'s backup copy.",
        "Get your own personality, {w}.",
    ],
    "shared_obsession": [
        "{w} loves them like it's a job.",
        "{l} likes {wa}. {w} has evidence.",
    ],
    "secret_admirer": [
        "And you weren't going to mention it, {w}?",
        "{w} hoped nobody would notice. We noticed.",
    ],
    "musical_betrayal": [
        '{l} said "I\'ll check them out". Lies.',
        "{l} gave {wa} the cold shoulder.",
    ],
    "taste_thief": [
        "One of you is copying homework.",
        "{w}'s taste is pre-owned.",
    ],
    "opposites": [
        "{l} calls that a lucky escape.",
        "Never give {w} the aux, says {l}.",
    ],
    "three_am": [
        "Go to bed, {w}.",
        "Nothing good gets queued at 3am.",
    ],
    "morning_person": [
        "Nobody asked for this, {w}.",
        "{l} was still arguing with the alarm.",
    ],
    "repeat_button": [
        "We're not angry, {w}. Just worried.",
        "At some point it became a noise.",
    ],
    "one_hit_wonder": [
        "They never heard from {w} again.",
        "{w} treats artists like free samples.",
    ],
    "commitment_issues": [
        "{w} isn't looking for anything serious.",
        "{w} is just here to browse.",
    ],
    "main_character": [
        "{w} was going through something.",
        "That month belonged to {wa}.",
    ],
    "one_album_wonder": [
        "There are other albums, {w}.",
        "{w} moved in and changed the locks.",
    ],
    "musical_hoarder": [
        "{w} couldn't name half of them.",
        "{w} never throws a song away.",
    ],
    "commitment_award": [
        "{w}, those songs had families.",
        "{w} left them all on read.",
    ],
    "marathon": [
        "{w}, please drink some water.",
        "{l} needed a sit-down just watching.",
    ],
    "biggest_devotee": [
        "{l}, you're a casual.",
        "{l} has heard of them.",
    ],
    "artist_rivalry": [
        "{wa} knows which one is real.",
        "{l} likes the idea of {wa}.",
    ],
    "artist_collector": [
        "{w} collects artists like carrier bags.",
        "{l} has a type. {w} has everyone.",
    ],
    "ultimate_fan": [
        "Shuffle is wasted on {w}.",
        "{w} just needs one {wa} CD.",
    ],
    "the_roast": [
        "It was {w}. The numbers don't lie.",
        "That was {w}. {l} is safe, for now.",
    ],
    "nostalgia_merchant": [
        "{w}'s average song has a mortgage.",
        "{w} never left {ws}.",
    ],
    "time_traveller": [
        "Music was better then, says {w}.",
        "{w} hasn't heard about the internet.",
    ],
    "day_one": [
        "{w} will bring this up at parties.",
        "{l} called it a discovery. Cute.",
    ],
    "loyalist": [
        "Some marriages don't last that long.",
        "{w} has never cancelled {wa}.",
    ],
    "latecomer": [
        "{l} did mention it, {w}.",
        "Breaking news from {w}: {wa} is good.",
    ],
    "copycat": [
        "Do your own homework, {w}.",
        "{w} has great taste. It's {l}'s.",
    ],
    "influencer": [
        "{w} would like a commission.",
        "{l} calls it a coincidence.",
    ],
    "trendsetter": [
        "{w} will never let this go.",
        "{l} isn't late. {w} is insufferable.",
    ],
    "rabbit_hole": [
        "{w}? Pick a lane.",
        "{l} found a favourite and stopped looking.",
    ],
    "genre_rivalry": [
        "{l} is only here for the chorus.",
        "{w} lives there. {l} is a tourist.",
    ],
    "mainstreamer": [
        "{w}'s taste came pre-installed.",
        "{w} is what the charts are for.",
    ],
    "underground_expert": [
        "{w} knows the whole fanbase by name.",
        "{w}'s favourites would love a second listener.",
    ],
    "short_attention_span": [
        "The intro never stood a chance.",
        "{w} has skipped this roast too.",
    ],
    "first_blood": [
        "{l} was fashionably late.",
        "{l} always liked {wa}, apparently.",
    ],
    "forgotten_favourite": [
        "{wa} still asks about {w}.",
        "{w} just stopped replying.",
    ],
    "comeback": [
        "We've all got an ex like that.",
        "{w} came back like nothing happened.",
    ],
}

# The closing verdict: one line per player, from the award they won.
AWARD_LINES: dict[str, list[str]] = {
    "The NPC": [
        "{name} says the same three things if you press A.",
        "{name}'s queue runs on autopilot.",
    ],
    "The One Song Merchant": [
        "{name} has five songs. No further questions.",
        "{name} needs a sixth song. Any song.",
    ],
    "The Album Purist": [
        "{name} plays albums in order and will tell you.",
        "{name} thinks shuffle is a crime.",
    ],
    "The Unemployed DJ": [
        "{name} works a DJ's hours without the bookings.",
        "{name} has soundtracked every waking moment.",
    ],
    "The Gatekeeper": [
        "{name} liked them before they had a name.",
        "{name} says you wouldn't have heard of them.",
    ],
    "The Walking Spotify Playlist": [
        "{name} has played everything and finished nothing.",
        "{name} should never be given the aux.",
    ],
}

DRAW_LINES = [
    "A draw. You're both as bad as each other.",
    "Nobody won, which feels right.",
]
