/* Nightly SATISFYING video (Swervle-style "Top 100", no talking).
   Yesterday's top runs race at once with a close chase camera behind the pack, the leader's speed and
   arrow-key inputs on screen, a crisp click every time a marble rolls through a checkpoint, a pop as each
   one finishes, and a rolling rumble that follows the leader's speed. Then Top 5 cards and "play today's map".
   Writes out/chase.mp4 and out/chase.json.  Env: same as render.js. */
const { chromium } = require('playwright');
const { clean: cleanName } = require('./names');
const scrub = o => { if (Array.isArray(o)) o.forEach(scrub); else if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k === 'name' && typeof o[k] === 'string') o[k] = cleanName(o[k]); else scrub(o[k]) } return o };
let createClient; try { ({ createClient } = require('@supabase/supabase-js')) } catch (e) { }
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });
const nyDate = (off) => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); d.setDate(d.getDate() + off); return d };
const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const DAY = process.env.DAY || key(nyDate(-1)), SITE = process.env.SITE_DOMAIN || 'dailymarble.net';
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3) };
const esc = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n2 = (n) => Number(n).toLocaleString('en-US');

(async () => {
  let sum, rows;
  if (process.env.FAKE_GHOSTS) { const j = JSON.parse(fs.readFileSync(process.env.FAKE_GHOSTS, 'utf8')); sum = j.summary; rows = j.rows }
  else { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const a = await sb.rpc('get_day_summary', { p_day: DAY }), c = await sb.rpc('get_top_ghosts', { p_day: DAY, p_limit: 100 });
    if (a.error || c.error) throw a.error || c.error; sum = a.data; rows = c.data }
  scrub(rows);
  const G = (rows || []).filter(r => r.ghost && Array.isArray(r.ghost.d) && r.ghost.d.length >= 30).map(r => ({
    d: r.ghost.d, rate: 10, t: (r.ghost.d.length / 3 - 1) / 10, skin: r.skin || 'silver', name: (r.name || 'Racer').slice(0, 16), real: r.best_t }));
  if (G.length < 2) { console.log('skip chase', DAY); fs.writeFileSync(path.join(OUT, 'chase.json'), JSON.stringify({ mode: 'chase', date: DAY, skip: 'not enough runs' })); return }
  G.sort((a, b) => a.real - b.real);
  G.slice(0, 5).forEach((g, i) => g.tag = g.name + ' #' + (i + 1));
  const races = (sum && sum.attempts) | 0, N = Math.min(100, G.length), W = G[0];
  const dateLabel = new Date(DAY + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();

  const css = `#tops,#hud,#done,#menu,#intro,#ctlTip,#touch,#count,.panel{display:none!important}
/* only the 3D scene and this video's own overlay: no website banners, notices or buttons ever */body>*:not(#c):not(#ov):not(#tt):not(#v){display:none!important}
#ov{position:fixed;inset:0;pointer-events:none;z-index:50;font-family:Archivo,Arial,sans-serif;color:#fff}
#ti{position:absolute;left:22px;top:110px;display:grid;gap:5px;justify-items:start}#ti b{background:#111;font:400 30px/1.05 Anton,Impact;padding:7px 12px;text-transform:uppercase}#ti span{background:#111;font:800 16px Archivo,Arial;padding:4px 12px}
#clk{position:absolute;left:0;right:0;top:118px;text-align:center;font:700 46px "JetBrains Mono",monospace;text-shadow:0 2px 0 rgba(0,0,0,.35),0 0 14px rgba(0,0,0,.25)}
#pad{position:absolute;left:22px;bottom:250px;display:grid;grid-template-columns:repeat(3,34px);grid-template-rows:34px 34px;gap:4px;padding:8px;background:rgba(20,24,32,.55);border-radius:8px}
#pad i{display:grid;place-items:center;background:rgba(255,255,255,.16);border-radius:5px;font:900 15px Arial;font-style:normal;color:rgba(255,255,255,.7)}#pad i.on{background:#3ddc84;color:#062}
#pad .u{grid-column:2}#pad .l{grid-column:1;grid-row:2}#pad .d{grid-column:2;grid-row:2}#pad .r{grid-column:3;grid-row:2}
#spd{position:absolute;right:22px;bottom:250px;width:96px;padding:8px 10px;background:rgba(20,24,32,.55);border-radius:8px;text-align:center}#spd small{display:block;font:900 9px Archivo;letter-spacing:.14em;opacity:.8}
#spd b{display:block;font:400 40px/1 Anton,Impact}#spd .bar{height:6px;background:rgba(255,255,255,.2);border-radius:3px;margin-top:6px;overflow:hidden}#spd .bar i{display:block;height:100%;background:#3ddc84;width:0}
#wm{position:absolute;right:22px;top:58%;text-align:right;font:900 17px/1.15 Archivo,Arial;text-shadow:0 2px 6px rgba(0,0,0,.45)}
#t5{position:absolute;left:18px;right:18px;top:96px;display:none}#t5 .h{display:inline-block;background:#111;font:400 17px Anton,Impact;letter-spacing:.06em;padding:3px 9px;margin-bottom:5px}
#t5 .cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}.cd{background:#111;border:2px solid #222;text-align:center;padding:0 0 6px}.cd:first-child{border-color:#f2b705}
.cd .im{height:64px;display:grid;place-items:center;background:linear-gradient(180deg,#2a3a8a,#1b2350)}.cd:first-child .im{background:linear-gradient(180deg,#f2b705,#ff8a1a)}.cd .ball{width:46px;height:46px;border-radius:50%;display:block}
.cd b{display:block;font:900 14px/1.1 Archivo,Arial;margin-top:6px;padding:0 3px;overflow:hidden;white-space:nowrap}.cd span{display:block;font:900 12px Archivo,Arial}
#end{position:absolute;left:20px;right:20px;top:330px;display:none;justify-items:center;text-align:center;gap:6px}#end b{background:#111;font:400 38px/1.05 Anton,Impact;padding:8px 14px;text-transform:uppercase}#end span{background:#111;font:800 18px Archivo,Arial;padding:5px 12px}`;

  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.addInitScript(() => { let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt;
    window.__adv = ms => { vt += ms; const fs = q.splice(0); for (const f of fs) f(vt) }; try { localStorage.setItem('dm-mus', 'false'); localStorage.setItem('dm-intro', 'true'); localStorage.setItem('dm-consent', '"all"') } catch (e) { } });
  if (process.env.LOCAL_THREE) { await p.route(/cdnjs/, r => r.fulfill({ body: fs.readFileSync(process.env.LOCAL_THREE), contentType: 'application/javascript' })); await p.route(/jsdelivr|fonts\.g/, r => r.fulfill({ body: '', contentType: 'text/plain' })) }
  await p.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.DM_SUPABASE=null;' }));
  await p.goto('file://' + path.join(ROOT, 'site', 'index.html'));
  for (let i = 0; i < 60; i++) { await p.evaluate(() => window.__adv(33.33)); await p.waitForTimeout(40) }
  const off = Math.round((new Date(key(nyDate(0)) + 'T12:00:00') - new Date(DAY + 'T12:00:00')) / 864e5);
  if (off) { await p.evaluate(o => window.__dm.setDay(-o), off); for (let i = 0; i < 90; i++) { await p.evaluate(() => window.__adv(33.33)); await p.waitForTimeout(30) } }
  await p.addStyleTag({ content: css });
  const html = `<div id="ti"><b>Daily Marble top ${N}</b><span>top ${N} runs from ${n2(races)} attempts</span></div><div id="clk"></div>
    <div id="pad"><i class="u">&#9650;</i><i class="l">&#9664;</i><i class="d">&#9660;</i><i class="r">&#9654;</i></div>
    <div id="spd"><small>SPEED</small><b id="sv">0</b><small>KM/H</small><div class="bar"><i id="sb"></i></div></div>
    <div id="t5"><div class="h">TOP 5</div><div class="cards">${G.slice(0, 5).map((g, i) => `<div class="cd"><div class="im"><i class="ball" style="__SKIN_${esc(g.skin)}__"></i></div><b>${esc(g.name)}</b><span>#${i + 1} ${fmt(g.real)}</span></div>`).join('')}</div></div>
    <div id="end"><b>Can you beat<br>${fmt(G[0].real)}?</b><span>${esc(SITE)}</span><span>new track every day</span></div>
    <div id="wm">${dateLabel}<br>${esc(SITE.toUpperCase())}</div>`;
  await p.evaluate((h) => { const d = document.createElement('div'); d.id = 'ov'; d.innerHTML = h.replace(/__SKIN_([\w-]+)__/g, (m, s) => window.__dm.thumb(s)); document.body.append(d) }, html);
  await p.evaluate(g => window.__dm.broadcast(g, { view: { focus: 1, back: 13, up: 6.5, look: 7 } }), G.slice(0, 100));

  const tmp = path.join(OUT, 'chase.part.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '23', '-maxrate', '6M', '-bufsize', '12M', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', tmp]);
  ff.stderr.pipe(process.stderr);
  const FPS = 30, track = [];  /* per frame: speed, checkpoint clicks, finishes, input lights */
  let f = 0, leadAt = -1, lastEv = 0, lastFin = 0, spS = 0, prevSp = 0;
  /* a few different shots: whole-map aerial, a wide one, then back behind the leader */
  const CH = { mode: null, back: 13, up: 6.5, look: 7 }, shots = [[11, { mode: 'map' }], [14.5, CH], [21, { mode: null, back: 30, up: 19, look: 12 }], [25, CH]];
  while (true) {
    await p.evaluate(() => window.__adv(33.333));
    while (shots.length && f / FPS >= shots[0][0]) { const v = shots.shift()[1]; await p.evaluate(v => window.__dm.bcView(v), v) }
    const st = await p.evaluate(() => window.__dm.bc());
    const T = Math.max(0, st.t), racing = st.t > 0 && !st.done[0];
    spS += ((racing ? st.ls : 0) - spS) * 0.25;  /* smoothed leader speed, m/s */
    const kmh = Math.round(spS * 3.6), acc = (spS - prevSp) * FPS; prevSp = spS;
    const keys = { u: racing && acc > -3, d: racing && acc < -6, l: racing && st.lt > 0.35, r: racing && st.lt < -0.35 };
    track.push({ v: spS, ev: st.ev - lastEv, fin: st.fin - lastFin, go: st.t > 0 && f > 0 && track.length && track[track.length - 1].t <= 0, t: st.t }); lastEv = st.ev; lastFin = st.fin;
    if (st.done[0] && leadAt < 0) leadAt = f;
    const since = leadAt >= 0 ? (f - leadAt) / FPS : -1;
    await p.evaluate(([clk, kmh, keys, showTitle, t5, end]) => { const $ = id => document.getElementById(id);
      $('clk').textContent = clk; $('clk').style.visibility = (showTitle || t5 || end) ? 'hidden' : 'visible'; $('ti').style.display = showTitle ? 'grid' : 'none';
      $('sv').textContent = kmh; $('sb').style.width = Math.min(100, kmh / 1.4) + '%';
      for (const k of ['u', 'd', 'l', 'r']) document.querySelector('#pad .' + k).classList.toggle('on', !!keys[k]);
      $('t5').style.display = t5 ? 'block' : 'none'; $('end').style.display = end ? 'grid' : 'none'; $('pad').style.opacity = $('spd').style.opacity = (t5 || end) ? 0 : 1 },
      [fmt(Math.min(T, W.t)), kmh, keys, f < 75, since >= 0 && since < 4.5, since >= 4.5]);
    ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 90 }));
    f++; if (f % 150 === 0) console.log('chase frame', f, T.toFixed(1));
    if (process.env.SHOTS && [60, 300, 600].includes(f)) fs.writeFileSync(path.join(OUT, 'chase-shot' + f + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 80 }));
    if ((since >= 7.5) || f > FPS * 120 || f >= (+process.env.MAX_FRAMES || 1e9)) break;
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close();

  /* ---------- sound: rumble that follows the leader's speed, a click per checkpoint pass, a pop per finish ---------- */
  const ev = path.join(OUT, 'chase-events.json'), wav = path.join(OUT, 'chase.wav');
  fs.writeFileSync(ev, JSON.stringify(track));
  execFileSync('python3', [path.join(__dirname, 'sfx.py'), ev, wav]);
  const mus = path.join(OUT, 'chase-music.wav'); execFileSync('python3', [path.join(__dirname, 'music.py'), mus, String(Math.ceil(f / FPS + 1))]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', wav, '-i', mus, '-filter_complex', `[1:a]volume=1.0[s];[2:a]volume=0.35[m];[s][m]amix=inputs=2:normalize=0:duration=first,afade=t=out:st=${Math.max(0, f / FPS - 1.2).toFixed(2)}:d=1.2[a]`,
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', path.join(OUT, 'chase.mp4')]);
  fs.unlinkSync(tmp);
  const caption = `Daily Marble top ${N}: the best ${N} runs from ${n2(races)} attempts yesterday, all at once. ${W.name} took it with ${fmt(W.real)}. New track every day, free on phone or computer. #dailymarble #marblerace #satisfying #asmr #gaming`;
  fs.writeFileSync(path.join(OUT, 'chase.json'), JSON.stringify({ mode: 'chase', date: DAY, title: `Top ${N} (game sounds, no voice)`, caption }, null, 2));
  console.log('done chase', f, 'frames');
})().catch(e => { console.error(e); process.exit(1) });
