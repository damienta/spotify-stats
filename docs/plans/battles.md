# Plan: Spotify Battles

**Status, 28 December 2026: steps 1 to 5a are live, and so is the new look: see
[The split screen](#the-split-screen-l1). Step 5b, genres and fame, is built and waiting to go
live: see [Genres and fame](#genres-and-fame-28-december).** This
replaces the earlier "most minutes in 7 days" idea.

**How to edit this:** write in the "Your change" column in [Your decisions](#1-your-decisions),
and cross out or rename any round you don't like. Then tell Claude "go".

## What it is

You pick a friend and tap **Battle**. The app compares both of your listening histories over 10
random rounds, each with a funny name, both people's real numbers, a winner and a roast. It ends
with an overall winner and a verdict on each of you. It takes a couple of minutes, and the next
battle picks different rounds.

```
 ROUND 3 / 10                       Damien 1 – 1 Jo
 ┌────────────────────────────────────────────────┐
 │                THE BIGGEST FAN                 │
 │  Who plays the other one's favourites more?    │
 │                                                │
 │       DAMIEN                    JO             │
 │        41h                      6h             │
 │   of Nova Lane              of Kid Harbour     │
 │   (Jo's no. 4)              (Damien's no. 4)   │
 │                                                │
 │                 DAMIEN WINS                    │
 │  "Jo, Damien likes your music more than you    │
 │   like his. Awkward."                          │
 │                                   [Next round] │
 └────────────────────────────────────────────────┘
```

(Made-up names and numbers.)

## The split screen (L1)

Damien found the first screens too wordy and picked L1 of four designs. It replaces R1 and E1,
which the rest of this plan describes.

- **While you play** the menu bar is hidden and the screen is two halves: you (green) and them
  (orange), stacked on phones, side by side on computers. A strip between them holds the question,
  the clock and the points. The X leaves; your guesses are kept.
- **Guessing:** each half shows that person's music, and you tap a half. A shared artist sits in
  the strip instead. In a blind round both halves are grey.
- **The answer:** the winner's half grows, with both numbers and one short roast.
- **The ending:** points and an award in each half, Rematch between them. Average Joe's half shows
  the points you needed. Whose listening won, taste match, the verdict and every round are behind
  "See all rounds".
- **The words:** every question was rewritten to a few words and every roast to one short line.
  Battles started before this keep their old, longer ones.

## How we stop rounds being obvious or the same

Your categories do half of this. The rest comes from the rules below, because several ideas
measure the same thing: The Biggest Fan, Biggest Devotee and The Artist Rivalry all ask "who
played this artist more?"

**1. Four decks.** Every battle draws from all of them, so it can't be ten "who listened more"
rounds. Your fifth category, the awards, is used for the ending.

| Deck | Rounds per battle |
|---|---|
| **A. Ultimate listener** | 2 |
| **B. Who knows whose music** | 2 |
| **C. Weirdly specific** | 3 |
| **D. Artist head-to-head** | 3 |

**2. One per family.** Rounds that measure nearly the same thing share a family (in the tables
below). A battle uses each family once.

**3. The artist is random, not the obvious one.**
- "Their favourite artist" means a random pick from their **top 10**, not always their no. 1.
- Someone's no. 1 artist can come up **once** per battle at most.
- No artist appears twice in a battle.
- For head-to-heads, the artist must be one you've both really played (at least 10 plays each).

**4. Skip boring results.** No round is used if the data is missing or both numbers are tiny.
Numbers within 5% of each other are used only when there's nothing better left, and never when
they'd look the same on screen.

**5. Remember the last battle.** A rematch avoids the rounds and artists from your last battle
with that friend, unless it runs out.

If a deck runs short, the spare rounds come from the others. If there aren't 10 good rounds, the
battle is shorter. Nothing is ever made up to fill it.

## All the rounds

| Mark | Means |
|---|---|
| **Ready** | Works from the plays we already store |
| **History** | Only fair if **both** people have uploaded their Spotify history. Without it, "who heard them first" really means "who joined the app first" |
| **Lookup** | Needs facts about the music that we don't store yet (genre, release date, popularity) |
| **No** | I don't know of a source that could answer it honestly |

### Deck A: ultimate listener

| # | Round | How it's decided | Family | Data |
|---|---|---|---|---|
| 1 | The Biggest Fan | Hours on a random artist from the other's top 10, same rank for both | artist hours | Ready |
| 2 | The Stalker | Hours on all of the other's top 25 artists together | their taste | Ready |
| 3 | The Day One | Who played a random shared artist first | who was first | History |
| 4 | The Loyalist | Most months in a row playing the same artist | loyalty | History |
| 5 | The Repeat Offender | Most plays of one song, ever | repeats | Ready |
| 6 | The Obsession | Most hours on any one artist | one artist | Ready |
| 7 | The Early Adopter | Before the artist was popular | | No: needs popularity in the past |
| 8 | The Latecomer | Longest wait before finding an artist the other already played | who was first | History |
| 9 | The Dedicated Fan | Most days in a row playing the other's favourite | loyalty | Ready |
| 10 | The Music Addict | Total hours. Kept rare, because it's the obvious one | totals | Ready |

### Deck B: who knows whose music

| # | Round | How it's decided | Family | Data |
|---|---|---|---|---|
| 11 | The Music Twin | Share of your listening time spent on artists they play too | overlap | Ready |
| 12 | The Copycat | Most artists you started after they were already playing them | influence | History |
| 13 | The Influencer | The Copycat turned round: whose artists got picked up more | influence | History |
| 14 | The Trendsetter | Share of your shared artists you played first | influence | History |
| 15 | The Shared Obsession | The artist you've played most between you, and who did more of it | shared artist | Ready |
| 16 | The Secret Admirer | One of their top 10 that you've played only a few times: who has more secret plays? | secret plays | Ready |
| 17 | The Musical Betrayal | The artist one of you loves and the other ignores: whose gap is bigger? | betrayal | Ready |
| 18 | The Taste Thief | How much of your top 50 the other has played at all | overlap | Ready |
| 19 | The Doppelganger | Taste match %. It's one number for both of you, so nobody can win it | | Ready, shown at the end |
| 20 | The Opposites | Most artists the other has never played | never played | Ready |

"Who shares more artists?" has the same problem as the Doppelganger: if you share 40 with Jo, Jo
shares 40 with you. So 11 and 18 use a share of each person's own listening, which can differ.

### Deck C: weirdly specific

| # | Round | How it's decided | Family | Data |
|---|---|---|---|---|
| 21 | The 3AM Listener | Share of plays between midnight and 5am | time of day | Ready |
| 22 | The Morning Person | Earliest usual first play of the day | time of day | Ready |
| 23 | The Repeat Button | Most plays of one song in a single day | repeats | Ready |
| 24 | The One-Hit Wonder | Artists played once, over 3 months ago, and never again | one and done | Ready |
| 25 | Musical Commitment Issues | Most artists with only 1 or 2 plays | one and done | Ready |
| 26 | The Rabbit Hole | Widest variety of genres | genre | Lookup |
| 27 | The Nostalgia Merchant | Oldest music on average | age | Lookup |
| 28 | The Time Traveller | Most music from before you were born | age | Lookup, and we'd have to ask your birth year |
| 29 | The Short Attention Span | Highest share of songs skipped | skips | History |
| 30 | The Main Character | One artist's biggest takeover of a single month | takeover | Ready |
| 31 | The Mainstreamer (was The NPC, which is an award) | Most mainstream music | mainstream | Lookup |
| 32 | The Underground Expert | Most obscure artists | mainstream | Lookup |
| 33 | The One Album Wonder | Most hours on one album | album | Ready |
| 34 | The Musical Hoarder | Most different songs | variety | Ready |
| 35 | The Commitment Issues Award | Most songs played only once | one and done | Ready |
| + | The Marathon | Longest session without a 30-minute break (from your "listening habits" list) | session | Ready |

### Deck D: artist head-to-head

| # | Round | How it's decided | Family | Data |
|---|---|---|---|---|
| 36 | First Blood | Who played a random artist first | who was first | History |
| 37 | Biggest Devotee | Most hours on a random shared artist | artist hours | Ready |
| 38 | The Artist Collector | Most different artists | variety | Ready |
| 39 | The Forgotten Favourite | Biggest favourite you've since abandoned | gone quiet | History |
| 40 | The Comeback | Longest break before going back to an artist | gone quiet | History |
| 41 | The Ultimate Fan | Highest share of your listening on one artist | one artist | Ready |
| 42 | The Artist Rivalry | Most plays of a random shared artist | artist plays | Ready |
| 43 | The Music Historian | Found artists earlier in their careers | | No: needs each artist's career dates |
| 44 | The Deep Cut | Least popular songs by a shared artist | mainstream | Lookup |

**Count of your 44:** 25 Ready as rounds, 1 Ready for the ending, 10 History, 6 Lookup, 2 No.

Because deck D is allowed 3 rounds, **37 and 42 can both appear, but always with different
artists**. That's the only near-repeat allowed.

## The ending

1. **Overall winner**, with the score and a list of who won each round.
2. **Taste match %** (The Doppelganger).
3. **An award for each of you**, from whichever fits your numbers best.
4. **A final verdict** roasting you both, built from your most extreme results.

| Award | Based on | Data |
|---|---|---|
| The NPC | Most repetitive listening. The "mainstream" half needs a lookup | Ready |
| The One Song Merchant | Relies on a handful of songs | Ready |
| The Album Purist | Plays albums through instead of single songs | Ready |
| The Unemployed DJ | Most hours | Ready |
| The Walking Spotify Playlist | Most varied listening | Ready |
| The Gatekeeper | Most obscure artists | Lookup |
| The Music Tourist | Artists from the most countries | Lookup |
| The Heartbreak Specialist, The Gym Bro, The Depressed Victorian Poet | Sad, energetic or gloomy music | Lookup, and rough: Spotify closed its mood data to new apps, so it would come from fans' tags |
| The Bandwagoner | Found artists after they got big | No: needs popularity in the past |
| The Chronically Online | Found through trends | No: Spotify doesn't say how you found a song |

## Special rounds (step 4)

A special round is a twist on a normal one, so the data is the same. Two or three per battle.

| Special | How it works | In step 4? |
|---|---|---|
| **Double Points** | One random round is worth 2 | Yes |
| **Blind Battle** | Shows both numbers without names; you guess whose is whose | Yes |
| **Higher or Lower** | Guess who played an artist more before it's revealed | Yes |
| **Mystery Artist** | The artist's picture is blurred until the result | Yes |
| **The Upset** | Whoever's losing gets a round they win. The number is real, but the round is picked on purpose | Yes |
| **The Roast** | No winner, just an observation about one of you | Yes |
| **Who Came First?** | Guess who found an artist first | Once both have history |
| **Closest Guess** | Guess the other's hours. Needs a number typed in | Later |

Your guesses get their own score ("You guessed 3 of 4"). They don't change who wins the battle.

## The guessing game (25 December, replaces "show the answer straight away")

- Each round shows the question and some music, then you tap who you think won within **8 seconds**
  (or with no timer). The clock waits for the pictures. Then the numbers, right or wrong, the roast.
- **Most right guesses wins.** Both friends guess the same rounds, whenever suits them; the result
  stays hidden until you've played. Average Joe can't guess, so beating him takes 6 of 10.
- Whose listening won is still shown at the end, with the awards and verdict.
- Every round has up to three examples a side, the same number each, and never the answer.
- Neither person wins more than 70% of the rounds where possible, so always tapping one name
  doesn't work. When one person leads nearly everything, some battles are still 8-2.

## What was built for steps 3 to 5 (26 December)

- **The phone app** has the same battles as the website.
- **History rounds** (10): The Day One, Loyalist, Latecomer, Copycat, Influencer, Trendsetter,
  Short Attention Span, First Blood, Forgotten Favourite and Comeback. They only come up when
  **both** people have uploaded their Spotify history, so never against Average Joe.
- **The Roast** is a normal round: a line about one of you, and you guess who. It's skipped when
  you're too alike for a fair guess.
- **Points.** A right guess is a point and one round is worth two (**Double Points**), so 10 rounds
  have 11 points. Most points wins; beating Average Joe takes 7 of 11.
- **Mystery Artist** blurs the picture. **Blind Battle** shows both numbers and asks which is yours.
  Battles of 10 and 15 have both, battles of 5 have one.
- **Not built as specials:** Higher or Lower and Who Came First are what the game already is.
  The Upset is left out, because picking a round so someone wins it would make guessing unfair.
  Closest Guess is still for later.
- **How old your music is:** The Nostalgia Merchant (average release year) and The Time Traveller
  (share from before 2000, so nobody is asked their birth year). Spotify gives the release dates.
  They cover each person's 300 most-played songs, filled in by the hourly job over a few hours or
  days, and leave out remasters, live and best-of albums, whose dates are wrong for this.

### Genres and fame (28 December)

Spotify no longer gives either, so the hourly job asks Wikidata which Wikipedia page belongs to an
artist's Spotify ID, then reads the genres and page views from Wikipedia. Free, no account, and only
artist IDs and names are sent. Each artist is looked up once for everyone and refreshed every 90
days, 80 an hour at most, because Wikipedia allows few requests from apps that give no contact
details.

| Round or award | Decided by |
|---|---|
| The Rabbit Hole | How many of 14 broad genres are at least 5% of your listening |
| The Genre Rivalry (new) | Share of your listening in a random genre you both play |
| The Mainstreamer | Monthly Wikipedia views of your typical artist (half your listening is more famous) |
| The Underground Expert | Artists played 10+ times with under 100 Wikipedia views a day |
| The Gatekeeper (award) | Share of plays going to those artists |

- A round is skipped unless we know the genre (or fame) of artists making up at least half of both
  people's listening, so new rounds turn up as the lookups fill in.
- An artist's genres are the first three on their page, and they count fully towards each.
- Only English Wikipedia is counted, so artists famous in other languages look less famous.
- The demo leaves these rounds out, as it does the release-date ones: its artists are made up.

**Left out:** The Deep Cut (no good free source for how popular a song is). Last.fm wants a paid plan;
MusicBrainz was often too busy, and ListenBrainz's counts are skewed. The Music Tourist and the mood
awards (Heartbreak Specialist and the others) would be guesswork.

## 1. Your decisions

| # | Question | Default | Your change |
|---|---|---|---|
| D1 | Which rounds come first? | The 25 Ready ones. History, special and Lookup rounds follow once it works | |
| D2 | How many rounds? | 10, or pick 5 or 15 when you start a battle | **10 to begin with, chosen at the start** (25 Dec) |
| D11 | Who can you battle without a friend? | A bot, "Average Joe" | **Yes, a bot** (25 Dec) |
| D12 | Which round screen: R1 face-off, R2 tug of war, R3 guess then reveal? | R1 | **R1** (25 Dec) |
| D13 | Which ending: E1 verdict first, E2 scorecard first? | E1 | **E1** (25 Dec) |
| D3 | Does "favourite artist" mean a random one from their top 10? | Yes | |
| D4 | Does the friend have to accept each battle? | No, it's instant | |
| D5 | Who can be battled? | Any friend. No separate switch | **Always allowed between friends** (25 Dec) |
| D6 | Who writes the roasts? | We do, with the real names and numbers dropped in | **We write them** (25 Dec) |
| D7 | How harsh? | Cheeky, about the listening and never the person | |
| D8 | Where does it start? | A Battle button on a friend's page, and past battles on the Friends tab | |
| D9 | Does your friend see the battle too? | Yes, the same rounds and result, saved for you both | |
| D10 | A draw at the end? | "You're both as bad as each other" | |

### Choosing the rounds (D2)

The start screen has 5, 10 (already picked) and 15. The decks split like this:

| Rounds | A | B | C | D |
|---|---|---|---|---|
| 5 | 1 | 1 | 2 | 1 |
| 10 | 2 | 2 | 3 | 3 |
| 15 | 4 | 4 | 4 | 3 |

15 needs more than the families we have, so it can use a second round from a family, a rematch at
15 will repeat rounds, and it sometimes stops at 14.

### Average Joe, the bot (D11)

- Always in the list, so there's someone to battle before any friends join.
- **His listening is invented, and the app says so** ("Bot, made-up listener"). We don't have
  enough users to work out a real average, and I won't call made-up numbers one.
- He's a middle-of-the-road listener: well-known artists, about half of the artists you play (so
  the "shared artist" rounds work) and a few one-hit wonders. Your numbers are always real.
- His history covers the same dates as yours, up to the last year. He stays the same person from
  one battle to the next.
- Once there are enough users, he could become a real average.

### Privacy and Terms (D5)

Being friends means you can battle. That's fair because both people have to agree to be friends,
but today the Privacy page promises friends **never** see your full history or listening times.
So these change in the same release as battles, never after it:

| Where | Change |
|---|---|
| **Privacy page, Friends** | Say that friends can battle you, and that a battle can show hours and plays for any artist, song or album, when you listen, and your habits. Take out the "never see your full history... listening times" promise |
| **Terms, Your data** | Say your data is also used for friend features, and that adding someone lets them battle you |
| **Adding a friend** | Say it before sending or accepting a request: "You'll be able to battle each other, which compares your listening histories" |
| **Settings** | "Share my summary with friends" becomes "Share my listening with friends". It stays on unless someone turns it off, and off still hides everything, battles included |

Friends still can't browse your history or see what you've just played. They only see what a
battle's rounds show.

**People who are already friends** agreed to the old wording. Tell them before battles go live.

## 2. What you need to do

**Before you say go**

- [ ] Cross out any round you don't like, and fill in any decision you'd change.
- [ ] Read the Privacy and Terms changes above.

**While it's being built** (these can take days, so start now)

- [ ] Get a second real person into the app: add them under Users Management in the Spotify
      dashboard, have them log in, and become friends. Average Joe lets us test before that, but
      only a real friend tests the sharing.
- [ ] Both keep listening as normal. A new account starts with only its last 50 or so plays, so
      early battles will be thin.
- [ ] Both request your Extended streaming history at spotify.com/account/privacy, and upload it
      in Settings when it arrives. Not needed for the first version, but it makes every round
      better, and the History rounds need it.

**When Claude asks**

- [ ] Pick a design for the round screen and the ending.
- [ ] Read the roasts and change any that aren't funny.
- [ ] Tell anyone who's already your friend in the app what battles will show them.
- [ ] Say "apply", then "merge".

**Once it's live**

- [ ] Play three or four battles with the second person. Note any round that's boring, wrong or
      unfair.

## 3. What Claude builds

**First version: prove it works**

- [x] **Step 1, data and game.** The hourly job saves a battle profile for each person. The API
      compares two and picks 5, 10 or 15 rounds from the Ready ones, with our roasts. Includes
      Average Joe. Needs an apply.
- [x] **Step 2, the website.** Start screen, rounds, ending, past battles, a demo battle, and all the Privacy,
      Terms, add-friend and Settings wording above.

**Then stop, play it, and fix what's wrong.**

**After that, in this order**

- [x] **Step 3, the phone app.** The same battles. The phone's add-friend and Settings wording
      changes with step 2, not here.
- [x] **Step 4, History rounds and special rounds** (Double Points, Blind Battle and the others).
- [x] **Step 5a, how old your music is.** Release dates, from Spotify.
- [x] **Step 5b, genres and fame.** From Wikidata and Wikipedia. Needs an apply.

## 4. How it works underneath

You can skip this part unless you're curious.

- **Battle profile.** The stats we save today stop at your top 100s, which is too little for
  rounds like The Opposites. So the job saves one private file per person: every play's song, time
  and length, in a compact form the API can count quickly.
- **Picking rounds.** Work out every possible round, drop the ones that fail the rules above,
  then draw at random. Each round is one small function, so adding another is easy.
- **Saved results.** The battle is worked out once and saved for both people in the friends
  table, so refreshing can't change who won.
- **Different history lengths.** Hours and plays are only compared over the time we have for both
  people. Otherwise whoever uploaded ten years of history wins everything.
- **Estimated time.** Without uploaded history, a play counts as the whole song, because Spotify
  doesn't say how long you listened.
- **Switching off.** Removing a friend deletes your battles together. Turning sharing off hides
  them until it's back on. Deleting your account deletes your battles and your profile.

## 5. How we'll know it works

- Every round is tested with made-up histories where the winner is known.
- A round with missing data is skipped, never shown as 0.
- Average Joe is always labelled as a bot, and his numbers never touch your record with friends.
- Over 1,000 random battles, no family breaks its limit, no artist repeats, and no no. 1 artist
  comes up more than once.
- Someone who isn't your friend, or has sharing off, can't be battled.
- Then a real battle between two accounts, with a few numbers checked by hand.
