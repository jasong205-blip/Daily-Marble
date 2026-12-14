/* Nightly highlight video: "every Daily Marble race from yesterday".
   Reads yesterday's top runs and their ghosts from Supabase, races them all at once in the real
   game with a high camera, adds the title card, timer, name tags and Top 5 cards, then writes
   out/daily.mp4 (1080x1920, 30 fps, with lo-fi music) and out/daily.json (date, caption, counts).

   Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_DOMAIN (e.g. dailymarble.gg)
   Run: npm i playwright@1 @supabase/supabase-js@2 && npx playwright install chromium && node tools/daily-video/render.js */
const { chromium } = require('playwright');
let createClient; try { ({ createClient } = require('@supabase/supabase-js')) } catch (e) { }
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });
const nyDate = (off) => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); d.setDate(d.getDate() + off); return d };
const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const DAY = process.env.DAY || key(nyDate(-1));
const DOMAIN = (process.env.SITE_DOMAIN || 'dailymarble').toUpperCase();
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3) };

(async () => {
  let sum, rows;
  if (process.env.FAKE_GHOSTS) { /* local testing: {summary, rows} from a JSON file */ ({ summary: sum, rows } = JSON.parse(fs.readFileSync(process.env.FAKE_GHOSTS, 'utf8'))) }
  else { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const a = await sb.rpc('get_day_summary', { p_day: DAY }), c = await sb.rpc('get_top_ghosts', { p_day: DAY, p_limit: 100 });
    if (a.error || c.error) throw a.error || c.error; sum = a.data; rows = c.data }
  const G = (rows || []).filter(r => r.ghost && Array.isArray(r.ghost.d) && r.ghost.d.length >= 30).map((r, i) => ({
    d: r.ghost.d, rate: 10, t: (r.ghost.d.length / 3 - 1) / 10, skin: r.skin || 'silver', name: (r.name || 'Racer').slice(0, 16), real: r.best_t }));
  if (G.length < 3) { console.log('Not enough runs for a video on', DAY); fs.writeFileSync(path.join(OUT, 'daily.json'), JSON.stringify({ date: DAY, skip: true })); return }
  G.sort((a, b) => a.real - b.real);
  G.slice(0, 5).forEach((g, i) => g.tag = g.name + ' #' + (i + 1));
  const races = sum.attempts | 0, racers = sum.racers | 0;
  const dateLabel = new Date(DAY + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();

  const css = `#tops,#hud,#done,#menu,#touch,#count{display:none!important}
#tt{position:fixed;inset:0;pointer-events:none;z-index:50;font-family:Archivo,Arial,sans-serif;color:#fff}
#tTitle{position:absolute;left:22px;right:80px;top:140px;display:grid;gap:6px;justify-items:start}
#tTitle b{background:#111;font:400 30px/1.05 Anton,Impact,sans-serif;padding:8px 12px;text-transform:uppercase}#tTitle span{background:#111;font:800 18px Archivo,Arial;padding:4px 12px}
#tTimer{position:absolute;left:0;right:0;top:118px;text-align:center;font:700 46px "JetBrains Mono",monospace;text-shadow:0 2px 0 rgba(0,0,0,.35),0 0 14px rgba(0,0,0,.25)}
#wm{position:absolute;right:74px;top:63%;text-align:right;font:900 19px/1.15 Archivo,Arial;text-shadow:0 2px 6px rgba(0,0,0,.45)}
#top5{position:absolute;left:18px;right:18px;top:96px;display:none}#top5 .h{display:inline-block;background:#111;font:400 17px Anton,Impact;letter-spacing:.06em;padding:3px 9px;margin-bottom:5px}
#cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}.cd{background:#111;border:2px solid #222;text-align:center;padding:0 0 6px;opacity:0}.cd.on{opacity:1}
.cd .im{height:64px;display:grid;place-items:center;background:linear-gradient(180deg,#2a3a8a,#1b2350)}.cd .ball{width:46px;height:46px;border-radius:50%;display:block}
.cd b{display:block;font:900 14px/1.1 Archivo,Arial;margin-top:6px;padding:0 3px;overflow:hidden;white-space:nowrap}.cd span{display:block;font:900 12px Archivo,Arial}.cd i{display:block;font:700 12px monospace;font-style:normal}
.cd:first-child{border-color:#f2b705}.cd:first-child .im{background:linear-gradient(180deg,#f2b705,#ff8a1a)}`;

  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.addInitScript(() => { let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt;
    window.__adv = ms => { vt += ms; const fs = q.splice(0); for (const f of fs) f(vt) }; try { localStorage.setItem('dm-mus', 'false') } catch (e) { } });
  if (process.env.LOCAL_THREE) { /* offline testing */ await p.route(/cdnjs/, r => r.fulfill({ body: fs.readFileSync(process.env.LOCAL_THREE), contentType: 'application/javascript' })); await p.route(/jsdelivr|fonts\.g/, r => r.fulfill({ body: '', contentType: 'text/plain' })) }
  await p.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.DM_SUPABASE=null;' }));
  await p.goto('file://' + path.join(ROOT, 'site', 'index.html'));
  for (let i = 0; i < 60; i++) { await p.evaluate(() => window.__adv(33.33)); await p.waitForTimeout(40) }
  /* show the map for that day */
  const off = Math.round((new Date(key(nyDate(0)) + 'T12:00:00') - new Date(DAY + 'T12:00:00')) / 864e5);
  if (off) { await p.evaluate(o => window.__dm.setDay(-o), off); for (let i = 0; i < 90; i++) { await p.evaluate(() => window.__adv(33.33)); await p.waitForTimeout(30) } }
  await p.addStyleTag({ content: css });
  await p.evaluate(([top, races, dateLabel, dom]) => { const d = document.createElement('div'); d.id = 'tt';
    d.innerHTML = `<div id="tTitle"><b>Every Daily Marble race<br>from yesterday</b><span>${races.toLocaleString()} races started</span></div><div id="tTimer">0:00.000</div>
    <div id="top5"><div class="h">TOP 5</div><div id="cards">${top.map((g, i) => `<div class="cd"><div class="im"><i class="ball" style="${window.__dm.thumb(g.skin)}"></i></div><b></b><span>#${i + 1}</span><i>${g.tt}</i></div>`).join('')}</div></div>
    <div id="wm">${dateLabel}<br>${dom}</div>`; document.body.append(d);
    [...d.querySelectorAll('.cd b')].forEach((el, i) => el.textContent = top[i].name) },
    [G.slice(0, 5).map(g => ({ skin: g.skin, name: g.name, tt: fmt(g.real) })), races, dateLabel, DOMAIN]);
  await p.evaluate(g => window.__dm.broadcast(g), G);

  const tmp = path.join(OUT, 'race.part.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '23', '-maxrate', '6M', '-bufsize', '12M', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', tmp]);
  ff.stderr.pipe(process.stderr);
  const lead = G[0].t; let f = 0, fifth = -1;
  const lastTop = Math.min(5, G.length) - 1;
  while (true) {
    await p.evaluate(() => window.__adv(33.333));
    const st = await p.evaluate(() => { const s = window.__dm.bc(); return { t: s.t, done: s.done.slice(0, 5) } });
    const T = Math.max(0, st.t), on = st.done.some(x => x);
    await p.evaluate(([txt, done, on, showTitle]) => { document.getElementById('tTimer').textContent = txt; document.getElementById('tTimer').style.visibility = (on || showTitle) ? 'hidden' : 'visible';
      document.getElementById('top5').style.display = on ? 'block' : 'none'; document.getElementById('tTitle').style.display = showTitle ? 'grid' : 'none';
      document.querySelectorAll('.cd').forEach((c, i) => c.classList.toggle('on', !!done[i])) }, [fmt(Math.min(T, lead)), st.done, on, f < 105]);
    ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 90 }));
    f++; if (f % 150 === 0) console.log('frame', f, T.toFixed(1));
    if (st.done[lastTop] && fifth < 0) fifth = f;
    if ((fifth >= 0 && f - fifth >= 75) || f > 30 * 150 || f >= (+process.env.MAX_FRAMES || 1e9)) break;
    if (process.env.SHOTS && [5, 120].includes(f)) fs.writeFileSync(path.join(OUT, 'shot' + f + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 80 }));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close();

  const wav = path.join(OUT, 'music.wav'), dur = f / 30;
  execFileSync('python3', [path.join(__dirname, 'music.py'), wav]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
    '-af', `afade=t=out:st=${Math.max(0, dur - 2.2).toFixed(2)}:d=2.2`, '-shortest', '-movflags', '+faststart', path.join(OUT, 'daily.mp4')]);
  const w = G[0];
  const caption = `Out of ${races.toLocaleString()} races, this was the top ${Math.min(100, G.length)}. ${w.name} took the top spot with ${fmt(w.real)}! Daily Marble is a daily marble racing game you can play on your phone or computer, with a new map every day. Today's map is live now! #dailymarble #marble #racing #game #dailygame`;
  fs.writeFileSync(path.join(OUT, 'daily.json'), JSON.stringify({ date: DAY, races, racers, winner: w.name, time: fmt(w.real), caption }, null, 2));
  console.log('done', DAY, f, 'frames');
})().catch(e => { console.error(e); process.exit(1) });
