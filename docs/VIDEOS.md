# Videos

Everything runs on GitHub Actions. Nobody's computer needs to be on.

## The schedule: three a day
`data/schedule.json` is the owner's: status `on` and a start date are one approval for the whole period. `.github/workflows/publisher.yml` does the rest, with `tools/daily-video/publisher.py`:

| New York | What | If it can't be made |
|---|---|---|
| 8:00 AM | Pick a Color with real runs from the day before | the other version of it |
| 3:00 PM | A comeback or a photo finish from real runs | a finish, or a race from inside the marble |
| 7:00 PM | A film from the private shelf, or The Couch (a real race on top) | The Couch, or every real run at once |

- Everything is filmed shortly after midnight and handed to YouTube with its exact minute. Four later runs fill gaps, check that each video really is public, and raise the alarm (a failed run sends an email, and an issue is opened) if not.
- Each video is checked first: size, length, sound, black or frozen pictures, not the same video or race twice, never a scripted race or robot footage.
- What was published is in `published.json` on the **`analytics`** branch. A place is written down there before its upload starts, so it is never uploaded twice, even after a crash.
- **The private shelf** is a storage bucket called `shelf` in Supabase, not public. It holds films made ahead (`film1.mp4`...), their titles (`films.json`) and the reports. Films, titles and stories that aren't out yet never go in this repository.
- Every seven days a report goes on the shelf, and an issue says it's there. The address under each video carries its day and place (`?v=1228m`), which the game counts as `vid_1228m`.
- While the schedule runs, the two workflows below rest. Outside it, this one does nothing.
- To rehearse with yesterday's real races, uploading nothing: Actions, Publisher, Run workflow.

## Outside the schedule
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

## TikTok: by hand
The videos are also saved to storage and shown on `dailymarble.net/videos.html`. The owner posts them. **Never post to TikTok automatically.**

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
