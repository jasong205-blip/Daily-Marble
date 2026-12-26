# Videos

Everything runs on GitHub Actions. Nobody's computer needs to be on.

## The schedule: five a day
`data/schedule.json` is the owner's: status `on` is their approval, and it goes on until they say stop (no `days`). `start` is the first day and `from` (New York time) the first place on it, so it can begin at any place of any day: earlier places of that day belong to whatever ran before, and the older workflows rest from `start` on. A push that changes this file on `main` starts a run at once.

| New York | Stories that can stand there | Races of |
|---|---|---|
| 8:00 AM | `corner` (which line? A, B or C) every other day, `soclose`, `comeback` | the day before |
| 11:00 AM | `twoways` two days out of three, `guess` | the day before |
| 3:00 PM | `perfect` | the day itself, filmed about 10 AM, or the day before |
| 7:00 PM | a cartoon from the private shelf, or The Couch | - / the day before |
| 10:00 PM | `pickone` two days out of three, `duel` | the day before |

- **The order changes every day** (`ranked()` in `publisher.py`): and once a kind has three videos, what works comes first (`taught()`): how many stayed past the first seconds, how much they watched, likes, comments and shares, how many came to play, and views after a day. Every third day the others get their turn.
- **The first day** counts what the older system already posted or scheduled for it (`taken()`): each of those takes the place nearest to it, so the day never has more than five. `publisher.py older` shows it.
- **Better cartoons**: `film3b.mp4` on the shelf goes before `film3.mp4`. The first version stays and steps in without it.
- `pauseit` (stop the film on the line) is in `tales.js` but not in the schedule: the check for visible marbles holds it back, rightly. It needs a closer camera first.
- **No filler.** A story is filmed only when that day's recordings really tell it. If none does, the place stays empty on purpose (`none.txt`), which is not an alarm.
- **Checks before every upload**: size, sound, length, no black or frozen picture, not like an earlier film, not the same race twice, every time in the game's own records, the right winner, every spoken line heard back word for word, marbles visible.
- **The report** comes every 14 days: views after a day, how many stayed past the first seconds, how much they watched (over 100% means again), shares, comments, subscribers, visits to the game. From the fourth full day it compares the two added places (11 AM, 10 PM) with the first three.
- YouTube's daily limit for programs allows at least six uploads at its old, dearer price. Five fit, one of each day's retries included.
- Everything is filmed shortly after midnight and handed to YouTube with its exact minute. Four later runs fill gaps, check that each video really is public, and raise the alarm (a failed run sends an email, and an issue is opened) if not.
- Each video is checked first: size, length, sound, black or frozen pictures, not the same video or race twice, never a scripted race or robot footage.
- What was published is in `published.json` on the **`analytics`** branch. A place is written down there before its upload starts, so it is never uploaded twice, even after a crash.
- **The private shelf** is a storage bucket called `shelf` in Supabase, not public. It holds films made ahead (`film1.mp4`...), their titles (`films.json`) and the reports. Films, titles and stories that aren't out yet never go in this repository.
- Every 14 days a report goes on the shelf, and an issue says it's there. The address under each video carries its day and place (`?v=1228m`), which the game counts as `vid_1228m`.
- While the schedule runs, the two workflows below rest, so the old formats don't come back by themselves.
- **The owner's download page** is `dailymarble.net/videos.html`: the videos of the day without any app's watermark, each with words for TikTok and Instagram (`social.py page`). Cartoons appear there once they are public. `retention.py --auto` (inside YouTube stats) keeps the last two to seven days of videos there: the free storage is 1 GB. Captions, stats and cups are never removed.
- To rehearse with yesterday's real races, uploading nothing: Actions, Publisher, Run workflow.

## Only when the schedule is off
| Goes public (New York) | Slot | What |
|---|---|---|
| 7:00 AM | am | Pick a Color with yesterday's real runs |
| 9:00 AM | recap | Every race from yesterday, with the AI narrator |
| as soon as it's made, about 1 PM | noon | Picked by the planner |
| 4:00 PM | pm | Picked by the planner |
| 6:00 PM | story | `crown` or `glowup`, only when yesterday had that story |
| as soon as it's made, about 9 PM | eve | A colour race |

- GitHub often starts jobs 10 to 60 minutes late, and a video takes about 40 minutes to make.
- `youtube.py` uploads each one with a scheduled time. If that time has nearly passed, it goes public straight away. It keeps a list of what it posted, so running it again never posts twice.
- `ytstats.py` reads view counts every six hours and saves them on the **`analytics`** branch. `plan.py` uses them to choose the noon and 4 PM formats, while still trying new ones.
- Manual tools in GitHub → Actions: Creative video (choose the slot and format, or `preview` to make one without posting), Video sheets, YouTube check, YouTube repost.

## TikTok and Instagram Reels
`tools/daily-video/social.py` sends the three videos of the first plan to both, through Buffer (free plan), each with its own words, hashtags and times. The owner posts there by hand for now (December 2026), so this is switched off and kept for later. It runs inside the publisher and does nothing until the owner has approved it: `"social": {"status": "on"}` in `data/schedule.json`, with the names of the only two accounts it may ever post to. Any other account in Buffer is refused. Never post there in any other way.

- Times (New York): TikTok 9 AM, 4 PM, 8 PM. Instagram 11 AM, 5 PM, 9 PM.
- What was sent is in `social.json` on the `analytics` branch. The films wait on the private shelf and are removed once they are out on both.
- Videos from outside the schedule are still shown on `dailymarble.net/videos.html`, to post by hand.

## The files (`tools/daily-video/`)
| File | What |
|---|---|
| `viral.js` | All the short formats. The comment at the top lists each one and its settings |
| `render.js` | The narrated nightly recap |
| `countries.js` | The country knockout. An animation: retired, never published |
| `voice.js`, `say.py` | Narrator voices (Kokoro, free) |
| `music.py`, `music2.py`, `track.py`, `music/` | Our own music. Only add tracks we're allowed to use |
| `sfx.py` | Sounds, for real events only |
| `names.js` | Cleans up player names before they appear in a video. Keep every name going through it |
| `fastdraw.js` | Draws only the frames that get filmed |
| `botruns.js`, `chase.js`, `clips.js` | Practice runs and the older formats |
| `youtube.py`, `ytstats.py`, `plan.py`, `upload.py`, `upload_creative.py`, `sheets.py` | Posting, learning, choosing, saving, contact sheets |
| `data/devlog.json` | One line per day for the devlog format. Add a line when something new goes live |

## Rules for the content
See the Videos part of `DECISIONS.md`. Don't write view counts, results or plans in this repository.

## The new films: `reel.js`
`tools/daily-video/studio/reel.js KIND` makes one film (1080x1920, 60 pictures a second): real runs, a story, voices, cut, cameras, film, sound. `--plan` stops before filming, `DRY=0.6` makes stills only, `SHOTS=a,b` films only those shots and `--join` puts the film together again.

| File | What |
|---|---|
| `tales.js` | The stories. Each looks for something that really happened and returns nothing if it didn't. New formats go here |
| `stage.js` | The set: gives filmed marbles what the game gives the player's marble (sun and contact shadow, grooves in the snow, powder), and smooths the 10-a-second recordings to 60 |
| `rigs.js` | Cameras. A shot is described, tried from many sides, and tested with trial pictures: how much of each marble can really be seen? |
| `reelui.js`, `reel.css` | Everything written on the picture |
| `voices2.py` | The commentators (Chatterbox Turbo, MIT, on our own machine, free). Three hosts (leo, max, mia), each with four acting samples in `hosts/`: hype, fun, tense, dry. A line names its mood. Several takes a line, a speech recogniser picks the one with the right words and gives the time of each word for the subtitles |
| `mix2.py` | Sound: one of the game's songs, its drop on the turning point of the story, cuts on its beat. No rolling hum, no wind |

- **How a film is told**: the strange thing in the first second, one question, the answer at the end, 15 to 30 seconds. The end card stands under two seconds, over a shot that runs into the first picture, so the film goes round.
- **Exact times are shown, not read.** The hosts react; at most a small round number is spoken. Every key line has about five versions, so a kind of film doesn't repeat itself within two weeks.
- **Waiting is shortened, never hidden**: the picture says how many times faster it runs, and the clock keeps the real time.
- **What nobody drove says so**: `perfect` carries a green "real run" on every recording and a dashed "nobody drove this" on the added-up time, with the date and, for the same day, the hour.
- **Honest**: only recordings of real races can be loaded. Marbles lying on each other are drawn side by side, and runs may be lined up at the same gate (the film says so); nobody's time or way is changed.
- **It never touches the website**: the page is changed in memory only, by one line (`MARK` in `reel.js`). If the game page changes so that this line has no place, the film stops with a clear message.
