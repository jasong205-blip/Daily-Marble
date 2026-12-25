/* Nightly TALKING video (Swervle-style "every race from yesterday", with a narrator).
   Races yesterday's top runs all at once with a wide camera, a narrator reads the numbers, then stat cards:
   Top 5 -> Most attempts -> Longest streak -> "play today's map". Lo-fi music sits under the voice.
   Writes out/daily.mp4 (1080x1920, 30 fps) and out/daily.json (title, caption, numbers).

   Voice: Kokoro text-to-speech (tools/daily-video/say.py). Env KOKORO_DIR=<folder with the model>, VOICE (default am_michael).
   Without KOKORO_DIR the video is made with music only.
   Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_DOMAIN, DAY, FAKE_GHOSTS, LOCAL_THREE, MAX_FRAMES, SHOTS */
const { chromium } = require('playwright');
const { onTrack, boardCards } = require('./ontrack');
const { clean: cleanName } = require('./names');
const scrub = o => { if (Array.isArray(o)) o.forEach(scrub); else if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k === 'name' && typeof o[k] === 'string') o[k] = cleanName(o[k]); else scrub(o[k]) } return o };
let createClient; try { ({ createClient } = require('@supabase/supabase-js')) } catch (e) { }
const fs = require('fs'), path = require('path'), { spawn, execFileSync, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });
const nyDate = (off) => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); d.setDate(d.getDate() + off); return d };
const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const DAY = process.env.DAY || key(nyDate(-1));
const SITE = process.env.SITE_DOMAIN || 'dailymarble.net', DOMAIN = SITE.toUpperCase();
const fmt = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3) };
const say = (t) => t < 60 ? t.toFixed(2) + ' seconds' : Math.floor(t / 60) + ' minute ' + (t % 60).toFixed(1) + ' seconds';
const esc = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n2 = (n) => Number(n).toLocaleString('en-US');

/* text to speech: one wav per line, returns {file, d (seconds), text}; null when there is no voice */
const KDIR = process.env.KOKORO_DIR, VOICE = process.env.VOICE || 'am_adam';
let vn = 0;
function tts(text) {
  if (!KDIR || !text) return null;
  const file = path.join(OUT, 'voice' + (vn++) + '.wav');
  const r = spawnSync('python3', [path.join(__dirname, 'say.py'), file, VOICE, text], { env: process.env });
  if (r.status !== 0 || !fs.existsSync(file)) { console.log('voice failed:', String(r.stderr).slice(-300)); return null }
  const d = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim();
  return { file, d, text };
}

/* fun facts from what happened in the runs: trees hit, the same snowman five times, big jumps landed...
   A different pick and different wording each day, so the videos don't repeat themselves. */
const NOUN = { tree: ['tree', 'trees'], boulder: ['boulder', 'boulders'], sign: ['corner sign', 'corner signs'], bush: ['bush', 'bushes'], cabin: ['cabin', 'cabins'],
  xmastree: ['Christmas tree', 'Christmas trees'], bigcane: ['giant candy cane', 'giant candy canes'], cane: ['candy cane', 'candy canes'], snowman: ['snowman', 'snowmen'],
  gift: ['present', 'presents'], deer: ['reindeer', 'reindeer'], moose: ['moose', 'moose'], sheep: ['sheep', 'sheep'], penguin: ['penguin', 'penguins'], gnome: ['garden gnome', 'garden gnomes'],
  cone: ['traffic cone', 'traffic cones'], hay: ['hay bale', 'hay bales'], barrel: ['barrel', 'barrels'], pumpkin: ['pumpkin', 'pumpkins'], beachball: ['beach ball', 'beach balls'],
  duck: ['rubber duck', 'rubber ducks'], roller: ['rolling ball', 'rolling balls'] };
const ANIMAL = new Set(['deer', 'moose', 'sheep', 'penguin']);
function funFacts(E, day, max) {
  if (!E || !E.total) return [];
  let h = 2166136261; for (const c of day) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296);
  const pick = a => a[Math.floor(rnd() * a.length)], T = E.total, L = E.leader || {}, Rc = E.record || {}, runs = E.runs || E.tracked || 0, out = [];
  const n = k => Math.round(+T[k] || 0), nm = (k, i) => NOUN[k] ? NOUN[k][i] : k;
  if (E.same && E.same.n >= 3 && NOUN[E.same.kind]) { const k = E.same.kind; out.push({ w: 3, t: pick([`${E.same.name} hit the same ${nm(k, 0)} ${E.same.n} times in one run.`, `One ${nm(k, 0)} got hit ${E.same.n} times in a single run. That was ${E.same.name}.`, `${E.same.name} and one ${nm(k, 0)} met ${E.same.n} times in the same run.`]) }) }
  if (n('bigjump') >= 3) { const ok = n('bigjump_ok'); out.push({ w: 3, t: ok ? pick([`The big jump was tried ${n('bigjump')} times. Only ${ok} landed it.`, `${n('bigjump') - ok} big jumps came up short. ${ok} made it.`]) : `The big jump was tried ${n('bigjump')} times, and nobody landed it.` }) }
  for (const k of Object.keys(NOUN)) { const v = n(k); if (v < 3) continue; const one = L[k] && L[k].n >= 3 ? L[k] : null;
    out.push({ w: ANIMAL.has(k) || k === 'snowman' ? 2 : 1, t: pick([
      ANIMAL.has(k) ? `${v} ${nm(k, v === 1 ? 0 : 1)} got bumped across ${runs} runs.` : `Players crashed into ${v} ${nm(k, 1)} in ${runs} runs.`,
      `${v} ${nm(k, 1)} got hit on this track.`,
      ...(one ? [`${one.name} hit ${Math.round(one.n)} ${nm(k, Math.round(one.n) === 1 ? 0 : 1)} all by themselves.`] : [])]) }) }
  if (n('splash') >= 3) out.push({ w: 1, t: pick([`${n('splash')} marbles ended up in the water.`, `Marbles went for a swim ${n('splash')} times.`]) });
  if (n('boost') >= 5) out.push({ w: 1, t: `Players hit ${n('boost')} boost pads.` });
  if (n('recover') >= 5) out.push({ w: 1, t: `Players went back to a checkpoint ${n('recover')} times.` });
  if (Rc.top && Rc.top.n >= 60) out.push({ w: 1, t: `The top speed was ${Math.round(Rc.top.n)} kilometers an hour, set by ${Rc.top.name}.` });
  if (Rc.air && Rc.air.n >= 2) out.push({ w: 1, t: `${Rc.air.name} spent ${(+Rc.air.n).toFixed(1)} seconds in the air in one run.` });
  if (L.jump && L.jump.n >= 20) out.push({ w: 1, t: `${L.jump.name} pressed jump ${Math.round(L.jump.n)} times.` });
  out.forEach(o => o.s = o.w + rnd() * 2.5); out.sort((a, b) => b.s - a.s);
  return out.slice(0, max).map(o => o.t);
}

(async () => {
  let sum, rows, cards = { attempts: [], streaks: [] }, attempts = [], events = null;
  if (process.env.FAKE_GHOSTS) { const j = JSON.parse(fs.readFileSync(process.env.FAKE_GHOSTS, 'utf8')); sum = j.summary; rows = j.rows; cards = j.cards || cards; attempts = j.attempts || []; events = j.events || null }
  else { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const a = await sb.rpc('get_day_summary', { p_day: DAY }), c = await sb.rpc('get_top_ghosts', { p_day: DAY, p_limit: 300 });
    if (a.error || c.error) throw a.error || c.error; sum = a.data; rows = c.data;
    const k = await sb.rpc('get_day_cards', { p_day: DAY }); if (!k.error && k.data) cards = k.data;
    { const at = await sb.from('attempts').select('user_id,t,done,d').eq('day', DAY).limit(5000); if (!at.error && at.data && at.data.length) attempts = at.data;
      else { const a2 = await sb.rpc('get_day_attempts', { p_day: DAY, p_limit: 3000 }); if (!a2.error && a2.data) attempts = a2.data } }
    const ev = await sb.rpc('get_day_events', { p_day: DAY }); if (!ev.error && ev.data) events = ev.data;
    const rn = await sb.from('runs').select('user_id,attempts').eq('day', DAY).not('best_t', 'is', null).limit(1000); ({ cards, sum } = boardCards(rows, rn.error ? null : rn.data, cards, sum)) }
  /* attempts on another track (an old copy of the game) are left out, and the day's small facts too when there were any: they were counted together */
  { const all = attempts.length; attempts = onTrack(attempts, rows); if (attempts.length < all) { console.log('attempts left out:', all - attempts.length, 'of', all); events = null } }
  scrub(rows); scrub(cards); scrub(events);
  const G = (rows || []).filter(r => r.ghost && Array.isArray(r.ghost.d) && r.ghost.d.length >= 30).map((r, i) => ({
    d: r.ghost.d, rate: 10, t: (r.ghost.d.length / 3 - 1) / 10, skin: r.skin || 'silver', name: (r.name || 'Racer').slice(0, 16), real: r.best_t, uid: r.user_id }));
  if (G.length < 3) { console.log('Not enough runs for a video on', DAY); fs.writeFileSync(path.join(OUT, 'daily.json'), JSON.stringify({ date: DAY, skip: true })); return }
  G.sort((a, b) => a.real - b.real);
  G.slice(0, 3).forEach((g, i) => g.tag = g.name + ' #' + (i + 1));
  const races = sum.attempts | 0, racers = sum.racers | 0, W = G[0], S = G[1];
  const att = (cards.attempts || []).filter(x => x.n >= 2).slice(0, 5), stk = (cards.streaks || []).filter(x => x.n >= 2).slice(0, 5);
  const dateLabel = new Date(DAY + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();

  /* ---------- the narration ----------
     A bit of character: openers and sign-offs rotate by day. One riffs on the viral "Huss Huss Huss" sound
     ("in this town everybody goes out partying... except me"), since our narrator voice sounds just like it. */
  const hday = [...DAY].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  let rs = (hday % 2147483646) + 1; const rnd = () => (rs = rs * 16807 % 2147483647) / 2147483647;
  const spoken = SITE.replace(/dailymarble/i, 'daily marble').replace(/\./g, ' dot ');
  const pl = n => `${n2(n)} ${n === 1 ? 'player' : 'players'}`;
  const [, mo, dd] = DAY.split('-').map(Number), WINTER = mo === 12 || (mo === 1 && dd <= 7), XMAS = (mo === 11 && dd >= 25) || mo === 12 || (mo === 1 && dd <= 2);
  /* Jason's notes (Dec 15): always the "everybody's out partying" opener; fewer random stats; keep talking but
     sell the daily track, the obstacles and beating the times; end on a hook. */
  const OPENER = `In this town, everybody goes out partying. Except these ${pl(racers)}. They stayed in and raced the same track ${n2(races)} times. Huss. Huss. Huss.`;
  const ATT_N = Math.min(attempts.length, 400);
  const SWARM = ATT_N >= 12 ? `That's every single attempt from yesterday, all at once.` : null;
  const CLEAR = null;   /* everyone's attempts stay on the road the whole race */
  function pickDay(a) { return a[hday % a.length] }
  const beat = say(W.real);
  const ENDER = [
    `Think you can beat ${beat}? Today's track is live at ${spoken}.`,
    `See what time you can get. The quickest time today gets the crown. ${spoken}.`,
    `Everybody else is partying tonight. You? You're racing. Try to beat ${beat} at ${spoken}.`][hday % 3]
    + (XMAS ? ` And get there before the limited edition Christmas marbles are gone.` : '');
  const V = {
    open: tts(OPENER),
    fill: [],
    top: tts(`${W.name} took first with ${say(W.real)}.` + (S ? ` ${S.name} was just ${(S.real - W.real).toFixed(2)} seconds behind.` : '')),
    att: att.length ? tts(`Here's who played it the most.`) : null,
    stk: stk.length ? tts(`And the longest streaks.`) : null,
    end: tts(ENDER)
  };
  V.swarm = SWARM ? tts(SWARM) : null; V.clear = CLEAR ? tts(CLEAR) : null;
  { const lines = [];
    lines.push(`Everyone races the exact same track, and only your best time counts.`);
    lines.push(`But the track changes every single day.`);
    lines.push(WINTER ? pickDay([`You've got to dodge the reindeer and the candy canes.`, `The reindeer are undefeated. Do not touch the reindeer.`, `Candy canes everywhere. Zero mercy.`]) : `You've got to dodge everything they throw on the road.`);
    if (att.length && att[0].n >= 10) lines.push(`${att[0].name} played it ${n2(att[0].n)} times.` + (att[0].n >= 40 ? ` Somebody check on them.` : att[0].n >= 20 ? ` That's dedication.` : ''));
    else lines.push(...funFacts(events, DAY, 1));
    if (S) lines.push(`${S.name} is chasing. ${W.name} is still out front.`);
    lines.push(`Could you beat these times?`);
    lines.push(`Here comes the finish. No partying. Just racing.`);
    V.fill = lines.map(tts).filter(Boolean) }
  const slot = (v, min) => Math.max(min, v ? v.d + 0.6 : 0);
  const phases = [['top', slot(V.top, 4)], ...(att.length ? [['att', slot(V.att, 3.5)]] : []), ...(stk.length ? [['stk', slot(V.stk, 3.5)]] : []), ['end', slot(V.end, 3.5)]];
  const TITLE_S = Math.max(3.5, V.open ? V.open.d + 0.4 : 0);
  /* when the "clear out" line will start: the opener, then the swarm line, then this one (race time ~ video time - 1.2 s) */
  const tClear = TITLE_S + 0.6 + (V.swarm ? V.swarm.d + 1.4 : 0);

  const fontB = (pkg, file) => { for (const base of [ROOT, process.cwd(), __dirname]) { try { return fs.readFileSync(require.resolve(pkg + '/files/' + file, { paths: [base] })).toString('base64') } catch (e) { } } return null };
  const AN = fontB('@fontsource/anton', 'anton-latin-400-normal.woff2'), AB = fontB('@fontsource/archivo-black', 'archivo-black-latin-400-normal.woff2');
  const css = `${AN ? `@font-face{font-family:Anton;src:url(data:font/woff2;base64,${AN}) format('woff2')}` : ''}${AB ? `@font-face{font-family:AB;src:url(data:font/woff2;base64,${AB}) format('woff2')}` : ''}
#sub2,#hook{position:absolute;left:0;right:0;text-align:center;text-transform:uppercase;pointer-events:none}
#sub2{top:58%;font:400 36px/1.08 Anton,Impact,sans-serif}#hook{top:21%;font:400 46px/1.04 Anton,Impact,sans-serif}
#sub2 span,#hook span{display:inline-block;margin:0 .2em;-webkit-text-stroke:7px #000;paint-order:stroke fill;text-shadow:0 4px 0 #000;transform-origin:50% 70%}
#sub2 span.y,#hook span.y{color:#ffd23f}#hook small{display:block;font:400 21px AB,'Arial Black',sans-serif;text-transform:none;margin-top:6px;-webkit-text-stroke:5px #000;paint-order:stroke fill}
#tops,#hud,#done,#menu,#intro,#ctlTip,#touch,#count,.panel{display:none!important}
/* only the 3D scene and this video's own overlay: no website banners, notices or buttons ever */body>*:not(#c):not(#ov):not(#tt):not(#v){display:none!important}
#tt{position:fixed;top:0;bottom:0;left:11%;right:11%;pointer-events:none;z-index:50;font-family:Archivo,Arial,sans-serif;color:#fff}
#tTitle{position:absolute;left:22px;right:80px;top:140px;display:grid;gap:6px;justify-items:start}
#tTitle b{background:#111;font:400 30px/1.05 Anton,Impact,sans-serif;padding:8px 12px;text-transform:uppercase}#tTitle span{background:#111;font:800 18px Archivo,Arial;padding:4px 12px}
#tTimer{position:absolute;left:0;right:0;top:14%;text-align:center;font:700 46px "JetBrains Mono",monospace;text-shadow:0 2px 0 rgba(0,0,0,.35),0 0 14px rgba(0,0,0,.25)}
#wm{position:absolute;left:0;right:0;top:66%;text-align:center;font:900 19px/1.15 Archivo,Arial;text-shadow:0 2px 6px rgba(0,0,0,.45)}
.box{position:absolute;left:0;right:0;top:14%;display:none}.box .h{display:inline-block;background:#111;font:400 17px Anton,Impact;letter-spacing:.06em;padding:3px 9px;margin-bottom:5px}
.cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}.cd{background:#111;border:2px solid #222;text-align:center;padding:0 0 6px}
#bTop .cd{opacity:0}#bTop .cd.on{opacity:1}
.cd .im{height:64px;display:grid;place-items:center;background:linear-gradient(180deg,#2a3a8a,#1b2350)}.cd .ball{width:46px;height:46px;border-radius:50%;display:block}
.cd b{display:block;font:900 14px/1.1 Archivo,Arial;margin-top:6px;padding:0 3px;overflow:hidden;white-space:nowrap}.cd span{display:block;font:900 12px Archivo,Arial}.cd i{display:block;font:700 12px monospace;font-style:normal}
.cd:first-child{border-color:#f2b705}.cd:first-child .im{background:linear-gradient(180deg,#f2b705,#ff8a1a)}
#bEnd{top:330px;text-align:center;justify-items:center}#bEnd.on{display:grid;gap:6px}#bEnd b{background:#111;font:400 38px/1.05 Anton,Impact;padding:8px 14px;text-transform:uppercase}#bEnd span{background:#111;font:800 18px Archivo,Arial;padding:5px 12px}`;

  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.addInitScript(require('./fastdraw'));
  await p.addInitScript(() => { let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt;
    window.__adv = ms => { vt += ms; const fs = q.splice(0); for (const f of fs) f(vt) }; try { localStorage.setItem('dm-mus', 'false'); localStorage.setItem('dm-intro', 'true'); localStorage.setItem('dm-consent', '"all"') } catch (e) { } });
  if (process.env.LOCAL_THREE) { await p.route(/cdnjs/, r => r.fulfill({ body: fs.readFileSync(process.env.LOCAL_THREE), contentType: 'application/javascript' })); await p.route(/jsdelivr|fonts\.g/, r => r.fulfill({ body: '', contentType: 'text/plain' })) }
  await p.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.DM_SUPABASE=null;' }));
  await p.goto('file://' + path.join(ROOT, 'site', 'index.html'));
  for (let i = 0; i < 60; i++) { await p.evaluate(b => { window.__blind = b; window.__adv(33.33) }, i < 56); await p.waitForTimeout(40) }
  const off = Math.round((new Date(key(nyDate(0)) + 'T12:00:00') - new Date(DAY + 'T12:00:00')) / 864e5);
  if (off) { await p.evaluate(o => window.__dm.setDay(-o), off); for (let i = 0; i < 90; i++) { await p.evaluate(b => { window.__blind = b; window.__adv(33.33) }, i < 86); await p.waitForTimeout(30) } }
  await p.addStyleTag({ content: css });
  const card = (x, label) => `<div class="cd"><div class="im"><i class="ball" style="__SKIN_${esc(x.skin || 'silver')}__"></i></div><b>${esc(x.name)}</b><span>${label}</span></div>`;
  let html = `<div id="tTitle"><b>Every player's best run<br>on yesterday's track</b><span>${n2(racers)} players &middot; ${n2(races)} races</span></div><div id="tTimer">0:00.000</div>
    <div class="box" id="bTop"><div class="h">TOP 5</div><div class="cards">${G.slice(0, 5).map((g, i) => card(g, '#' + (i + 1) + '<br>' + fmt(g.real))).join('')}</div></div>
    <div class="box" id="bAtt"><div class="h">MOST ATTEMPTS</div><div class="cards">${att.map(x => card(x, n2(x.n))).join('')}</div></div>
    <div class="box" id="bStk"><div class="h">LONGEST STREAK</div><div class="cards">${stk.map(x => card(x, x.n + ' DAYS')).join('')}</div></div>
    <div class="box" id="bEnd"><b>Can you beat<br>${fmt(W.real)}?</b><span>${esc(SITE)}</span><span>${XMAS ? 'Christmas marbles gone Jan 2' : 'new track every day'}</span></div>
    <div id="wm">${dateLabel}<br>${esc(DOMAIN)}</div><div id="hook"></div><div id="sub2"></div>`;
  await p.evaluate((h) => { const d = document.createElement('div'); d.id = 'tt'; d.innerHTML = h.replace(/__SKIN_([\w-]+)__/g, (m, s) => window.__dm.thumb(s)); document.body.append(d) }, html);
  /* what players actually did: every player's best run, each in the marble they raced with; top 3 tagged.
     (No made-up colours and no pile of every attempt: that read as a fake blob.) */
  const crowd = G.slice(0, 40).map((g, i) => i < 8 ? Object.assign({}, g, { tag: g.name + ' #' + (i + 1) }) : Object.assign({}, g, { tag: null }));
  if (ATT_N) {
    const skinOf = {}; for (const g of G) if (g.uid) skinOf[g.uid] = g.skin;
    const skins = [...new Set(attempts.map(a => skinOf[a.user_id] || 'silver'))];
    const cols = await p.evaluate(async ids => { const out = {}; for (const id of ids) { try { const st = window.__dm.thumb(id) || '', m = /url\(["']?(data:[^"')]+)/.exec(st); if (!m) { out[id] = '#c7ccd3'; continue }
      const im = new Image(); im.src = m[1]; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2] } const n = d.length / 4; out[id] = `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})` } catch (e) { out[id] = '#c7ccd3' } } return out }, skins);
    const pool = attempts.filter(a => Array.isArray(a.d) && a.d.length >= 30); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
    const hide0 = Math.max(4, Math.min(tClear - 1.2 + 0.4, W.t * 0.6));
    for (const a of pool.slice(0, ATT_N)) crowd.push({ d: a.d, rate: 10, crowd: true, skin: skinOf[a.user_id] || 'silver', col: cols[skinOf[a.user_id] || 'silver'] || '#c7ccd3' });
    console.log('attempts in the swarm', Math.min(pool.length, ATT_N), 'clear at race', hide0.toFixed(1)) }
  /* camera: don't sit on #1 the whole race. Cut between other racers and back to the leader, then the leader for the finish. */
  const others = G.slice(1, 8).map((g, i) => i + 1), shots = [];
  /* shot list: open on the whole map from above, then mix close chase, wide, side and aerial shots across different racers; leader for the finish */
  const CH = { mode: null, back: 13, up: 6.5, look: 7 }, WIDE = { mode: null, back: 30, up: 19, look: 12 }, SIDE = { mode: 'side', back: 10, up: 3.5, look: 3 }, MAP = { mode: 'map' };
  { const o = k => others.length ? others[k % others.length] : 0;
    const cycle = [[o(0), CH, 4.5], [0, WIDE, 4], [o(1), SIDE, 4], [0, MAP, 3.5], [o(2), CH, 4.5], [0, CH, 4], [o(3), WIDE, 4], [0, SIDE, 3.5]];
    /* one steady camera for the whole race (cutting between angles made it hard to follow): high behind the leader, the pack in view */
    void cycle; void o; }
  const PACKCAM = { mode: null, focus: 1, back: 26, up: 24, look: 18 };
  await p.evaluate(g => window.__dm.broadcast(g, { view: { focus: 1, back: 26, up: 24, look: 18, mode: null } }), crowd);
  /* no empty road at the start: the very first frame already has every marble on screen, launching off the line */
  const T0 = 0.5; await p.evaluate(t => window.__dm.bcSeek(t), T0);

  const tmp = path.join(OUT, 'race.part.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '23', '-maxrate', '6M', '-bufsize', '12M', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', tmp]);
  ff.stderr.pipe(process.stderr);
  /* name callouts when the camera switches to another racer (a few, only when the narrator isn't mid-line) */
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
  const callout = {}; for (const idx of others.slice(0, 4)) { const g = G[idx], nm = /^racer$/i.test(g.name) ? `racer number ${idx + 1}` : g.name;
    callout[idx] = tts([`Now following ${nm}, who finishes ${ORD[idx]}.`, `Here's ${nm}. ${ORD[idx][0].toUpperCase() + ORD[idx].slice(1)} place, by the end.`][idx % 2]) }
  const backToLead = tts(`Back to ${W.name}, still out front.`);
  let voiceUntil = 0, callouts = 0, leadCalled = false;
  const lead = W.t, FPS = 30, RATE = Math.max(1, Math.min(1.6, lead / 35)) /* a longer track plays a little faster, so the recap stays about as long */, cues = [];   /* cues: [voice, start seconds] */
  if (V.open) { cues.push([V.open, 0.3]); voiceUntil = 0.3 + V.open.d + 0.5 }
  if (V.swarm) { cues.push([V.swarm, TITLE_S + 0.6]); voiceUntil = TITLE_S + 0.6 + V.swarm.d + 0.5 }
  if (V.clear) { const at = Math.max(voiceUntil, tClear); cues.push([V.clear, at]); voiceUntil = at + V.clear.d + 0.6 }
  /* captions: every spoken line, in pops of a few words, timed across the line */
  const capAt = (sec) => { for (let i = cues.length - 1; i >= 0; i--) { const [v, at] = cues[i]; if (sec >= at && sec < at + v.d + 0.25) {
      const words = v.text.replace(/\s+/g, ' ').trim().split(' '), chunks = []; let cur = [];
      for (const w of words) { cur.push(w); if (cur.length >= 3 && (cur.join(' ').length > 11 || /[.,!?]$/.test(w))) { chunks.push(cur); cur = [] } } if (cur.length) chunks.push(cur);
      const tot = chunks.reduce((a, c) => a + c.join(' ').length + 3, 0); let acc = 0; const u = (sec - at) / Math.max(0.3, v.d);
      for (let k = 0; k < chunks.length; k++) { const len = (chunks[k].join(' ').length + 3) / tot; if (u < acc + len || k === chunks.length - 1) return { key: i + ':' + k, words: chunks[k], age: sec - (at + acc * v.d) }; acc += len } } } return null };
  const HOOK = [`*${n2(races)} runs. *one track.`, `every attempt from ${'yesterday'}`];
  const hl = (t) => t.split(' ').map(w => w.startsWith('*') ? `<span class="y">${esc(w.slice(1))}</span>` : `<span>${esc(w)}</span>`).join('');
  let fillAt = TITLE_S + 0.6, fi = 0;   /* keep talking through the race: stat lines back to back, only if each fits before the winner finishes */
  let f = 0, leadAt = -1, phase = -1, phaseEnd = 0, zoomed = false, lastT = -9, prevLs = 0, slowF = 0;
  const sfxTrack = [];   /* per frame: leader speed, gate ticks, finishes, crashes (for rolling and crash sounds) */
  while (true) {
    const slow = lastT > lead - 0.9 && lastT < lead + 0.35;   /* photo finish in slow motion: a third of real speed */
    await p.evaluate(s => window.__step(s), slow ? 0.011111 : 0.033333 * RATE); if (slow) slowF++;
    const st = await p.evaluate(() => { const s = window.__dm.bc(); return { t: s.t, done: s.done.slice(0, 5), ls: s.ls || 0, ev: s.ev || 0, fin: s.fin || 0 } });
    const T = Math.max(0, st.t), sec = f / FPS; lastT = st.t;
    const decel = (prevLs - st.ls) * (slow ? 90 : 30 / RATE); prevLs = st.ls;
    sfxTrack.push({ v: st.t > 0 && !st.done[0] ? st.ls : 0, ev: st.ev - (sfxTrack.ev || 0), fin: st.fin - (sfxTrack.fin || 0), t: st.t, crash: st.t > 0.5 && decel > 28 ? Math.round(decel) : 0 }); sfxTrack.ev = st.ev; sfxTrack.fin = st.fin;
    if (leadAt < 0 && fi < V.fill.length && sec >= fillAt && sec >= voiceUntil) { const v = V.fill[fi]; if (sec + v.d + 0.4 < (lead - T0) / RATE + slowF / FPS) { cues.push([v, sec]); fillAt = sec + v.d + 1.4; voiceUntil = sec + v.d + 0.6 } fi++ }
    while (shots.length && sec >= shots[0][0]) { const [, idx, v] = shots.shift(); await p.evaluate(([i, v]) => window.__dm.bcView(Object.assign({ idx: i }, v)), [idx, v]);
      const cv = idx ? callout[idx] : (!leadCalled && callouts ? backToLead : null);
      if (cv && leadAt < 0 && callouts < 3 && sec >= voiceUntil && T + cv.d < lead - 2) { cues.push([cv, sec + 0.15]); voiceUntil = sec + cv.d + 0.8; fillAt = Math.max(fillAt, voiceUntil); if (idx) callouts++; else leadCalled = true } }
    if (!zoomed && sec > lead - 6) { zoomed = true; void PACKCAM }
    if (st.done[0] && leadAt < 0) { leadAt = f; phase = 0; phaseEnd = sec + phases[0][1]; const v = V[phases[0][0]]; if (v) cues.push([v, sec + 0.2]) }
    if (phase >= 0 && sec >= phaseEnd) { phase++; if (phase >= phases.length) break; phaseEnd = sec + phases[phase][1]; const v = V[phases[phase][0]]; if (v) cues.push([v, sec + 0.2]) }
    const ph = phase >= 0 ? phases[phase][0] : '', sinceTop = leadAt >= 0 ? (f - leadAt) / FPS : 0;
    await p.evaluate(([txt, done, ph, showTitle, allOn]) => { const $ = id => document.getElementById(id);
      $('tTimer').textContent = txt; $('tTimer').style.visibility = (ph || showTitle) ? 'hidden' : 'visible'; $('tTitle').style.display = 'none';
      $('bTop').style.display = ph === 'top' ? 'block' : 'none'; $('bAtt').style.display = ph === 'att' ? 'block' : 'none'; $('bStk').style.display = ph === 'stk' ? 'block' : 'none'; $('bEnd').classList.toggle('on', ph === 'end');
      document.querySelectorAll('#bTop .cd').forEach((c, i) => c.classList.toggle('on', allOn || !!done[i])) }, [fmt(Math.min(T, lead)), st.done, ph, sec < TITLE_S, sinceTop > 2]);
    { const c = capAt(sec); await p.evaluate(([c, hook, showHook, hookAge]) => { const s2 = document.getElementById('sub2'), hk = document.getElementById('hook');
        if (showHook) { if (!hk.dataset.on) { hk.dataset.on = 1; hk.innerHTML = hook[0] + '<small></small>'; hk.querySelector('small').textContent = hook[1] } hk.style.opacity = 1;
          { const n0 = hk.querySelector('span'), N = +(n0.dataset.n || (n0.dataset.n = n0.textContent.replace(/[^0-9]/g, '') || 0)); if (N > 0) n0.textContent = Math.round(N * (0.3 + 0.7 * Math.min(1, hookAge / 1.1))).toLocaleString('en-US') }
          hk.querySelectorAll('span').forEach((e, i) => { const a = hookAge + 0.6 - i * 0.08; e.style.opacity = a > 0 ? 1 : 0; e.style.transform = `scale(${a > 0 ? 1 + 0.34 * Math.exp(-a * 13) : .6})` }) } else hk.style.opacity = 0;
        if (!c) { s2.innerHTML = ''; s2.dataset.k = ''; return }
        if (s2.dataset.k !== c.key) { s2.dataset.k = c.key; s2.innerHTML = ''; for (const w of c.words) { const e = document.createElement('span'); e.textContent = w.replace(/[.,]$/, ''); if (/^[A-Z][a-z]/.test(w) && w.length > 2 || /\d/.test(w)) e.className = 'y'; s2.append(e) } }
        s2.querySelectorAll('span').forEach((e, i) => { const a = c.age - i * 0.06 + 0.02; e.style.opacity = a > 0 ? 1 : 0; e.style.transform = `scale(${a > 0 ? 1 + 0.28 * Math.exp(-a * 14) : .7})` }) },
      [c, [hl(HOOK[0]), HOOK[1]], sec < Math.max(TITLE_S, 9) && ph === '', sec]) }
    ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 90 }));
    f++; if (f % 150 === 0) console.log('frame', f, T.toFixed(1), ph);
    if (f > FPS * 150 || f >= (+process.env.MAX_FRAMES || 1e9)) break;
    if (process.env.SHOTS && (process.env.SHOTS.includes(',') ? process.env.SHOTS.split(',').map(Number) : [5, 120, 400]).includes(f)) fs.writeFileSync(path.join(OUT, 'shot' + f + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 80 }));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close();

  /* ---------- sound: lo-fi music, lowered under the narrator ---------- */
  const dur = f / FPS, wav = path.join(OUT, 'music.wav');
  /* a real track when tools/daily-video/music has any (kept low under the narrator), else the generated one */
  try { execFileSync('python3', [path.join(__dirname, 'track.py'), wav, String(Math.ceil(dur + 1)), String(hday % 100000), 'recap'], { stdio: 'inherit' }) } catch (e) { execFileSync('python3', [path.join(__dirname, 'music.py'), wav, String(Math.ceil(dur + 1))]) }
  const args = ['-y', '-loglevel', 'error', '-i', tmp, '-i', wav], parts = [], mix = [];
  const sfxEv = path.join(OUT, 'recap-events.json'), sfxWav = path.join(OUT, 'recap-sfx.wav');
  fs.writeFileSync(sfxEv, JSON.stringify(sfxTrack)); execFileSync('python3', [path.join(__dirname, 'sfx.py'), sfxEv, sfxWav]);
  parts.push(`[1:a]volume=${cues.length ? 0.32 : 1}[m]`); mix.push('[m]');
  cues.forEach(([v, at], i) => { args.push('-i', v.file); const ms = Math.round(at * 1000); parts.push(`[${i + 2}:a]aresample=44100,volume=1.6,adelay=${ms}|${ms}[v${i}]`); mix.push(`[v${i}]`) });
  args.push('-i', sfxWav); parts.push(`[${cues.length + 2}:a]aresample=44100,volume=0.75[s]`); mix.push('[s]');
  parts.push(`${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=first,afade=t=out:st=${Math.max(0, dur - 1.5).toFixed(2)}:d=1.5[a]`);
  execFileSync('ffmpeg', [...args, '-filter_complex', parts.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', path.join(OUT, 'daily.mp4')]);
  fs.unlinkSync(tmp);
  const caption = `Every attempt on yesterday's Daily Marble track at once, then only the best runs: ${n2(racers)} players, ${n2(races)} races, one track. ${W.name} won with ${fmt(W.real)}. A new track drops every day, free on phone or computer. Link in bio. #dailymarble #marblerace #marblerun #gaming #satisfying #oddlysatisfying #fyp #foryou #browsergame #race Top 3 every day get a shoutout in our videos.`;
  /* a different title every day, made from that day's numbers (the same line every day got skipped) */
  const RT = [`${n2(races)} tries. Only one wins \u{1F3C1}`, `${n2(races)} marbles, one track, one winner`, `Watch ${n2(races)} marbles race at the same time`, `${n2(racers)} players. ${n2(races)} tries. This run won`, `Every single try from yesterday, all at once (${n2(races)})`], RTITLE = (races >= 30 ? RT[hday % RT.length] : `Every try from yesterday at once, then the winner in ${fmt(W.real)}`) + ' Marble Race';
  fs.writeFileSync(path.join(OUT, 'daily.json'), JSON.stringify({ date: DAY, title: RTITLE, pin: `Play free in your browser: ${SITE} · a new track every day at midnight ET · top 3 every day get a shoutout`, races, racers, winner: W.name, time: fmt(W.real), caption,
    voice: cues.map(([v, at]) => ({ at: +at.toFixed(2), text: v.text })) }, null, 2));
  console.log('done', DAY, f, 'frames', cues.length, 'voice lines');
})().catch(e => { console.error(e); process.exit(1) });
