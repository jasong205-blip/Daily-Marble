# Daily Marble
A daily 3D marble racing game for phones and computers: a new seeded track every day, a live leaderboard,
ghosts, hidden shortcuts and coins, cosmetics (marbles, contrails, Pixel Studio), achievements and seasonal drops.

- `game/index.html`: the game (single file, three.js). `python3 build.py` builds `site/`.
- `site/`: the website Netlify publishes (game, terms, privacy, refunds, `config.js`).
- `supabase/`: database schema, price list, storage bucket, and the Stripe edge functions.
- `tools/daily-video/`: the nightly "every race from yesterday" video renderer.
- `.github/workflows/daily-video.yml`: runs the renderer every night.

See **SETUP.md** for going live.

## Credits
- Narrator voice in the nightly talking video: Kokoro-82M text-to-speech (Apache 2.0), run with kokoro-onnx (MIT).
