# Videos

Everything runs on GitHub Actions. Nobody's computer needs to be on.

## The schedule: three a day
`data/schedule.json` is the owner's: status `on` is their approval, and it goes on until they say stop (no `days`). The first two weeks (from December 28 2026) are fixed. After that the evenings learn from views after a day: 7 PM against 9 PM, and cartoons against The Couch. A side needs six videos before it counts, a film number is never shown twice, and films come from the shelf in order. Before every upload the winner is checked too: the color the voice names must have the fastest time, by the margin shown, and every time must be in the game's own records. `.github/workflows/publisher.yml` does the rest, with `tools/daily-video/publisher.py`:

| New York | What | If it can't be made |
|---|---|---|
| 8:00 AM | Pick a Color with real runs from the day before | a photo finish |
| 3:00 PM | A comeback or a photo finish from real runs | a finish, or a race from inside the marble |
| 7:00 PM | A film from the private shelf, or The Couch (a real race on top) | The Couch, or a photo finish |

- Everything is filmed shortly after midnight and handed to YouTube with its exact minute. Four later runs fill gaps, check that each video really is public, and raise the alarm (a failed run sends an email, and an issue is opened) if not.
- Each video is checked first: size, length, sound, black or frozen pictures, not the same video or race twice, never a scripted race or robot footage.
- What was published is in `published.json` on the **`analytics`** branch. A place is written down there before its upload starts, so it is never uploaded twice, even after a crash.
- **The private shelf** is a storage bucket called `shelf` in Supabase, not public. It holds films made ahead (`film1.mp4`...), their titles (`films.json`) and the reports. Films, titles and stories that aren't out yet never go in this repository.
- Every seven days a report goes on the shelf, and an issue says it's there. The address under each video carries its day and place (`?v=1228m`), which the game counts as `vid_1228m`.
- While the schedule runs, the two workflows below rest, so the old formats don't come back by themselves.
- **The owner's download page** is `dailymarble.net/videos.html`: the three videos of the day without any app's watermark, each with words for TikTok and Instagram (`social.py page`). Cartoons appear there once they are public. `retention.py --auto` (inside YouTube stats) keeps the last two to seven days of videos there: the free storage is 1 GB. Captions, stats and cups are never removed.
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
`tools/daily-video/social.py` sends the same three checked videos to both, through Buffer (free plan), each with its own words, hashtags and times. The owner posts there by hand for now (December 2026), so this is switched off and kept for later. It runs inside the publisher and does nothing until the owner has approved it: `"social": {"status": "on"}` in `data/schedule.json`, with the names of the only two accounts it may ever post to. Any other account in Buffer is refused. Never post there in any other way.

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
