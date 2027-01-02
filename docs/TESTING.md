# Checking a change

All checks are in `tools/test`. They open the **built** page (`site/index.html`), so run `python3 build.py` first. They have no internet and an empty `config.js`, so they can't touch real players.

First time on a computer: `cd tools/test && npm run setup`. If a browser can't be downloaded, set `CHROME_PATH` to an installed Chrome.

| Command | Proves | Time |
|---|---|---|
| `npm run fingerprint` | No track in `baseline.json` changed | about 30 seconds per day |
| `npm run race` | Both drivers finish today and the next 9 days | a few minutes |
| `npm run drive` | Every hidden route, snow jump and leap works | a few minutes |
| `npm run fair` | From Dec 26, every graphics setting has exactly the same track and coins | about 1.5 minutes |
| `npm run cost` | How much is drawn on High and Low (exact counts) | under a minute |
| `npm run board` | The leaderboard, against a pretend database | under a minute |
| `npm run results` | The results screen on four sizes, the leaderboard opening at your row, sharing, an old page asking for a refresh, copies at other addresses | 1.5 min |
| `npm run share` | The results card and share sheet, a friend's link from chat to finish line, the tomorrow card and the news in the menu | 1.5 min |
| `npm run boot` | Taps, turns and tab switches while the track is built break nothing, and it is the same track as built in one go | under a minute |
| `npm run tracks` | Nothing to prove: writes the coming days' tracks to a file for the database | 3 min |
| `npm run guest` | Race first, name after; nothing is posted without a name | about a minute |
| `node stache.mjs phone` (or `desktop`) | Sammy Huttt: shop window, buying once, owning him on every device, leaderboard, ghost, replay, crowd | under a minute |
| `npm run teams` | Color Teams: hidden from newcomers, picking, changing, links from videos | about a minute |
| `npm run adapt` | On High, the sharpness follows the device, and a phone saving its battery keeps its sharpness | about 20 seconds |
| `node drivecost.mjs /tmp/live.html DAY desktop` | The same drive in this build and the live one: time and things drawn per picture | 1.5 min per screen |
| `npm run sound` | One song plays from the first tap through menu, countdown, race, finish, retry and back; volumes and choices are kept | about 2 minutes |
| `npm run perf` | Pictures a second on 30 to 360 Hz screens, the same race at any of them, Auto and streamer mode, no shader left for the race | about 3 minutes |
| `npm run profile` | Where the time goes: start, processor, draw calls, memory. Add another built page to compare | about 2 minutes |
| `npm run ideas` | The suggestion box: sending, limits, drafts, robots | under a minute |
| `node marble.mjs` | The marble's sounds arrive, nothing sounds by itself through a whole race, and the game works without the file | under a minute |
| `npm run midnight` | The new day appears by itself in an open page | 2 to 3 min |
| `npm run screens` | Photos of every menu, race and finish | a few minutes |
| `npm run pages` | Terms, privacy, refunds, videos and stats pages | 1 min |
| `node shot.mjs DAY jumps` | Photos in the race, from the player's camera | 1 min |
| `node speed.mjs /tmp/live.html DAY` | Drawing isn't slower than live | 5 min or more |
| `node preview.mjs` | One private page of the next 10 days to play | seconds |

You can pass days to most of them: `node race.mjs 2026-12-24,2026-12-25`. Each file starts with its own instructions.

## Fingerprints
A fingerprint is a short code for everything that decides a run: road, ground, solid objects, coins, boosts, jumps.
- If a day that has **started** changed, the change is wrong. Fix the code. Don't save a new baseline.
- If a **future** day changed on purpose and the owner approved it, save it: `node fingerprint.mjs --save 2027-01-05`. The tool refuses to overwrite a day that has started.
- Save new days before they start, so there's always something to compare with.

## Look at pictures
The numbers miss things. Earlier problems that every number check passed: ice that looked fake, a jump like a flat block, two snow tracks joined by a line, stretched iPhone screens. Check phone and computer, High and Low, one bright day and one night.

## What this can't tell you
- **Real speed on a phone.** The drawing here is done in software. `speed.mjs` only compares two builds.
- **Real Safari behaviour.** Ask the owner to try big changes on a phone, using a preview.
- **Payments.** Use Stripe test mode, never a real player's account.
- Racing thousands of frames in one go can log false shader errors. If you see one, check the same thing in a normal page before believing it.

## Videos
After changing anything the videos film, make a short sample and look at the frames. It needs ffmpeg, ffprobe and numpy, and no secrets:

```bash
export NODE_PATH=tools/test/node_modules LOCAL_THREE=tools/test/node_modules/three/build/three.min.js
FORMAT=drop LIVE=1 MAX_FRAMES=75 SHOTS=20,45,70 SCALE=1 node tools/daily-video/viral.js      # writes to out/
```

Most other formats need finished runs. `node tools/daily-video/botruns.js /tmp/bots.json 2026-12-24` makes practice ones, then add `FAKE_GHOSTS=/tmp/bots.json DAY=2026-12-24 FAKE_NOW=2026-12-24`.

`node help.mjs`: a first race ends with a finish (Steering help by itself for somebody brand new, asked once afterwards).

## New players and the weekly rhythm (Dec 2026)

```bash
node steps.mjs       # what a newcomer sees when, everybody else keeps everything, the home screen, no private test page in the site
node first.mjs       # the first screen, the closed ghosts, the calm first race, Race the leader (phone and computer)
node clumsy.mjs      # beginners with clumsy hands get round, with real physics. Run it for every day that gets a new track
node helpfair.mjs    # Steering help makes nobody faster: the same good driver with and without it
node week.mjs        # the weekly championship and the crown
node soft.mjs        # the track built step by step (as players' browsers do) is the same as built in one go, also when the graphics card drops out or a setting changes meanwhile
node slim.mjs        # the page players get is the same program as the full one, only without the notes
node proud.mjs       # when sharing is offered, and old challenges
node watch.mjs       # yesterday's winning run, every camera
```

`help.mjs` and `share.mjs` take three minutes or more. Run at most two checks at a time: with more, pages answer too slowly and tests fail without a reason.
