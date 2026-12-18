# Daily Marble
A daily 3D marble racing game for phones and computers: a new seeded track every day, a live leaderboard,
ghosts, hidden shortcuts and coins, cosmetics (marbles, contrails, Pixel Studio), achievements and seasonal drops.

- `game/index.html`: the game (single file, three.js). `python3 build.py` builds `site/`.
- `seo.py`: everything search engines read: the home page title, description and structured data, the in-game About panel, the landing pages (`/how-to-play/`, `/daily-racing-game/`, `/marble-racing-game/`, `/marble-run-game/`, `/games-like-wordle/`, `/games-like-swervle/`), `robots.txt`, `sitemap.xml` and `404.html`. If a game rule changes (reset time, coins, controls), update the text there too.
- `site/vendor/`: three.js r128 and supabase-js 2.45.4, self-hosted so the game doesn't depend on a third-party CDN.
- `site/img/`: real in-game screenshots used on the landing pages.
- `site/`: the website Netlify publishes (game, terms, privacy, refunds, `config.js`).
- `supabase/`: database schema, price list, storage bucket, and the Stripe edge functions.
- `tools/daily-video/`: the nightly "every race from yesterday" video renderer.
- `.github/workflows/daily-video.yml`: runs the renderer every night.

See **SETUP.md** for going live.

## Credits
- Narrator voice in the nightly talking video: Kokoro-82M text-to-speech (Apache 2.0), run with kokoro-onnx (MIT).
