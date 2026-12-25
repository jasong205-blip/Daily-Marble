# Daily Marble

A free 3D marble racing game in the browser: one new track a day, the same for everyone, fastest time wins. Live at https://dailymarble.net.

**Two things to know first**
1. **Pushing to `main` puts the game live within a minute.** Players are racing right now.
2. **This repository is public.** Anyone can read every file, every branch and all of the history. See "What must never be committed".

More detail, read when you need it:
- `docs/ARCHITECTURE.md`: how the game, database and payments fit together
- `docs/DECISIONS.md`: the design rules (read before any design or feature work)
- `docs/TESTING.md`: how to prove a change is safe
- `docs/OPERATIONS.md`: hosting, secret names, database changes, undoing a release
- `docs/VIDEOS.md`: the video automation
- `docs/KNOWN-ISSUES.md`: known problems, with dates
- `docs/HISTORY.md`: what was built when

The owner keeps private notes (plans, pricing, research) outside this repository. Ask for the part you need. Never copy it in here.

## What must never be committed

- Passwords, keys, tokens or anything from a `.env` file
- Business plans, pricing plans, sales or player numbers, research
- Features, items or events that haven't been announced, beyond what the code itself needs
- Weak spots, ways to cheat, or how abuse is detected. Report those to the owner privately
- Personal details about the owner, players or anyone else

Check `git diff --cached` for these before every commit. Pushing any branch makes it public, and deleting it later doesn't fully take it back.

## Rules that must never be broken

1. **Never change a track once its day has started** (midnight New York). Every time on the leaderboard was set on that exact track. New shapes, physics or looks switch on from a future date (see "Date switches"). Today's track counts as started.
2. **Ask before every push or merge to `main`.** Name what goes live and wait for a clear yes to that change. An earlier yes doesn't cover a later change. Work on a branch.
3. **Never lose player data.** Accounts, coins, purchases, owned items, times and streaks stay. Database changes only add. Anything a player already has stays theirs, even if a goal or price changes.
4. **No passwords or secret keys** in chat, code, commits or logs. They live only in the Supabase and GitHub settings, and the owner types them in.
5. **Cosmetics never affect speed.** Every marble rolls exactly the same.
6. **Don't post anywhere without permission.** The YouTube workflow is approved and automatic. Everything else is posted by the owner.
7. **No new scheduled or automatic tasks.** The workflows already in `.github/workflows` are the approved ones and stay.
8. **Don't create paid services**, and only use accounts the owner confirms belong to this project.
9. **Test payments only in Stripe test mode**, never with a real player's account.
10. **Say what wasn't tested.** These tools don't include a real phone.

## Working with the owner

- Keep messages short and plain. Say what changed for the player, not how the code works.
- Show pictures from the real game for anything visual, and offer a few options to pick from.
- If a message could mean two things, ask, or say how you read it.
- Question an idea when there's a better technical or design answer.
- When you need a yes, end with one question that names the exact action.
- The owner runs SQL and enters secrets. Give short numbered steps that match the current screen.
- Don't run many agents at once.

## Commands

```bash
python3 build.py             # game/index.html -> site/index.html. Run after EVERY change to the game
python3 legal.py             # rebuilds terms, privacy and refunds
cd tools/test && npm run setup       # once per machine (Playwright, a browser, three.js)
npm run fingerprint          # no track that has started may change
npm run race                 # today and the next 9 days can be finished
npm run fair                 # every graphics setting has the same track
npm run sound                # one song from menu to finish, volume sliders, saved choices
npm run perf                 # pictures a second, Auto graphics, streamer mode, shaders ready before the race
npm run adapt                # sharpness follows the device on High
npm run drive                # every hidden route, snow jump and the leap
node shot.mjs 2026-12-24 jumps       # photos from the player's view. Look at them
node screens.mjs             # every menu screen, phone and computer
node preview.mjs             # one private page with a day picker, to try upcoming days
```

## Before anything goes to main

1. `python3 build.py`, and commit `game/index.html` **and** `site/index.html` together (they must match).
2. `npm run fingerprint` says "all good", `npm run race` says "all finished", `npm run drive` has no FAIL.
3. Look at photos on phone size AND computer size, one day map and one night map.
4. Compare drawing speed with the live version (`node speed.mjs`). Phones matter most.
5. `git fetch` and rebase: the video robot also commits to `main` (`data/daily-video.json`).
6. Check nothing private is in the diff.
7. Ask the owner. After the yes: push, watch "Deploy website" finish, then open dailymarble.net and check it.

## Where things are

| Path | What |
|---|---|
| `game/index.html` | **The whole game**, one file of about 8,400 lines: styles, page, and one script using three.js r128. Edit this |
| `site/` | What the website serves. `site/index.html` is **built, never edit it**. `config.js` holds the public Supabase address and key |
| `site/site.css`, `site/hills.svg` | Look of the pages outside the game (terms, privacy, refunds, videos, stats) |
| `legal.py` | Source of terms, privacy and refunds |
| `supabase/` | Database (`schema.sql`, `seed.sql`, dated `migrations-*.sql`, `RUN-ORDER.md`) and the two payment functions |
| `tools/daily-video/` | Makes, uploads and posts the videos |
| `tools/push/` | Morning "track is live" reminder and visitor stats |
| `tools/music/` | Writes the game's songs (see its README). The songs themselves are in `site/music/` |
| `tools/test/` | The checks above |
| `.github/workflows/` | Deploy, videos, reminders, hourly site check |
| `brand/` | YouTube and itch.io artwork |

Find things in the game file by name, not line number: `function buildWorld` (track and scenery), `function physics`, `const ITEMS=` (marbles and contrails), `const DAY_EDITS` (hand-picked days), `const SEASONS`, `NET.call(` (every database call), `const biomeFor` (theme of a day), `window.__dm=` (hooks the video tools use: don't rename those).

## Date switches

Changes to tracks and looks are gated by constants such as `V3_FROM`, `MAPS2_FROM`, `SMOOTH_FROM`, `BREAK_FROM`, `TURNSAFE_FROM`, `CHAIN_FROM`, `HIDDEN_FROM`, `FAIR_FROM`, `SUMMER_FROM`.
- **Shapes, physics and solid objects** compare the TRACK's day (`BKEY`, `dayKey`, or `key` inside `buildWorld`), so old days in "Past races" stay as they were.
- **Pure looks** may compare today's date at page load (`LOOK2`, `V3`).
- To change how tracks work, add a new constant with a future date. Never move an existing one.
- `COS_ON=false` is the kill switch for the shop and menu redesign.

## Things that will trip you up

- **Everything random is seeded.** Using one extra number from a track's random sequence (`r()`, `rng(seed...)`) moves everything placed after it. Give new things their own `rng(seed^SOMETHING)`. `npm run fingerprint` catches this.
- **Two drawn grounds, one real one.** Physics uses `H(x,z)`. The drawn ground is coarser, so anything that must fit exactly is drawn as its own fine mesh. If you change one, change the other.
- **iPhone Safari**: hover styles stick after a tap (wrap them in `@media(hover:hover)`), and the 3D view is sized from the canvas's box, not the window.
- Text patched into shaders needs its line breaks: `#define` must start a line.
- Names: `JUMPS` are rock jumps, `KJ` are snow jumps, `RAMPS` are reserved straights, `BIGJ` is the leap, `TRAILS` are dirt shortcuts, `ROUTES` are tunnels, bridges and lanes. Contrails are also called trails in the shop.
- `V3` is the detailed look (page). `v3P()` is the matching physics (track's day). They are different on purpose.
- Snow-only looks check `biome.winter`. Winter is December 1 to January 6.
- The branch **`analytics`** holds the video history and the planner reads it. Never delete it. `video-sheets` is scratch space the workflows need.
