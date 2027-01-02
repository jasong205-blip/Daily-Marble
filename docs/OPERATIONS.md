# Running it

## Where everything lives

| What | Where |
|---|---|
| Code | GitHub, `jasong205-blip/Daily-Marble`. **The repository is public.** `main` is live |
| Website | GitHub Pages, published by `.github/workflows/deploy.yml` |
| Domain | dailymarble.net, DNS points to GitHub |
| Database, sign-in, video storage | Supabase |
| Payments | Stripe |
| Videos and other jobs | GitHub Actions |
| itch.io page | `brand/Daily Marble itch upload.zip`, a frame around the live site, so it never needs updating |

**Don't switch the repository to private without a plan.** On GitHub's free plan that takes the website offline, and the video jobs would use far more than the free minutes.

**dailymarble.net is the only official address.** A copy of the game at any other address isn't connected to the board, coins or shop and points here. Netlify is no longer used: a Netlify site connected to this repository only redirects here (`netlify.toml`).

Every build has a version. The page compares its own with `/version.json` when it comes back into view and every 10 minutes in the menu, and asks for a refresh when it is old.

## Secrets: names only, never values

| Where | Names |
|---|---|
| GitHub → Settings → Secrets → Actions | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`, `YT_API_KEY`, `YT_STATS_CLIENT_ID`, `YT_STATS_CLIENT_SECRET`, `YT_STATS_REFRESH_TOKEN` (watch time, a separate sign-in that can only read), `VAPID_PRIVATE`, `BUFFER_API_KEY` (TikTok and Instagram), `UPLOAD_POST_API_KEY`, `UPLOAD_POST_USER` |
| Supabase → Edge Functions → Secrets | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITE_URL` |

In the code on purpose, because they're public by design: the Supabase address and publishable key (`site/config.js`) and the public half of the reminders key.

## Releasing
After each release the "tracks" part of "Deploy website" works out the next 90 tracks from the released game and hands them to the database, so a time is always compared with the track that is really live. If only that part fails, the site is fine: run it again.

See "Before anything goes to main" in `CLAUDE.md`. "Deploy website" runs only when `game/`, `site/`, `build.py`, `legal.py` or the deploy file change. Changing `docs/`, `tools/`, `supabase/` or `CLAUDE.md` doesn't touch the live site.

The best time to release something that starts "tomorrow" is the afternoon or evening before, with its date switch set to tomorrow.

### Free limits to keep an eye on
Supabase's free plan: 1 GB of files, 5 GB of downloads and 5 GB of cached downloads a month, 0.5 GB of database. Review videos are the biggest user of both. Check Supabase → Usage once a month.

### Trying a release without one of its parts
Each part of the first-minute release has a switch in the address, to find out which one a problem comes from: `?fm=0` (first card, calm first race, one ask at a time), `?guide=0` (new Steering help), `?part=0` (getting ready in two parts), `?jobs=0` (second core), `?early=0` (graphics programs during the build), `?week=0` (championship), `?proud=0` (proud moment), `?watch=0` (yesterday's winning run). To switch a part off for everybody, set its constant (`FM`, `GUIDE`, `NOPART`, `WEEK_ON`, `PROUD_ON`, `WATCH_ON`) and release that.

### Pictures of the start line
The first screen shows the start line of the day as a small picture until the game itself is there. `site/start/` holds one tall and one wide picture for each coming day, and `names.json` with the names of the tracks. Days without one use `winter-*` or `green-*`, which looks fine but not like that day. Make new ones now and then, and again when the look of the start line changes: `cd tools/test && node startpics.mjs 2027-03-01 60`. Old days can be deleted.

### The private test page
Pages for pretending to be a certain kind of player are made outside this repository. `build.py` stops when any of it is in the game file, and `steps.mjs` looks through the whole website for it.

### Undoing a release
`git revert <commit>`, build, check and push. Careful: if players have already raced the day, reverting must not change **that day's** track. Switching off a date-gated feature from tomorrow is often safer.

## Branches on GitHub
- `main` is live.
- **Never delete `analytics`.** The video planner reads it.
- `video-sheets` is scratch space, and the workflows need it to exist.
- Ask the owner before using or deleting any other branch.
- Every branch is public.

## Changing the database
1. Write a new file `supabase/migrations-YYYY-MM-DD-name.sql`. It should be safe to run twice, only add things, and keep today's live game working.
2. Make the same change in `schema.sql` so a fresh setup matches.
3. The owner pastes it into Supabase → SQL Editor and presses Run. Say what should appear afterwards.
4. **Run it before the game release that needs it.**

All files here were run by Dec 22, 2026, and both payment functions are deployed. `RUN-ORDER.md` has the order and the undo switches. If `schema.sql` or `seed.sql` is ever run again, the files after them must be run again too.

## Jobs that run by themselves (New York winter time)

| Job | When | What |
|---|---|---|
| Daily video | 12:20 AM | Last night's three videos |
| Creative video | 6:05 AM, 12:05, 3:05 and 8:05 PM | One Short each |
| Daily push | 8:41 AM | "Today's track is live" to players who asked, plus visitor stats. Fails (so GitHub writes an email) when the database knows fewer than 20 coming tracks or a time is waiting for the owner's look |
| Site check | hourly | Fails, and GitHub emails the owner, if the site is down |
| YouTube stats | every 6 hours | View counts, saved on the `analytics` branch |

Times are set in UTC, so in summer everything runs an hour later by the clock. GitHub can also start jobs late.

## When something breaks
- **Site down:** GitHub → Actions → Deploy website, then Pages settings, then the domain at Namecheap.
- **Leaderboard or shop down, game fine:** check the Supabase project isn't paused.
- **Coins missing after paying:** Stripe → Webhooks shows whether the call arrived. Stripe can resend it safely: coins are added once.
- **No YouTube videos:** open the failed run in Actions. If it says the token was refused, the owner has to renew `YT_REFRESH_TOKEN`. The `YT_STATS_*` sign-in is separate: replacing it never touches uploads.
