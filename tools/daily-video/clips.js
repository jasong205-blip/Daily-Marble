/* The two other daily TikToks, next to the recap that render.js makes.
   MODE=feature: a different story about yesterday's race each day of the week
     Sun/Thu "Winner's run": close follow cam on yesterday's #1
     Mon/Fri "Photo finish": #1 vs #2 head to head
     Tue/Sat "The podium": the top 3
     Wed     "Top 10 showdown": yesterday's top 10 racing at once, every name tagged
   MODE=teaser: a drone flyover of TODAY's brand new track ("new track just dropped").
   Writes out/<mode>.mp4 and out/<mode>.json (title + caption). 1080x1920, 30 fps, lo-fi music.
   Env: same as render.js (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_DOMAIN, DAY, FAKE_GHOSTS, LOCAL_THREE, MAX_FRAMES, SHOTS) */
const { chromium } = require('playwright');
const { clean: cleanName } = require('./names');
const scrub = o => { if (Array.isArray(o)) o.forEach(scrub); else if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k === 'name' && typeof o[k] === 'string') o[k] = cleanName(o[k]); else scrub(o[k]) } return o };
let createClient; try { ({ createClient } = require('@supabase/supabase-js')) } catch (e) { }
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'out'), OUTN = process.env.MODE || 'original';
/* MODE=original (the daily slot): Sun winner's run, Mon new-track reveal, Tue photo finish, Wed podium, Thu winner's run, Fri new-track reveal, Sat photo finish */
fs.mkdirSync(OUT, { recursive: true });
const nyDate = (off) => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); d.setDate(d.getDate() + off); return d };
const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const DAY = process.env.DAY || key(nyDate(-1));                       /* the race day being shown */
const PLAN = process.env.FORMAT || ['winner', 'teaser', 'duel', 'podium', 'winner', 'teaser', 'duel'][new Date(DAY + 'T12:00:00').getDay()];
const MODE = OUTN === 'original' ? (PLAN === 'teaser' ? 'teaser' : 'feature') : OUTN;
const NEXT = (() => { const d = new Date(DAY + 'T12:00:00'); d.setDate(d.getDate() + 1); return key(d) })();  /* the new track for the teaser */
const SITE = (process.env.SITE_DOMAIN || 'dailymarble.net');
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3) };
const esc = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const skip = (why) => { console.log('skip', MODE, why); fs.writeFileSync(path.join(OUT, OUTN + '.json'), JSON.stringify({ mode: OUTN, date: DAY, skip: why })); process.exit(0) };

(async () => {
  /* ---------- who raced ---------- */
  let G = [];
  if (MODE === 'feature') {
    let rows;
    if (process.env.FAKE_GHOSTS) rows = JSON.parse(fs.readFileSync(process.env.FAKE_GHOSTS, 'utf8')).rows;
    else { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const c = await sb.rpc('get_top_ghosts', { p_day: DAY, p_limit: 100 }); if (c.error) throw c.error; rows = c.data }
    scrub(rows);
    G = (rows || []).filter(r => r.ghost && Array.isArray(r.ghost.d) && r.ghost.d.length >= 30).map(r => ({
      d: r.ghost.d, rate: 10, t: (r.ghost.d.length / 3 - 1) / 10, skin: r.skin || 'silver', name: (r.name || 'Racer').slice(0, 16), real: r.best_t }));
    G.sort((a, b) => a.real - b.real);
    if (G.length < 1) skip('no runs');
  }
  const dow = new Date(DAY + 'T12:00:00').getDay();
  let fmtName = OUTN === 'original' ? PLAN : ['winner', 'duel', 'podium', 'top10', 'winner', 'duel', 'podium'][dow];
  if (fmtName === 'podium' && G.length < 3) fmtName = G.length >= 2 ? 'duel' : 'winner';
  if (fmtName === 'top10' && G.length < 4) fmtName = G.length >= 3 ? 'podium' : G.length >= 2 ? 'duel' : 'winner';
  if (fmtName === 'duel' && G.length < 2) fmtName = 'winner';

  /* ---------- open the game in a headless browser with a virtual clock ---------- */
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.addInitScript(() => { let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt;
    window.__adv = ms => { vt += ms; const fs = q.splice(0); for (const f of fs) f(vt) };
    try { localStorage.setItem('dm-mus', 'false'); localStorage.setItem('dm-intro', 'true'); localStorage.setItem('dm-consent', '"all"'); localStorage.setItem('dm-qual', '"high"') } catch (e) { } });
  if (process.env.LOCAL_THREE) { await p.route(/cdnjs/, r => r.fulfill({ body: fs.readFileSync(process.env.LOCAL_THREE), contentType: 'application/javascript' })); await p.route(/jsdelivr|fonts\.g/, r => r.fulfill({ body: '', contentType: 'text/plain' })) }
  await p.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.DM_SUPABASE=null;' }));
  await p.goto('file://' + path.join(ROOT, 'site', 'index.html'));
  const tick = async (n, wait = 30) => { for (let i = 0; i < n; i++) { await p.evaluate(() => window.__adv(33.33)); await p.waitForTimeout(wait) } };
  await tick(60, 40);
  const showDay = MODE === 'teaser' ? NEXT : DAY;
  const off = Math.round((new Date(key(nyDate(0)) + 'T12:00:00') - new Date(showDay + 'T12:00:00')) / 864e5);
  if (off) { await p.evaluate(o => window.__dm.setDay(-o), off); await tick(90) }
  const trk = await p.evaluate(() => window.__dm.track());

  /* ---------- overlay ---------- */
  await p.addStyleTag({ content: `#tops,#hud,#done,#menu,#intro,#touch,#count,#ctlTip,.panel{display:none!important}
/* only the 3D scene and this video's own overlay: no website banners, notices or buttons ever */body>*:not(#c):not(#ov):not(#tt):not(#v){display:none!important}
#ov{position:fixed;inset:0;pointer-events:none;z-index:50;font-family:Archivo,Arial,sans-serif;color:#fff}
.bar{position:absolute;left:22px;right:22px;display:grid;gap:6px;justify-items:start;transition:opacity .2s}
.bar b{background:#111;font:400 34px/1.05 Anton,Impact,sans-serif;padding:8px 12px;text-transform:uppercase}.bar span{background:#111;font:800 18px Archivo,Arial;padding:5px 12px}
.bar em{background:#ffd23f;color:#111;font:900 18px Archivo,Arial;font-style:normal;padding:5px 12px}
#top{top:130px}#end{top:300px;justify-items:center;left:20px;right:20px;text-align:center}#end b{font-size:40px}
#clock{position:absolute;left:0;right:0;top:118px;text-align:center;font:700 46px "JetBrains Mono",monospace;text-shadow:0 2px 0 rgba(0,0,0,.35),0 0 14px rgba(0,0,0,.25)}
#wm{position:absolute;right:74px;top:63%;text-align:right;font:900 19px/1.15 Archivo,Arial;text-shadow:0 2px 6px rgba(0,0,0,.45)}` });

  const dateLabel = new Date(DAY + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
  let top = '', end = '', title = '', caption = '', list = [], view = null;
  const W = G[0], L = G[G.length - 1];
  if (MODE === 'teaser') {
    title = 'New track just dropped';
    top = `<b>New track<br>just dropped</b><span>Map #${trk.map} &middot; ${esc(trk.name)}</span><span>${trk.km} km &middot; ${trk.cps} checkpoints${trk.shortcuts ? ' &middot; ' + trk.shortcuts + ' hidden shortcuts' : ''}</span>`;
    end = `<b>Can you find<br>the shortcuts?</b><em>Race it free today</em><span>${esc(SITE)}</span>`;
    caption = `Today's Daily Marble track is live: ${trk.name}, ${trk.km} km with ${trk.cps} checkpoints${trk.shortcuts ? ' and ' + trk.shortcuts + ' hidden shortcuts' : ''}. Everyone races the same track today. Free on your phone or computer, link in bio. #dailymarble #marblerace #marblerun #satisfying #gaming`;
  } else if (fmtName === 'winner') {
    list = [Object.assign({}, W, { tag: W.name + ' #1' })]; view = { focus: 1, back: 11, up: 5, look: 7 };
    title = "Yesterday's winning run";
    top = `<b>Yesterday's<br>winning run</b><span>${esc(W.name)} &middot; ${fmt(W.real)}</span>`;
    end = `<b>Can you beat<br>${esc(W.name)}?</b><em>New track every day</em><span>${esc(SITE)}</span>`;
    caption = `${W.name} won yesterday's Daily Marble race in ${fmt(W.real)}. Here's the full winning run. Think you can beat it? A new track drops every day, free to play. #dailymarble #marblerace #satisfying #gaming`;
  } else if (fmtName === 'duel') {
    const gap = (G[1].real - W.real).toFixed(3);
    list = [Object.assign({}, W, { tag: W.name }), Object.assign({}, G[1], { tag: G[1].name })]; view = { focus: 1, back: 13, up: 6.5, look: 7 };
    title = 'Photo finish';
    top = `<b>Photo finish</b><span>${esc(W.name)} vs ${esc(G[1].name)}</span><span>won by ${gap} s</span>`;
    end = `<b>${esc(W.name)} wins<br>by ${gap} s</b><em>Your turn: new track today</em><span>${esc(SITE)}</span>`;
    caption = `${W.name} vs ${G[1].name}: yesterday's top two on Daily Marble, separated by just ${gap} seconds. Who are you picking? A new track every day, free to play. #dailymarble #marblerace #photofinish #satisfying`;
  } else if (fmtName === 'podium') {
    list = G.slice(0, 3).map((g, i) => Object.assign({}, g, { tag: g.name + ' #' + (i + 1) })); view = { focus: 1, back: 13, up: 6.5, look: 7 };
    title = "Yesterday's podium";
    top = `<b>Yesterday's<br>podium</b><span>1. ${esc(W.name)} ${fmt(W.real)}</span><span>2. ${esc(G[1].name)} ${fmt(G[1].real)}</span><span>3. ${esc(G[2].name)} ${fmt(G[2].real)}</span>`;
    end = `<b>Get your name<br>on the podium</b><em>New track every day</em><span>${esc(SITE)}</span>`;
    caption = `Yesterday's Daily Marble podium: ${W.name}, ${G[1].name} and ${G[2].name}. Want your name in tomorrow's video? A new track every day, free to play. #dailymarble #marblerace #leaderboard #satisfying`;
  } else {
    const T10 = G.slice(0, 10);
    list = T10.map((g, i) => Object.assign({}, g, { tag: g.name + ' #' + (i + 1) })); view = { focus: 1, back: 14, up: 7.5, look: 7 };
    title = 'Top 10 showdown';
    top = `<b>Yesterday's<br>top ${T10.length}</b><span>all racing at once</span><span>winner: ${esc(W.name)} ${fmt(W.real)}</span>`;
    end = `<b>Could you crack<br>the top 10?</b><em>New track every day</em><span>${esc(SITE)}</span>`;
    caption = `Yesterday's top ${T10.length} Daily Marble runs, all on the track at the same time. ${W.name} took it with ${fmt(W.real)}. Could you crack the top 10? A new track every day, free to play. #dailymarble #marblerace #satisfying #gaming`;
  }
  /* LIVE=1: the race is still going today ("today's leader so far", hours left), for the daytime creative videos */
  if (process.env.LIVE === '1' && MODE !== 'teaser') {
    const ny = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })), hrs = Math.max(1, 24 - ny.getHours() - (ny.getMinutes() > 30 ? 1 : 0));
    const f = x => x.replace(/Yesterday's/g, "Today's").replace(/yesterday's/g, "today's").replace(/winning run/g, 'fastest run so far').replace(/\bwon\b/g, 'leads').replace(/\bwins\b/g, 'leads').replace(/\btook it\b/g, 'leads');
    title = f(title); if (!/so far/.test(title)) title += ' (so far)'; top = f(top); caption = f(caption).replace(/A new track (drops )?every day/, `${hrs} hours left to take first`);
    end = `<b>${hrs} ${hrs === 1 ? 'hour' : 'hours'} left<br>to take first</b><em>Race today's track free</em><span>${esc(SITE)}</span>`;
  }
  await p.evaluate(([top, end, wm]) => { const d = document.createElement('div'); d.id = 'ov';
    d.innerHTML = `<div class="bar" id="top">${top}</div><div class="bar" id="end" style="opacity:0">${end}</div><div id="clock"></div><div id="wm">${wm}</div>`; document.body.append(d) },
    [top, end, (MODE === 'teaser' ? 'MAP #' + trk.map : dateLabel) + '<br>' + esc(SITE.toUpperCase())]);

  /* ---------- film ---------- */
  if (MODE === 'feature') await p.evaluate(([g, v]) => window.__dm.broadcast(g, { view: v }), [list, view]);
  else await p.evaluate(() => window.__dm.fly(0));
  const tmp = path.join(OUT, OUTN + '.part.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '23', '-maxrate', '6M', '-bufsize', '12M', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', tmp]);
  ff.stderr.pipe(process.stderr);
  const MAX = +process.env.MAX_FRAMES || 1e9, FLYF = 330, TITLEF = 105;
  let f = 0, doneAt = -1;
  while (true) {
    let clock = '', finished = false;
    if (MODE === 'teaser') { await p.evaluate(u => window.__dm.fly(u), Math.min(1, f / FLYF)); await p.evaluate(() => window.__adv(33.333)); finished = f >= FLYF }
    else { await p.evaluate(() => window.__adv(33.333)); const st = await p.evaluate(() => window.__dm.bc());
      clock = st.t > 0 ? fmt(Math.min(st.t, list[0].t)) : ''; finished = st.done.slice(0, list.length).every(x => x) }
    if (finished && doneAt < 0) doneAt = f;
    const showEnd = doneAt >= 0;
    await p.evaluate(([c, t, e]) => { document.getElementById('clock').textContent = c; document.getElementById('clock').style.visibility = (t || e) ? 'hidden' : 'visible';
      document.getElementById('top').style.opacity = t ? 1 : 0; document.getElementById('end').style.opacity = e ? 1 : 0 }, [clock, f < TITLEF || (MODE === 'teaser' && f < FLYF - 60), showEnd]);
    ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 90 }));
    f++; if (f % 150 === 0) console.log(MODE, 'frame', f);
    if (process.env.SHOTS && [5, 140, 300].includes(f)) fs.writeFileSync(path.join(OUT, OUTN + '-shot' + f + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 80 }));
    if ((doneAt >= 0 && f - doneAt >= 90) || f > 30 * 150 || f >= MAX) break;
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close();

  const wav = path.join(OUT, OUTN + '-music.wav'), dur = f / 30;
  execFileSync('python3', [path.join(__dirname, 'music.py'), wav]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
    '-af', `afade=t=out:st=${Math.max(0, dur - 2).toFixed(2)}:d=2`, '-shortest', '-movflags', '+faststart', path.join(OUT, OUTN + '.mp4')]);
  fs.unlinkSync(tmp);
  fs.writeFileSync(path.join(OUT, OUTN + '.json'), JSON.stringify({ mode: OUTN, format: MODE === 'teaser' ? 'teaser' : fmtName, date: MODE === 'teaser' ? NEXT : DAY, title, caption, track: trk,
    top: G.slice(0, 3).map(g => ({ name: g.name, time: fmt(g.real) })) }, null, 2));
  console.log('done', MODE, MODE === 'teaser' ? NEXT : fmtName, f, 'frames');
})().catch(e => { console.error(e); process.exit(1) });
