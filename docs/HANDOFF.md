# Handoff

Where the project stands on 4 December 2026, how to run it, and what's next. For how it works,
read [architecture/README.md](architecture/README.md); for why, read
[architecture/decisions.md](architecture/decisions.md); for pictures and caching, read
[architecture/caching.md](architecture/caching.md). Plans for bigger pieces are in
[plans/](plans/): [plans/friends.md](plans/friends.md) (built) and
[plans/mobile.md](plans/mobile.md) (in progress).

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
| Phone app | Expo Go, local only (`mobile/`): demo data and Home; login in #54, not merged |
| Name | "Stats" for now; no "Spotify" in the name (Spotify's branding rules); "Rewind" is an option |
| Tests | 197 Python tests; web lint, type-check and build in CI |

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
| #4, #15, #55–#60, #69, #70 | Empty test PRs (#69 left open on purpose) |

## How to run things

```bash
# Web app (http://localhost:5173; add ?demo for made-up data). 5173 is often taken by
# another project; the portfolio repo's .claude/launch.json has "spotify-stats-web-5176".
cd web && npm install && npm run dev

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

## Next steps

**Next, in this order**
1. **Try the history upload for real** from the hosted site (Settings → Listening history →
   Import). Then check that `uploads/user=<id>/` is empty again and
   `listens/user=<id>/source=export/history-*.jsonl` has appeared.
2. **Phone login (#54)** on a real phone through Expo Go, then merge it.
3. **Regenerate the Ticketmaster key**: the old one reached the logs and a chat. Store the new
   one with `aws ssm put-parameter --overwrite` at `/spotify-stats/ticketmaster_api_key`.
4. **Steady artwork lookups**: a catalogue queue, one lookup every few seconds instead of bursts,
   new users' top 10s first; on-demand lookups for rows missing a picture.
5. **Phone app, the rest**: Top and Stats, then Friends, artist pages and Settings
   ([plans/mobile.md](plans/mobile.md)).
6. **Full history on Recently played** (R3): "Load more" from your stored plays, and search.
7. **Rename the Top tab** (suggested: Charts).
8. **Ticketmaster affiliate links** (Impact) on Gigs.
9. **Spotify quota extension**, needed before more than 25 people can log in.

**Data platform (the CV stages)**
- Stage 2: Airflow + dbt over the S3 data (star schema, tests), genres from Last.fm.
- Stage 3: Iceberg tables on S3, Athena, a Spark backfill.
- Stage 4: Kafka + Flink for live "today" counts.
- Stage 5: Kubernetes (kind/k3d), Prometheus + Grafana.
- Stage 6: BigQuery or Snowflake copies; Apple Music.
- Ask AWS Support to allow GitHub OIDC so merges can deploy themselves.
