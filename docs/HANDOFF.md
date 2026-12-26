# Handoff

Where the project stands on 26 December 2026, how to run it, and what's next. For how it works,
read [architecture/README.md](architecture/README.md); for why, read
[architecture/decisions.md](architecture/decisions.md); for pictures and caching, read
[architecture/caching.md](architecture/caching.md). Plans for bigger pieces are in
[plans/](plans/): [plans/friends.md](plans/friends.md) (built) and
[plans/mobile.md](plans/mobile.md) (built) and [plans/battles.md](plans/battles.md)
(website live; phone app and more rounds built, waiting to go live).

## What it is

A stats.fm-style Spotify stats app, built in stages to cover cloud and data platform skills
(AWS, Terraform, Python, DuckDB; later Airflow, dbt, Iceberg, Kafka, Flink, Spark, Kubernetes).
Stage 1, the working app, is live for one user (you, Spotify display name "neimad").

## Live right now

| Piece | State |
|---|---|
| Your history | 430,000+ plays in S3 (`listens/user=<id>/…`) |
| Poller Lambda | Every 20 min, storing new plays |
| Stats Lambda | Hourly; your stat documents, artist/album/song pages, the picture cache, the concerts cache (Ticketmaster), and history uploaded in the app |
| API Lambda | `https://5o2g53vz3bhz4cgroqkvquvosm0dorcs.lambda-url.eu-north-1.on.aws/`; `APP_HOSTS` set in `infra/live/terraform.tfvars` (git-ignored) |
| Web app | Hosted at https://spotify-stats-403.pages.dev (Cloudflare Pages: root `web`, `NODE_VERSION=22`, deploys from `main` by itself; `/api` is proxied by `web/functions/api/[[path]].ts`). Screens: login, Home, Top, Stats, Gigs, Friends, Settings, artist, album and song pages, Recently played (`/recent`), Import (`/import`), Privacy, Terms; `/?demo` for made-up data |
| Phone app | Expo Go, local only (`mobile/`, no app store): login, Home, Top, Stats, Gigs, Friends (codes, QR scan), Settings, artist/album/song pages, tap a tab to scroll to the top. Not yet tried end to end on a real phone |
| Friends | By friend code (ABCD-2345) or QR code, with requests to accept; invite links removed (#82) |
| Name | "Stats" for now; no "Spotify" in the name (Spotify's branding rules); "Rewind" is an option |
| Tests | 209 Python tests; web lint, type-check and build, and the phone app's tsc, lint and expo-doctor, in CI |

## Everything built, by PR

| PRs | What |
|---|---|
| #1 | Repo scaffold: uv workspace, ruff, pytest, pre-commit, CI, Terraform bootstrap (state bucket, budget) |
| #2 | `Listen` schema, export parser, first local DuckDB stats |
| #3 | ADR 0003: S3 is the source of truth, no listens table |
| #5–#11 | Stats engine: Parquet + dedupe, time windows, top lists, habits, behaviour, 107 documents + Wrapped, docs |
| #12 | Spotify client: OAuth, refresh, recently played; `spotify-login`, `fetch-recent` |
| #13–#14 | Terraform: S3 data bucket; DynamoDB users and stats tables |
| #17 | S3 layout, users table, history upload |
| #18 | Poller Lambda |
| #19 | Stats Lambda |
| #20 | API Lambda: Spotify login, stats endpoints |
| #21 | `scripts/deploy.py`, backend docs |
| #22 | Today / this week / this month / this year windows (143 documents) |
| #23 | `/me/now-playing`; race-safe token saving |
| #24 | `/me/recent`; stores unseen plays; forward-only cursor |
| #25–#26 | The web app; clearer "needs the latest backend" message |
| #27 | Pictures and links from Spotify's catalogue (cached in S3); rank by minutes |
| #28 | Web: real pictures, minutes first, fuller Today, logout on every tab, no Genres |
| #29 | Architecture docs, decisions, this handoff |
| #30 | Top 100; lookups #1s first; pictures for on repeat and new to you |
| #31 | Web: direct Spotify links everywhere, top 10 that expands, "minutes", aligned Today |
| #32 | Remember Spotify's back-off in the cache file |
| #33 | Web: code splitting, lazy images, home-screen manifest, accessibility, error boundaries, "updated X ago" |
| #34 | Caching docs, decisions, plan |
| #35 | Web: top navbar on desktop, animated greeting, top 10 → 50 → 100 |
| #36 | Settings (text size, animations), `DELETE /me` "delete my data", cards fade in |
| #37 | Concerts: your top artists' UK dates from Ticketmaster, on Home |
| #38 | Keep the Ticketmaster key out of the logs |
| #39 | Concerts: home city first, whole tours, sale status, drag/arrow scrolling |
| #40–#41 | Listening clock tiles and tooltip, pointer cursor |
| #42 | Hosting prep: login and privacy pages, Pages Function proxy, `APP_HOSTS` login redirects |
| #43 | Gigs tab (date list, city/All UK/On sale filters) and Home teaser; login footer, top 5 preview, Terms page |
| #45 | Artist pages (`/artist/<name>`, `GET /me/artist`), gigs line moved down Home and UK-wide |
| #46 | Friends infra: `spotify-stats-friends` table, API IAM, `FRIENDS_TABLE` |
| #47 | Friends API, connecting: invite links, accept, list, remove, sharing setting, `DELETE /me` cleanup |
| #48 | Friends API, seeing: `FriendDep` (404 not 403), summary, compare (taste match), leaderboard |
| #49 | Friends web: Friends tab, friend page, `/add/<invite>`, Settings switches, Privacy, demo friends |
| #50 | Friends in the architecture docs, decisions and handoff |
| #51–#52 | Settings: minutes or hours, high contrast; accent colours tried and dropped (it stays green) |
| #53 | Phone app (Expo): set-up, demo data, Home in layout E1 |
| #54 | Phone app login with Spotify. **Open**, not yet tried on a phone |
| #61 | Artist ranks as big number tiles |
| #62 | Album pages (`album#<hash>`, `GET /me/album`), albums on artist pages |
| #63 | Album tracklists; the stats job deletes stale `artist#`, `album#` and `track#` pages (`remove_old_pages`) |
| #64 | Tracklist sorting and ranges, Back in the nav, manual scroll restoration (no jump on Back) |
| #65–#66 | Everything blurs in over 0.6 s, all at once |
| #67 | Song pages (`track#<hash>`, `GET /me/track`, `SongLink` opens them from lists) |
| #68 | History upload in the app: the browser unzips with fflate and keeps only listen fields, a presigned POST puts it in `uploads/user=<id>/`, `POST /me/import/process` starts the stats Lambda, whose `import_uploads` writes `listens/…/source=export/<name>.jsonl`; S3 CORS for the site |
| #71 | Recently played page: your last 50 plays from Spotify, by day |
| #72 | This handoff, refreshed for December |
| #73 | Song pages load in browsers that block tracker URLs |
| #74 | The last missing pictures: artist names match ignoring case; coverless songs and albums show the lead artist |
| #54, #75–#77 | Phone app: login, Top (T1), Stats, Friends, Settings, artist/album/song pages (P1); Expo SDK 58.1 |
| #78 | Phone Gigs tab, home city in Settings |
| #79 | CI: Expo patch releases no longer fail the phone check |
| #80 | Friend codes, QR codes and requests (API and website) |
| #81 | Phone: friend codes, QR scanning (expo-camera), tap a tab to scroll to the top |
| #82 | Invite links removed (API routes, `invite_nonce`, the website's `/add` page) |
| #83 | Steady artwork lookups: 1 s apart, 150 a run, a fair share per user, rebuild while pictures are waiting |
| #84 | Phone: import your history in the app, high contrast, pull to refresh on every tab |
| #85 | Pictures looked up when a row is shown (`POST /me/pictures`, `catalog/found/` merged by the job) |
| #86, #87 | Battles with friends: the profile file, the game, Average Joe, the API; the website's guessing game; new Privacy and Terms wording |
| #4, #15, #55–#60, #69, #70 | Empty test PRs (#69 left open on purpose) |

## How to run things

```bash
# Web app (http://localhost:5173; add ?demo for made-up data). 5173 is often taken by
# another project; the portfolio repo's .claude/launch.json has "spotify-stats-web-5176".
cd web && npm install && npm run dev

# Phone app: Expo Go on your phone, same Wi-Fi as the PC. Scan the QR code it prints.
# The checkout used for this is the worktree C:\Coding\spotify-stats-mobile-login (on main).
cd mobile && npm install && npx expo start --clear
# The phone app in a browser (demo only; the API has no CORS): portfolio launch config
# "spotify-stats-mobile-login-web" (port 8083). Checks: npx tsc --noEmit, npx expo lint.

# Python tests and lint
uv run pytest
uv run ruff check .

# Backend changes: the default AWS profile has dead keys, so always set these
export AWS_PROFILE=spotify-stats AWS_REGION=eu-north-1
uv run python scripts/build_lambdas.py
cd infra/live && terraform plan -out=change.tfplan   # show the plan
terraform apply change.tfplan                         # then apply the saved plan, separately

# Rebuild everyone's stats now instead of waiting for the hour
aws lambda invoke --function-name spotify-stats-stats \
  --cli-binary-format raw-in-base64-out --payload '{"force": true}' out.json
```

Remember: **merged is not live** for the backend. Backend PRs need a `terraform apply` before
the app sees them. The web app is different: merging to `main` puts it on the site.

## Gotchas learned the hard way

- The app's built-in terminal panel can't run `uv`; use a normal terminal.
- In Git Bash, prefix AWS commands that take `/aws/...` or `/spotify-stats/...` paths with
  `MSYS_NO_PATHCONV=1`.
- Python scripts that edit files on Windows must pass `encoding="utf-8"` and `newline="\n"`,
  or characters like "–" get garbled and line endings change.
- `tsc -b` writes `web/tsconfig.tsbuildinfo`; use `npm run build` (`tsc --noEmit`) instead.
- There's no prettier config: the web code is formatted by hand. Never run prettier on
  existing files.
- Merging a stacked PR with `--delete-branch` closes the PR based on it. Point the next PR at
  `main` first, and delete branches at the end.
- httpx logs request URLs at INFO, and some keys travel in URLs, so its logger is set to
  WARNING. Never print raw log lines that may carry URLs.
- Spotify's redirect URI must match exactly, with no trailing slash, and be **saved**.
- Spotify (development mode): bulk catalogue lookups return 403, genres come back empty, and
  only allow-listed users (up to 25) can log in.
- Stopping a Vite dev server before switching git branches avoids stale "file not found" errors.
- Website changes that need new API routes: **apply first, then merge**, because Cloudflare
  publishes the website the moment it merges.
- The phone check runs `expo-doctor`, which fails whenever Expo ships patch releases; the
  workflow skips that version check (#79). To catch up on patches: `npx expo install --fix`.
- Phone typed routes (`.expo/types`) are only written by the dev server; a fresh checkout's
  `tsc` complains about routes until `npx expo start` has run once.
- Expo Go needs a full restart after a PR adds a native package (expo-camera, for example).
- The auto-mode classifier blocks `gh pr merge` and `terraform apply` unless the user said so
  in words; plan, show the plan, then apply separately.

## Next steps

### Waiting on a go-ahead
- **More battles (branch `feat/battles-years`)**: the phone app, History rounds, special rounds and
  the release-date rounds. Apply `infra/live/battles.tfplan`, merge, then rebuild everyone's stats
  with `{"force": true}`, or History rounds won't come up until someone's next play.

### Damien's to-do list
1. **Try the phone app on your phone**: reload Expo Go, go through all six tabs, the artist,
   album and song pages, and pull to refresh.
2. **Friend codes for real**: Show QR code; Scan another screen's code (allow the camera the
   first time); have a friend send you a request and accept it; get a new code in Settings.
3. **Add a second real account** (a friend, under Users Management in the Spotify dashboard;
   up to 25 in development mode) so friends, the leaderboard and taste match are tested with two
   real people.
4. **Request your Spotify history**: spotify.com/account/privacy → "Extended streaming
   history". When the email comes (can take days), upload the zip from Settings → Open import,
   then tell Claude so it can check `uploads/` emptied and `source=export/history-*.jsonl`
   appeared.
5. **Check pictures fill in** (#83 and #85 are live): open Top → Show top 100 or an artist
   page with initials; pictures should appear within a few seconds.
6. **On the phone**: try Settings → Import (pick the zip), High contrast, and pull to refresh.
7. **Battles** (live): tell existing friends what battles show them, read the roasts in
   `api/src/stats_api/roasts.py`, play a few and note any round that's boring, wrong or unfair.
   History rounds need the friend to upload their Spotify history too. For the genre and
   popularity rounds, create a Last.fm API key ([what's left](plans/battles.md#whats-left-26-december)).
8. **Turn off GitHub emails** if you want none: GitHub → Settings → Notifications → Actions,
   untick Email.
9. **Pick a name** for the app ("Stats" for now; "Rewind" and "Encore" suggested; no "Spotify").
10. **Spotify quota extension**: you apply in the Spotify developer dashboard (needs the name,
   privacy page and screenshots); needed before more than 25 people can log in.
11. **Ticketmaster affiliate (Impact) account**, if you want paid links on Gigs.
12. **GitHub OIDC**: ask AWS Support to lift the SCP that blocks creating OIDC providers, so
    merges can deploy themselves.
13. **Tidy GitHub**: delete merged remote branches (`feat/mobile-*`, `feat/friend-codes`, and
    others), and close #69 when you no longer want it.

### Claude's build list, in order
1. **Battles**: Damien's edits after playing, then the genre and popularity rounds once there's a
   Last.fm key.
2. **The phone app in a browser is blank at `/` when logged out** (it stops at `/auth`; `/login`
   works). Check whether a real phone does it too.
3. **QR code as a pop-up** (optional): bigger and easier to scan in person, on web and phone.
4. **Full history on Recently played** (R3): "Load more" from stored plays, and search.
5. **Ticketmaster affiliate links** on Gigs, once the Impact account exists.
6. **Quota extension paperwork**: screenshots, the app description and a demo video.

Done in December: phone polish (#84), pictures when shown (#85). The Top tab keeps its name.

### Ideas, not yet planned
- Live (real-time) battles over WebSockets, after the plan in plans/battles.md.
- Apple Music support.
- Genres from Last.fm or MusicBrainz (Spotify no longer returns them), then a Genres tab.
- Push notifications for new UK gigs by your top artists (suggested by Claude).
- Phone app on TestFlight / the App Store ($99 a year) or EAS builds instead of Expo Go.
- Timezone setting (stats are worked out in Europe/London).
- Weekly or monthly recap card to share (suggested by Claude).

### Data platform (the CV stages)
- Stage 2: Airflow + dbt over the S3 data (star schema, tests), genres from Last.fm.
- Stage 3: Iceberg tables on S3, Athena, a Spark backfill.
- Stage 4: Kafka + Flink for live "today" counts.
- Stage 5: Kubernetes (kind/k3d), Prometheus + Grafana.
- Stage 6: BigQuery or Snowflake copies; Apple Music.
