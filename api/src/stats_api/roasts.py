"""What battles say after each round, and at the end. All written by us, so they can't get a fact
wrong: only the names and numbers in braces come from the players' listening.

    {w} {l}    winner's and loser's names
    {ws} {ls}  what they scored, as shown ("41h", "12 plays")
    {wa} {la}  the artist, song or album each score is about (only rounds that have one)

About the listening, never the person. Keep at least two lines per round.
"""

ROASTS: dict[str, list[str]] = {
    "biggest_fan": [
        "{l}, {wa} is meant to be your artist. {w} has it from here.",
        "{w} did {ws} of homework on {l}'s taste. {l} skimmed the summary.",
        "{ls} of {la}? {l}, at least pretend to be interested.",
    ],
    "stalker": [
        "{w} has spent {ws} inside {l}'s music taste. Somebody check the windows.",
        "{l} has a fan. {w} has a problem.",
    ],
    "repeat_offender": [
        "{ws} of {wa}. The song would like a day off.",
        "{w} knows other songs exist. {w} has chosen {wa}.",
    ],
    "obsession": [
        "{ws} of {wa}. That's not a favourite artist, that's a flatmate.",
        "{wa} owes {w} a thank-you card, and possibly rent.",
    ],
    "dedicated_fan": [
        "{ws} of {l}'s own artist. {w} has better attendance than {l}.",
        "{w} showed up every day for {wa}. {l} managed {ls} for {la}.",
    ],
    "music_addict": [
        "{ws}. {w} hasn't heard a silence in months.",
        "{w} wins on hours. The headphones have asked for a pay rise.",
    ],
    "music_twin": [
        "{ws} of {w}'s listening could have come from {l}'s phone. Get your own personality.",
        "{w} isn't {l}'s friend. {w} is {l}'s backup copy.",
    ],
    "shared_obsession": [
        "You both love {wa}. {w} just loves them like it's a job.",
        "{l} likes {wa}. {w} has {ws} of evidence.",
    ],
    "secret_admirer": [
        "{ws} of {wa}, {w}? And you weren't going to mention it?",
        "{w} has been quietly playing {wa} and hoping nobody noticed. We noticed.",
    ],
    "musical_betrayal": [
        "{w} gave {wa} {ws}. {l} gave them the cold shoulder.",
        "{w} has clearly recommended {wa} more than once. {l} has clearly said \"yeah, I'll check "
        'them out".',
    ],
    "taste_thief": [
        "{ws} of {w}'s favourites are on {l}'s phone too. One of you is copying homework.",
        "{w}'s taste is {ws} pre-owned.",
    ],
    "opposites": [
        "{w} has {ws} that {l} has never even heard. {l} calls that a lucky escape.",
        "Never put {w} in charge of the music if {l} is in the car.",
    ],
    "three_am": [
        "{ws} of {w}'s plays are after midnight. Nothing good was ever queued at 3am.",
        "{l} sleeps. {w} makes playlists about not sleeping.",
    ],
    "morning_person": [
        "{w} is up and playing music by {ws}. Nobody asked for this.",
        "First song at {ws}. {l} was still negotiating with the alarm.",
    ],
    "repeat_button": [
        "{ws} of {wa} in one day. We're not angry, {w}, just worried.",
        "{w} played {wa} until it stopped being a song and became a noise.",
    ],
    "one_hit_wonder": [
        "{ws} got one play from {w} and never heard back.",
        "{w} treats artists like free samples.",
    ],
    "commitment_issues": [
        "{ws} given one chance, maybe two. {w} is not looking for anything serious.",
        "{w} is just here to browse.",
    ],
    "main_character": [
        "{ws} of an entire month was {wa}. {w} was going through something.",
        "For one month {w} wasn't listening to music. {w} was listening to {wa}.",
    ],
    "one_album_wonder": [
        "{ws} on {wa}. There are other albums, {w}. Whole shops used to sell them.",
        "{w} moved into {wa} and changed the locks.",
    ],
    "musical_hoarder": [
        "{ws}, and {w} couldn't name half of them.",
        "{w} never throws a song away. {l} actually finishes a playlist.",
    ],
    "commitment_award": [
        "{ws} played once and abandoned. {w}, they had families.",
        "{w} has left {ws} on read.",
    ],
    "marathon": [
        "{ws} without a break. {w}, please drink some water.",
        "{w} did {ws} straight. {l} needed a sit-down after {ls}.",
    ],
    "biggest_devotee": [
        "{ws} to {ls}. {l}, you're a casual. {wa} can tell.",
        "{w} is the real {wa} fan here. {l} has heard of them.",
    ],
    "artist_rivalry": [
        "{ws} against {ls}. {l} likes {wa} the way people like the idea of the gym.",
        "{wa} knows which one of you is real.",
    ],
    "artist_collector": [
        "{ws}. {w} collects artists the way other people collect carrier bags.",
        "{w} has met {ws}. {l} knows what {l} likes, and it's a short list.",
    ],
    "ultimate_fan": [
        "{ws} of everything {w} plays is {wa}. Shuffle is wasted on you.",
        "{w} doesn't need a streaming service. {w} needs one {wa} CD.",
    ],
    "the_roast": [
        "It was {w}. The numbers don't lie, and they don't apologise either.",
        "That was about {w}. {l} is safe, for now.",
    ],
    "nostalgia_merchant": [
        "{w}'s average song is from {ws}. It has a mortgage.",
        "{l} lives in {ls}. {w} never left {ws}.",
    ],
    "time_traveller": [
        "{ws} from before 2000. {w} would like everyone to know music was better then.",
        "{w} listens like the internet hasn't been invented.",
    ],
    "day_one": [
        "{w} was there in {ws}. {l} turned up in {ls} and called it a discovery.",
        "{w} found {wa} first and will bring it up at every party.",
    ],
    "loyalist": [
        "{ws} in a row of {wa}. Some marriages don't get that.",
        "{w} has never cancelled anything, least of all {wa}.",
    ],
    "latecomer": [
        "{w} took {ws} to notice {wa}. {l} did mention it.",
        "Breaking news from {w}: {wa} is good. {l} knew {ws} ago.",
    ],
    "copycat": [
        "{ws}, all played by {l} first. {w}, the homework was meant to be your own.",
        "{w} has impeccable taste. It's {l}'s.",
    ],
    "influencer": [
        "{ws} went from {w}'s phone to {l}'s. {w} would like a commission.",
        "{l} calls it a coincidence. {w} calls it {ws}.",
    ],
    "trendsetter": [
        "{w} got there first {ws} of the time and will never let it go.",
        "{l} isn't late. {w} is just insufferably early.",
    ],
    "short_attention_span": [
        "{w} skips {ws} of songs. The intro didn't stand a chance.",
        "{w} gives a song 30 seconds to change their life, and it rarely does.",
    ],
    "first_blood": [
        "{w} got to {wa} in {ws}. {l} was fashionably late.",
        "{l} says they always liked {wa}. The records say {ls}.",
    ],
    "forgotten_favourite": [
        "{ws} together, then nothing. {wa} still asks about {w}.",
        "{w} didn't break up with {wa}. {w} just stopped replying.",
    ],
    "comeback": [
        "{ws} apart, and {w} still went back to {wa}. We've all got an ex like that.",
        "{w} left {wa} for {ws} and came back like nothing happened.",
    ],
}

# The closing verdict: one line per player, from the award they won.
AWARD_LINES: dict[str, list[str]] = {
    "The NPC": [
        "{name} walks the same loop, plays the same songs and says the same three things if you "
        "press A.",
        "{name}'s queue has been running on autopilot since records began.",
    ],
    "The One Song Merchant": [
        "{name} has five songs and will be taking no further questions.",
        "{name} needs a sixth song. Any sixth song.",
    ],
    "The Album Purist": [
        "{name} plays albums in order and will absolutely tell you about it.",
        "{name} thinks shuffle is a crime.",
    ],
    "The Unemployed DJ": [
        "{name} puts in the hours of a DJ, without the bookings.",
        "{name} has soundtracked every waking moment, and some of the others.",
    ],
    "The Walking Spotify Playlist": [
        "{name} has played everything once and finished nothing.",
        "{name} is what happens when nobody ever takes the aux cable away.",
    ],
}

DRAW_LINES = [
    "A draw. You're both as bad as each other.",
    "Nobody won, which feels right.",
]
