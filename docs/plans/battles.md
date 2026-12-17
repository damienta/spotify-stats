# Plan: battles with friends

Challenge a friend and see who wins. Written 16 December 2026; **nothing is built yet**, and
the choices marked **(pick)** are Damien's to make first. Read [../HANDOFF.md](../HANDOFF.md)
for how the project runs and [friends.md](friends.md) for the friends feature this builds on.

## What it is

You open a friend's page (or the Friends tab), tap **Challenge**, pick a battle, and they
accept. The battle runs for a set time, the app shows who's ahead, and at the end there's a
winner, kept in your record against that friend ("You 3 – 1 Jo").

Everything a battle shows is already visible to friends today (minutes this week, streaks, top
10s), so battles reveal nothing new. Friends who've turned sharing off can't be challenged.

## Battle types (pick which come first)

| ID | Battle | How it's scored | New data needed |
|---|---|---|---|
| **B1** | **Minutes duel** | Most minutes listened in 7 days | Minutes in a window (the job works it out from plays) |
| **B2** | **Guess their top** | A quiz: "What's Jo's #1 artist this month?", 5 or 10 questions each, from each other's top 10s with made-up wrong answers | Questions made from the summary friends already see |
| **B3** | **Streak battle** | Longest daily streak that's still going at the end | None: `streaks` already exists |
| **B4** | **Discovery race** | Most new artists heard in 7 days | `discoveries` already exists, counted in the window |
| **B5** | **Artist face-off** | Pick an artist you both love; most minutes of them in 7 days wins | Per-artist minutes in a window |

Suggested first: **B1** (simplest, the leaderboard already proves the data) and **B2** (the
fun one, and it plays in a minute rather than a week). Song previews for a "name that tune"
battle aren't possible: Spotify stopped giving new apps 30-second previews in November 2024.

## How it looks (pick)

- **U1, a Battles card on the Friends tab** (suggested): your live battles at the top, each a
  head-to-head bar (your avatar, theirs, minutes, "2 days left"), then challenges waiting for
  you to accept, then your record. **Challenge** on each friend's page.
- **U2, its own tab**: more room, but the phone already has six tabs.
- **U3, on Home**: a small "You're beating Jo by 42 minutes" line under Today, opening U1.

U1 and U3 go together well. Mockups with IDs come before any UI is built.

## How it works

**Storage**: the friends table again, under new partitions, like codes and requests:

| Partition (`user_id`) | Sort (`friend_id`) | Holds |
|---|---|---|
| `battle#<id>` | `meta` | type, the two players, status, start and end, scores, winner |
| `battles#<user>` | `<end>#<id>` | one per player, to list a player's battles newest first |
| `record#<user>` | `<friend>` | wins, losses and draws against that friend |

**Lifecycle**: `waiting` (challenged) → `on` (accepted; the clock starts) → `done` (scored),
or `declined` / `cancelled` / `expired` (not accepted within 2 days).

**API** (all need a login; strangers get the usual 404):

| Route | Does |
|---|---|
| `POST /battles {friend_id, type}` | Challenge a friend (409 if you already have one going with them) |
| `GET /battles` | Yours: live, waiting for you, waiting for them, and finished ones |
| `POST /battles/{id}/accept` | Accept; starts now, or for B1 at the next midnight (pick) |
| `DELETE /battles/{id}` | Decline theirs, or cancel yours before it starts |
| `GET /battles/{id}/questions` | B2: your questions (no answers in it) |
| `POST /battles/{id}/answers` | B2: your answers; scored straight away |
| `GET /battles/record/{friend_id}` | Your record against them |

**Scoring**: the hourly stats job already reads each user's plays. For every live battle a
user is in, it works out their score for the battle's window (minutes, discoveries, the
artist's minutes) and writes it onto the battle. Once the window has ended and the job has
run for both players, it marks the battle `done`, sets the winner and updates both records.
Scores are about an hour behind, like the leaderboard. Imported history can't change a battle:
only plays from the poller count, and only inside the window.

**Live updates**: none at first. The app asks again every minute while a battle is on
screen. WebSockets (an API Gateway WebSocket API) only make sense for a real-time battle, such
as both answering the quiz at the same moment; that's a later idea, not needed for B1–B5.

**Cost**: nothing new to run. It's the same table and Lambdas. The stats Lambda needs read and
write on the friends table (a small IAM change).

## Build order

1. **API and storage**: challenge, accept, decline, list, record; tests (like friends).
2. **Scoring in the stats job**: B1 first, then B3 and B4; settle finished battles.
3. **Website**: the Battles card (U1), Challenge on a friend's page, the record.
4. **Phone app**: the same on the Friends tab and friend page.
5. **B2 quiz**: questions from the top 10s with wrong answers from your own lists, scored when
   both have answered.
6. **B5 artist face-off**, rematches, and maybe group battles (3 or more friends).

Each step is one PR. Backend steps need a plan and an apply before the website goes live.

## Questions for Damien

1. Which battles first (B1–B5)?
2. Which layout (U1, U2, U3)?
3. Battles of 7 days from when it's accepted, or calendar weeks (Monday to Sunday)?
4. Anything to win: a badge, a streak of wins, bragging rights only?
5. One battle at a time per friend, or several?
