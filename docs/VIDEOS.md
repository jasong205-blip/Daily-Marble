# Videos

Everything runs on GitHub Actions. Nobody's computer needs to be on.

## YouTube: automatic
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
