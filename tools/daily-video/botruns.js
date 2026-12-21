/* Sample runs for previews: the game's own test robot drives a day's track with the real physics, a few times at
   different skill levels, and the runs are written in the same shape as the database's ghosts (FAKE_GHOSTS input for
   render.js / clips.js / viral.js). For local previews of new video formats before any real player has raced a track.
   It never touches the database and nothing it makes is real player data: the names are made up and marked as samples.
     node botruns.js OUT.json DAY [N]        e.g. node botruns.js /tmp/bots.json 2026-12-21 6
   Env: LOCAL_THREE (three.min.js to use instead of the CDN), SKILLS (comma list of robot skill per run), TURBO. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const [OUTF, DAY, NS = '6'] = process.argv.slice(2);
if (!OUTF || !/^\d{4}-\d\d-\d\d$/.test(DAY || '')) { console.log('usage: node botruns.js OUT.json YYYY-MM-DD [N]'); process.exit(2) }
const N = +NS;
/* made-up sample racers: one per run; the slowest skills go last. "first try" runs use more steering noise. */
const NAMES = ['Sample Sam', 'Sample Ava', 'Sample Leo', 'Sample Mia', 'Sample Kai', 'Sample Zoe', 'Sample Max', 'Sample Ivy'];
const SKINS = ['silver', 'red', 'blue', 'snow', 'silver', 'red', 'blue', 'silver'];
const SK = (process.env.SKILLS || '1,0.97,0.94,0.92,0.9,0.88,0.86,0.84').split(',').map(Number);

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 160, height: 284 }, deviceScaleFactor: 1, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.addInitScript((day) => {
    /* the page believes it is noon on DAY in New York, so that day's track and look load as "today" */
    const off = Date.parse(day + 'T17:00:00Z') - Date.now(), D = Date;
    class FD extends D { constructor(...a) { if (a.length === 0) super(D.now() + off); else super(...a) } static now() { return D.now() + off } } window.Date = FD;
    let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt;
    window.__adv = ms => { vt += ms; const fs = q.splice(0); for (const f of fs) f(vt) };
    for (const [k, v] of Object.entries({ 'dm-mus': 'false', 'dm-snd': 'false', 'dm-intro': 'true', 'dm-q': '"low"', 'dm-consent': '"essential"', 'dm-name': '"Sample"', 'dm-stats': '{"fin":9}' })) localStorage.setItem(k, v) }, DAY);
  if (process.env.LOCAL_THREE) await p.route(/cdnjs/, r => r.fulfill({ body: fs.readFileSync(process.env.LOCAL_THREE), contentType: 'application/javascript' }));
  await p.route(/jsdelivr|fonts\.g/, r => r.fulfill({ body: '', contentType: 'text/plain' }));
  await p.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.DM_SUPABASE=null;' }));
  await p.goto('file://' + path.join(ROOT, 'site', 'index.html'));
  for (let i = 0; i < 40; i++) await p.evaluate(() => window.__adv(33.33));
  const trk = await p.evaluate(() => window.__dm.track());
  console.log('track', DAY, JSON.stringify(trk));
  const rows = [], attempts = [];
  for (let k = 0; k < N; k++) {
    const skill = SK[k % SK.length], noise = 0.15 + (1 - skill) * 3;
    await p.evaluate(([s, n, T]) => { const a = window.__dm.auto; a.on = true; a.skill = s; a.noise = n; a.turbo = T;
      const bt = document.getElementById(document.getElementById('bAgain').offsetParent ? 'bAgain' : 'bPlay'); bt.click() }, [skill, noise, +(process.env.TURBO || 15)]);
    let st = null;
    for (let it = 0; it < 4000; it++) {   /* TURBO (default 15) physics steps of 1/60 s per drawn frame: the physics is the same, far fewer frames get drawn */
      st = await p.evaluate(() => { for (let j = 0; j < 2; j++) window.__adv(1000 / 60); const g = window.__dm.get(); return { s: g.state, t: g.runT } });
      if (st.s === 'done' || st.s === 'menu') break }
    const rec = await p.evaluate(() => window.__dm.rec().slice());
    const d = []; for (let i = 0; i + 2 < rec.length; i += 9) d.push(+rec[i].toFixed(2), +rec[i + 1].toFixed(2), +rec[i + 2].toFixed(2));   /* 30 Hz -> 10 Hz, like uploaded ghosts */
    const t = +st.t.toFixed(3);
    console.log('run', k + 1, 'skill', skill, 'state', st.s, 't', t, 'points', d.length / 3);
    if (st.s !== 'done') { attempts.push({ user_id: 'sample-' + k, t, done: false, d }); continue }
    rows.push({ name: NAMES[k % NAMES.length], skin: SKINS[k % SKINS.length], best_t: t, user_id: 'sample-' + k, ghost: { d } });
    attempts.push({ user_id: 'sample-' + k, t, done: true, d });
    await p.evaluate(() => { for (let j = 0; j < 40; j++) window.__adv(1000 / 60) });
  }
  await b.close();
  rows.sort((a, c) => a.best_t - c.best_t);
  fs.writeFileSync(OUTF, JSON.stringify({ sample: 'robot runs on ' + DAY + ' (not real players)', track: trk, summary: { racers: rows.length, attempts: attempts.length }, rows, attempts, cards: { attempts: [], streaks: [] } }));
  console.log('wrote', OUTF, rows.length, 'finished runs');
})().catch(e => { console.error(e); process.exit(1) });
