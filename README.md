# Daily Marble

A daily 3D marble racing game for phones and computers: a new track every day, a live leaderboard, ghosts, hidden shortcuts,
coins, cosmetics (marbles, contrails, Pixel Studio), achievements and seasonal drops. Live at https://dailymarble.net.

- `game/index.html`: the game (one file, three.js). `python3 build.py` builds `site/`.
- `site/`: the website, published by GitHub Pages whenever it changes on `main`.
- `supabase/`: the database and the Stripe payment functions.
- `tools/`: the video makers, the morning reminder and the tests.
- `.github/workflows/`: everything that runs by itself.

**Working on it? Start with `CLAUDE.md`.** The details are in `docs/`.

## Credits
- Narrator voice: Kokoro-82M text-to-speech (Apache 2.0), run with kokoro-onnx (MIT).
