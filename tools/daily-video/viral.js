/* Short TikToks built for retention (replaces the slow title-card videos):
   - the hook is on screen in the first second (no title card), as big animated captions
   - a camera cut every ~2 s, the race sped up, the finish in slow motion
   - live standings, "lead change" moments, a comment prompt at the end, and it loops back to the start
   FORMAT:
     pick    "Pick a marble before they start": the top 6 line up, viewers pick a number, race, reveal
     finish  photo finish: opens ON the closest finish of the day in slow motion, then shows the whole race
     drop    new track: a marble rips round the brand new track, fast cuts, the stats as captions
     swarm   every run of the day at the same time, from above
     pov     "POV: you're 0.05 s from first": low camera on #2 chasing #1
     secret  "the map says 3 shortcuts. there are more": the new track, for maps that hide extra shortcuts (else drop)
     devlog  "Day X of building a game until it goes viral": that day's line from data/devlog.json, showing off new marbles
     reply   a reply to a viewer's comment (REPLY_USER, REPLY_TEXT): today's fastest run, "prove it"
   Env: DAY (race day, default yesterday), LIVE=1 (today's race, still going), OUTN (file name, default FORMAT),
        SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_DOMAIN, FAKE_GHOSTS, LOCAL_THREE, MAX_FRAMES, SHOTS, MUSIC_STYLE
   Writes out/<OUTN>.mp4 (music + sounds), out/<OUTN>-nomusic.mp4 (sounds only, to add a trending sound in TikTok), out/<OUTN>.json */
const { chromium } = require('playwright');
const { clean: cleanName } = require('./names');
let createClient; try { ({ createClient } = require('@supabase/supabase-js')) } catch (e) { }
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });
const nyDate = (off) => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); d.setDate(d.getDate() + off); return d };
const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const LIVE = process.env.LIVE === '1';
const DAY = process.env.DAY || key(nyDate(LIVE ? 0 : -1));
let FORMAT = process.env.FORMAT || 'pick';
const OUTN = process.env.OUTN || FORMAT;
const SITE = process.env.SITE_DOMAIN || 'dailymarble.net';
/* pick-a-marble tag colours: [background, text] */
const PICK_COL = [['#ff3b3b', '#fff'], ['#2f7bff', '#fff'], ['#22c55e', '#fff'], ['#ffd23f', '#111'], ['#a855f7', '#fff'], ['#ff8a1f', '#111']];
const FPS = 30, MAX = +process.env.MAX_FRAMES || 1e9;
const fmt = (t) => t < 60 ? t.toFixed(2) : Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60).toFixed(2);
const esc = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const skip = (why) => { console.log('skip', FORMAT, why); fs.writeFileSync(path.join(OUT, OUTN + '.json'), JSON.stringify({ mode: OUTN, date: DAY, skip: why })); process.exit(0) };
/* a different but repeatable choice each day (camera order, wording, music) */
let seed = [...(DAY + FORMAT)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) || 1;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const pickOne = (a) => a[Math.floor(rnd() * a.length)];
const hrsLeft = () => { const ny = nyDate(0); return Math.max(1, 24 - ny.getHours() - (ny.getMinutes() > 30 ? 1 : 0)) };
const fontFile = (pkg, file) => { for (const base of [ROOT, process.cwd(), __dirname]) { try { return fs.readFileSync(require.resolve(pkg + '/files/' + file, { paths: [base] })) } catch (e) { } } return null };

(async () => {
  /* ---------- who raced (each player's best run, as they really drove it) ---------- */
  let G = [];
  const DEVSTART = process.env.DEVLOG_START || '2026-12-11';
  let DEV = null; if (FORMAT === 'devlog') { try { DEV = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'devlog.json'), 'utf8'))[DAY] || null } catch (e) { } if (!DEV) FORMAT = 'swarm' }
  const REPLY = { user: (process.env.REPLY_USER || '').replace(/^@/, '').replace(/[^\w.]/g, '').slice(0, 24), text: (process.env.REPLY_TEXT || '').replace(/\s+/g, ' ').trim().slice(0, 90) };
  if (FORMAT === 'reply' && !REPLY.text) FORMAT = 'pov';
  if (!['drop', 'secret', 'devlog'].includes(FORMAT)) {
    let rows;
    if (process.env.FAKE_GHOSTS) rows = JSON.parse(fs.readFileSync(process.env.FAKE_GHOSTS, 'utf8')).rows;
    else { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const c = await sb.rpc('get_top_ghosts', { p_day: DAY, p_limit: 100 }); if (c.error) throw c.error; rows = c.data }
    G = (rows || []).filter(r => r.ghost && Array.isArray(r.ghost.d) && r.ghost.d.length >= 30).map(r => ({
      d: r.ghost.d.slice(), rate: 10, t: (r.ghost.d.length / 3 - 1) / 10, skin: r.skin || 'silver', name: cleanName(r.name || 'Racer').slice(0, 14) || 'Racer', real: r.best_t }));
    G.sort((a, b) => a.real - b.real);
    /* "Racer" twice reads as a bug: number the unnamed ones */
    { let n = 0; const dup = G.filter(g => /^racer$/i.test(g.name)).length > 1; if (dup) G.forEach(g => { if (/^racer$/i.test(g.name)) g.name = 'Racer ' + (++n) }) }
    if (FORMAT === 'pick' && G.length < 3) FORMAT = G.length >= 2 ? 'finish' : 'pov';
    if ((FORMAT === 'finish' || FORMAT === 'pov') && G.length < 2) skip('not enough runs');
    if (FORMAT === 'swarm' && G.length < 5) FORMAT = G.length >= 3 ? 'pick' : 'finish';
    if (FORMAT === 'reply' && G.length < 1) skip('no runs today');
    if (G.length < (FORMAT === 'reply' ? 1 : 2)) skip('not enough runs');
  }

  /* ---------- the game, headless, on a virtual clock ---------- */
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  await p.addInitScript(() => { let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt;
    window.__adv = ms => { vt += ms; const fs = q.splice(0); for (const f of fs) f(vt) };
    /* the game caps a frame at 1/30 s, so a faster clip steps it several times */
    window.__step = s => { let r = s * 1000; while (r > 33.34) { window.__adv(33.333); r -= 33.333 } if (r > 0.01) window.__adv(r) };
    try { localStorage.setItem('dm-mus', 'false'); localStorage.setItem('dm-intro', 'true'); localStorage.setItem('dm-q', '"high"'); localStorage.setItem('dm-consent', '"all"') } catch (e) { } });
  if (process.env.LOCAL_THREE) { await p.route(/cdnjs/, r => r.fulfill({ body: fs.readFileSync(process.env.LOCAL_THREE), contentType: 'application/javascript' })); await p.route(/jsdelivr|fonts\.g/, r => r.fulfill({ body: '', contentType: 'text/plain' })) }
  await p.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.DM_SUPABASE=null;' }));
  await p.goto('file://' + path.join(ROOT, 'site', 'index.html'));
  for (let i = 0; i < 60; i++) { await p.evaluate(() => window.__adv(33.33)); await p.waitForTimeout(30) }
  const off = Math.round((new Date(key(nyDate(0)) + 'T12:00:00') - new Date(DAY + 'T12:00:00')) / 864e5);
  if (off) { await p.evaluate(o => window.__dm.setDay(-o), off); for (let i = 0; i < 90; i++) { await p.evaluate(() => window.__adv(33.33)); await p.waitForTimeout(25) } }
  const trk = await p.evaluate(() => window.__dm.track());
  const road = await p.evaluate(() => { const r = []; for (let i = 0; i < 20000; i++) { const q = window.__dm.road(i); if (q[0] === undefined || q[0] === null) break; r.push(q) } return r });

  /* pace marbles: a marble rolling the centre of the road (nobody has raced the new track yet); delay staggers several into a line */
  const paceGhost = (pace, skin, name, delay = 0) => { const cum = [0]; for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
    const total = cum[cum.length - 1], n = Math.floor(total / pace * 10), d = []; let j = 0;
    for (let k = 0; k < Math.round(delay * 10); k++) d.push(road[0][0], (road[0][2] || 0) + 1, road[0][1]);
    for (let k = 0; k <= n; k++) { const s = k / n * total; while (j < road.length - 2 && cum[j + 1] < s) j++; const f = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      const a = road[j], c = road[j + 1]; d.push(a[0] + (c[0] - a[0]) * f, (a[2] + (c[2] - a[2]) * f || 0) + 1, a[1] + (c[1] - a[1]) * f) }
    return { d, rate: 10, t: (d.length / 3 - 1) / 10, skin, name, real: n / 10 } };
  if (FORMAT === 'secret' && !(trk.hidden > 0)) FORMAT = 'drop';
  if (FORMAT === 'drop' || FORMAT === 'secret') G = [paceGhost(46, pickOne(['gold', 'snow', 'red', 'blue', 'cosmos', 'storm']), 'New track')];
  const CAT = await p.evaluate(() => window.__dm.catalog());
  if (FORMAT === 'devlog') { const ids = (DEV.skins && DEV.skins.length ? DEV.skins : ['cosmos', 'heartbeat', 'storm', 'fishbowl']).filter(id => CAT.some(c => c.id === id)).slice(0, 7);
    G = ids.map((id, k) => Object.assign(paceGhost(40, id, (CAT.find(c => c.id === id) || {}).name || id, k * 0.55), { myst: (CAT.find(c => c.id === id) || {}).myst })) }
  const dayN = Math.floor((new Date(DAY + 'T12:00:00') - new Date(DEVSTART + 'T12:00:00')) / 864e5) + 1;

  /* ---------- who is in the video ---------- */
  let list, capPlan = [], endCaps = [], title = '', caption = '', tags = [];
  const W = G[0], when = LIVE ? 'today' : 'yesterday', When = LIVE ? 'Today' : 'Yesterday';
  if (FORMAT === 'pick') {
    /* six real runs that LOOK different: the winner, then the fastest runs with a marble not already in the lineup, then the
       fastest of the rest. Grid numbers are shuffled (seeded by day), so #1 isn't always the winner, and every marble gets
       its own bright tag colour, so even two silver marbles are easy to tell apart and follow */
    const pool = G.slice(0, 16), pickL = [G[0]];
    for (const g of pool) if (pickL.length < 6 && !pickL.some(x => x.skin === g.skin)) pickL.push(g);
    for (const g of pool) if (pickL.length < 6 && !pickL.includes(g)) pickL.push(g);
    list = pickL.sort((a, c) => a.t - c.t);
    const nums = list.map((g, k) => k + 1); for (let k = nums.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [nums[k], nums[j]] = [nums[j], nums[k]] }
    if (nums[0] === 1 && nums.length > 1) { const j = 1 + Math.floor(rnd() * (nums.length - 1)); [nums[0], nums[j]] = [nums[j], nums[0]] }
    list.forEach((g, k) => { g.num = nums[k]; const c = PICK_COL[g.num - 1]; g.tagCol = c[0]; g.tagInk = c[1]; g.gold = false; g.tagAlways = true });
    /* a starting grid: spread the marbles side by side for the first second, then they run their real lines */
    const d0 = list[0].d, hx = d0[30] - d0[0], hz = d0[32] - d0[2], hl = Math.hypot(hx, hz) || 1, px = -hz / hl, pz = hx / hl;
    list.forEach((g, k) => { const o = (g.num - 1 - (list.length - 1) / 2) * 1.7; for (let i = 0; i < 14 && i * 3 < g.d.length; i++) { const w = Math.cos(i / 13 * Math.PI / 2); g.d[i * 3] += px * o * w; g.d[i * 3 + 2] += pz * o * w } });
    tags = list.map(g => String(g.num));
    title = 'Pick a marble';
    caption = `Pick a number before they start. No switching. These are real players' best runs on ${when}'s Daily Marble track. Comment your pick 👇 #dailymarble #marblerace #pickone #marblerun #satisfying #gaming #fyp #foryou #browsergame #race`;
  } else if (FORMAT === 'finish') {
    /* the closest finish in the top 10 */
    /* #1 vs #2; only if first place was won by more than a second, the closest pair in the top 10 instead */
    let bi = 0; if (G[1].real - G[0].real > 1.0) for (let i = 0; i < Math.min(9, G.length - 1); i++) if (G[i + 1].real - G[i].real < G[bi + 1].real - G[bi].real) bi = i;
    list = [G[bi], G[bi + 1]]; tags = [list[0].name, list[1].name];
    const gap = (list[1].real - list[0].real).toFixed(2), place = bi === 0 ? 'first place' : 'P' + (bi + 1);
    title = `${gap} seconds for ${place}`;
    caption = `${list[0].name} vs ${list[1].name}: ${gap} seconds apart for ${place} on ${when}'s Daily Marble track. Real runs by real players. Who are you picking? #dailymarble #photofinish #marblerace #satisfying #gaming #fyp #foryou #close #race`;
    list.gap = gap; list.place = place;
  } else if (FORMAT === 'pov') {
    list = [G[1], G[0]]; tags = ['you', G[0].name];   /* follow #2 */
    const gap = (G[1].real - G[0].real).toFixed(2);
    title = `POV: ${gap}s from first`;
    caption = `POV: you're ${gap} seconds off first place on Daily Marble. A new track every day, same track for everyone. Could you find the extra ${gap}? #dailymarble #pov #marblerace #gaming #fyp #foryou #sotilted #race`;
    list.gap = gap;
  } else if (FORMAT === 'swarm') {
    list = G.slice(0, 80); tags = list.map((g, k) => k === 0 ? g.name : null);
    title = `Every run ${when}, at once`;
    caption = `Every player's best run on ${when}'s Daily Marble track, all racing at the same time. ${W.name} came out on top. Where would you finish? #dailymarble #marblerace #satisfying #oddlysatisfying #gaming #fyp #foryou #race`;
  } else if (FORMAT === 'devlog') {
    list = G; tags = G.map(() => null);   /* the captions name each marble; floating tags would collide with them */
    title = `Day ${dayN} of building a game until it goes viral`;
    caption = `Day ${dayN} of building a browser game until it goes viral. Today: ${DEV.text}. Play free at ${SITE}, a new track every day. #gamedev #indiedev #buildinpublic #devlog #dailymarble #gaming #fyp #foryou #marblerace #browsergame`;
  } else if (FORMAT === 'reply') {
    list = [W]; tags = [null];
    title = `Reply to @${REPLY.user || 'a comment'}`;
    caption = `Replying to ${REPLY.user ? '@' + REPLY.user : 'a comment'}: "${REPLY.text}". Today's fastest run on Daily Marble is ${fmt(W.real)}s. Prove it. Free in your browser, link in bio. #dailymarble #reply #challenge #marblerace #gaming #fyp #foryou #browsergame #race`;
  } else if (FORMAT === 'secret') {
    list = G; tags = [null];
    title = `This map hides more than ${trk.shortcuts} shortcuts`;
    caption = `Today's Daily Marble map says it has ${trk.shortcuts} shortcuts. It's hiding more than that. Find them all and the fastest time is yours. Free in your browser, link in bio. #dailymarble #shortcut #secret #hidden #marblerace #gaming #fyp #foryou #browsergame #race`;
  } else {
    list = G; tags = [null];
    title = 'New track just dropped';
    caption = `Day ${trk.map} on Daily Marble: ${trk.name}, ${trk.km} km, ${trk.cps} checkpoints${trk.shortcuts ? ', ' + trk.shortcuts + ' hidden shortcuts' : ''}. Everyone gets the same track for 24 hours. Fastest time wins. Free in your browser, link in bio. #dailymarble #newtrack #marblerace #gaming #fyp #foryou #browsergame #race`;
  }
  if (['pick', 'finish', 'pov', 'swarm', 'reply'].includes(FORMAT)) caption = caption.replace(' #', ' Top 3 every day get a shoutout in our videos. #');
  const racers = list.map((g, k) => Object.assign({}, g, { tag: tags[k] || null }));
  if (FORMAT === 'pov') racers[0].name = 'You';

  /* ---------- overlay: TikTok-style captions, standings, lineup ---------- */
  const an = fontFile('@fontsource/anton', 'anton-latin-400-normal.woff2'), ab = fontFile('@fontsource/archivo-black', 'archivo-black-latin-400-normal.woff2');
  const ff = (n, buf) => buf ? `@font-face{font-family:${n};src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2')}` : '';
  await p.addStyleTag({ content: `${ff('AN', an)}${ff('AB', ab)}
#tops,#hud,#done,#menu,#intro,#touch,#count,#ctlTip,.panel,#consent,#beatBan,#supT,#mini{display:none!important}
/* only the 3D scene and this video's own overlay: no website banners, notices or buttons ever */body>*:not(#c):not(#ov):not(#tt):not(#v){display:none!important}
#v{position:fixed;top:0;bottom:0;left:11%;right:11%;pointer-events:none;z-index:50;color:#fff;font-family:AB,'Arial Black',sans-serif}
#cap{position:absolute;left:0;right:0;top:22%;text-align:center;font:400 50px/1.06 AN,Impact,sans-serif;text-transform:uppercase}
#cap span{display:inline-block;margin:0 .2em;-webkit-text-stroke:8px #000;paint-order:stroke fill;text-shadow:0 5px 0 #000;transform-origin:50% 70%}
#cap span.y{color:#ffd23f}#cap{font-size:44px}#cap.big{font-size:80px}
#sub{position:absolute;left:0;right:0;top:calc(22% + 6px);text-align:center;font:400 22px/1.2 AB,'Arial Black',sans-serif;-webkit-text-stroke:5px #000;paint-order:stroke fill;opacity:0}
#st{position:absolute;left:0;top:15%;display:grid;gap:4px}
#st div{display:flex;align-items:center;gap:7px;background:rgba(10,12,20,.72);padding:4px 10px 4px 6px;border-radius:7px;font:400 15px AB,'Arial Black';min-width:128px}
#st div b{width:18px;text-align:center;font:400 17px AN,Impact}#st div:first-child{background:rgba(242,183,5,.92);color:#111}
#st i{width:16px;height:16px;border-radius:50%;display:block;background-size:cover;flex:none}
#clk{position:absolute;right:0;top:15%;font:400 32px AN,Impact;letter-spacing:.02em;-webkit-text-stroke:5px #000;paint-order:stroke fill}
#url{position:absolute;left:0;right:0;top:69%;text-align:center;font:400 15px AB,'Arial Black';opacity:.85;-webkit-text-stroke:4px rgba(0,0,0,.7);paint-order:stroke fill}
#line{position:absolute;left:0;right:0;top:37%;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;opacity:0}
#line div{background:rgba(10,12,20,.8);border-radius:10px;padding:6px 3px 6px;text-align:center;border:2px solid rgba(255,255,255,.18)}
#line b{display:block;font:400 26px/1 AN,Impact;color:#ffd23f}#line i{display:block;width:28px;height:28px;border-radius:50%;margin:5px auto;background-size:cover}
#line span{display:block;font:400 11px AB,'Arial Black';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#fl{position:absolute;top:0;bottom:0;left:-20%;right:-20%;background:#fff;opacity:0}
#bub{position:absolute;left:0;right:0;top:21%;background:#fff;color:#111;border-radius:18px;padding:14px 16px;box-shadow:0 8px 24px rgba(0,0,0,.3);opacity:0;font:400 15px/1.3 AB,'Arial Black',sans-serif}
#bub b{display:block;font:400 13px AB,'Arial Black';color:#8a8f98;margin-bottom:5px}#bub span{display:block;font:400 22px/1.2 AB,'Arial Black'}` });
  if (FORMAT === 'reply') await p.evaluate(r => { window.__reply = r }, REPLY);
  await p.evaluate(([racers, site, lineup]) => {
    const th = s => window.__dm.thumb(s) || '', LU = racers.map((g, k) => Object.assign({ num: k + 1 }, g)).sort((a, c) => a.num - c.num);
    const d = document.createElement('div'); d.id = 'v';
    d.innerHTML = `<div id="url">${site}</div><div id="st"></div><div id="clk"></div><div id="cap"></div><div id="sub"></div><div id="line">${lineup ? LU.map(g => `<div style="border-color:${g.col || 'rgba(255,255,255,.18)'};background:${g.col ? g.col + '33' : ''}"><b style="${g.col ? 'color:' + g.col : ''}">${g.num || ''}</b><i style="${th(g.skin)}"></i><span></span></div>`).join('') : ''}</div><div id="fl"></div><div id="bub"><b></b><span></span></div>`;
    document.body.append(d);
    if (lineup) d.querySelectorAll('#line span').forEach((s, k) => s.textContent = LU[k].name);
    if (window.__reply) { d.querySelector('#bub b').textContent = window.__reply.user ? 'Reply to @' + window.__reply.user + '\'s comment' : 'Reply to a comment'; d.querySelector('#bub span').textContent = window.__reply.text }
    const TH = racers.map(g => th(g.skin)); let ck = null;
    window.__vf = s => {
      const cap = document.getElementById('cap'), sub = document.getElementById('sub');
      if (s.ck !== ck) { ck = s.ck; cap.className = s.big ? 'big' : ''; cap.innerHTML = ''; (s.words || []).forEach(([w, y]) => { const e = document.createElement('span'); e.textContent = w; if (y) e.className = 'y'; cap.append(e) });
        sub.textContent = s.sub || ''; }
      cap.querySelectorAll('span').forEach((e, i) => { const a = s.ca - i * 0.07 + 0.02; e.style.opacity = a > 0 ? 1 : 0; e.style.transform = `scale(${a > 0 ? 1 + 0.34 * Math.exp(-a * 13) : .6}) rotate(${a > 0 ? -5 * Math.exp(-a * 11) : 0}deg)` });
      sub.style.opacity = s.sub && s.ca > 0.25 ? 1 : 0; sub.style.top = `calc(22% + ${cap.offsetHeight + 8}px)`;
      const st = document.getElementById('st');
      const sk = JSON.stringify(s.st || []);   /* rebuild only when the order changes: the marble pictures are big */
      if (sk !== window.__stk) { window.__stk = sk; st.innerHTML = (s.st || []).map(([pos, k, txt]) => `<div style="${racers[k].col ? 'box-shadow:inset 5px 0 0 ' + racers[k].col : ''}"><b>${pos}</b><i style="${TH[k]}"></i><span></span></div>`).join('');
        st.querySelectorAll('span').forEach((e, i) => e.textContent = s.st[i][2]) }
      document.getElementById('clk').textContent = s.clk || '';
      document.getElementById('line').style.opacity = s.line ? 1 : 0;
      document.getElementById('fl').style.opacity = s.fl || 0;
      document.getElementById('url').style.opacity = s.url === false ? 0 : .85;
      document.getElementById('bub').style.opacity = s.bub ? 1 : 0;
    } }, [racers.map(g => ({ skin: g.skin, name: g.name, num: g.num, col: g.tagCol })), esc(SITE.toUpperCase()), FORMAT === 'pick']);

  /* ---------- live standings from where each marble is on the road ---------- */
  const prog = racers.map(() => 0);
  const posAt = (g, T) => { const i = Math.min(Math.floor(Math.max(0, T) * g.rate), g.d.length / 3 - 1); return [g.d[i * 3], g.d[i * 3 + 2]] };
  const ranking = (T) => {
    racers.forEach((g, k) => { const [x, z] = posAt(g, T); let best = prog[k], bd = 1e18;
      for (let i = Math.max(0, prog[k] - 8); i < Math.min(road.length, prog[k] + 70); i++) { const dd = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; if (dd < bd) { bd = dd; best = i } } prog[k] = best });
    return racers.map((g, k) => k).sort((a, c) => { const da = T >= racers[a].t, dc = T >= racers[c].t; if (da && dc) return racers[a].t - racers[c].t; if (da !== dc) return da ? -1 : 1; return prog[c] - prog[a] || a - c }) };

  /* ---------- cameras ---------- */
  const CH = { mode: null, focus: 1, back: 9, up: 3.8, look: 8 }, LOW = { mode: null, focus: 1, back: 8, up: 3, look: 11 }, SIDE = { mode: 'side', focus: 1, back: 8, up: 2.8, look: 3 },
    WIDE = { mode: null, focus: 1, back: 24, up: 13, look: 12 }, MAP = { mode: 'map' }, FINV = { mode: 'side', focus: 1, back: 14, up: 4.5, look: 4 }, PACK = { mode: null, focus: 40, back: 12, up: 6, look: 8 };
  const setView = (idx, v) => p.evaluate(([i, v]) => window.__dm.bcView(Object.assign({ idx: i, focus: 1 }, v)), [idx, v]);
  const startRace = async (v) => { await p.evaluate(([g, v]) => window.__dm.broadcast(g, { view: v }), [racers, v]); racers.forEach((g, k) => prog[k] = 0) };

  /* ---------- filming ---------- */
  const tmp = path.join(OUT, OUTN + '.part.mp4');
  const ffm = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '21', '-maxrate', '8M', '-bufsize', '16M', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', String(FPS), tmp]);
  ffm.stderr.pipe(process.stderr);
  let f = 0, cap = null, capAt = 0, flash = 0, sub = '';
  const snd = [];   /* per frame: v (rolling speed), ev (gate ticks), fin (finishes), cue (one-off sounds) */
  const say = (text, o = {}) => { const words = text.split(/\s+/).filter(Boolean).map(w => w.startsWith('*') ? [w.slice(1), true] : [w, false]); cap = { words, big: !!o.big, ck: text + '|' + f }; capAt = f === 0 ? -20 : f; sub = o.sub || '' };   /* the opening hook is fully on screen in the very first frame */
  const hush = () => { cap = null; sub = '' };
  const frame = async (simDt, extra = {}) => {
    if (f >= MAX) return false;
    await p.evaluate(s => window.__step(s), simDt);
    const st = await p.evaluate(() => { const s = window.__dm.bc(); return s ? { t: s.t, ls: s.ls || 0, ev: s.ev || 0, fin: s.fin || 0, done: s.done } : { t: 0, ls: 0, ev: 0, fin: 0, done: [] } });
    const st2 = extra.st || null;
    await p.evaluate(s => window.__vf(s), { ck: cap ? cap.ck : null, words: cap ? cap.words : [], big: cap && cap.big, sub, ca: cap ? (f - capAt) / FPS : 0, st: st2, clk: extra.clk || '', line: !!extra.line, fl: flash, url: extra.url, bub: !!extra.bub });
    flash = Math.max(0, flash - 0.25);
    ffm.stdin.write(await p.screenshot({ type: 'jpeg', quality: 90 }));
    snd.push({ v: extra.v != null ? extra.v : (st.t > 0 && !st.done[0] ? st.ls : 0), ev: st.ev - (snd.ev || 0), fin: st.fin - (snd.fin || 0), cue: extra.cue || snd.cueNext || null }); snd.cueNext = null; snd.ev = st.ev; snd.fin = st.fin;
    if (process.env.SHOTS && process.env.SHOTS.split(',').map(Number).includes(f)) fs.writeFileSync(path.join(OUT, OUTN + '-shot' + f + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 82 }));
    f++; if (f % 150 === 0) console.log(FORMAT, 'frame', f, 'race t', st.t.toFixed(1));
    return st };
  const hold = async (sec, extra = {}) => { const n = Math.round(sec * FPS); for (let i = 0; i < n; i++) { const c = i === 0 ? extra.cue : null; if ((await frame(0.0005, Object.assign({}, extra, { cue: c }))) === false) return false } return true };
  const ffwd = async (sec) => { await p.evaluate(s => { const b = window.__dm.bc(); if (window.__dm.bcSeek && b) window.__dm.bcSeek(b.t + s); else { let r = s; while (r > 0) { window.__step(Math.min(r, 0.5)); r -= 0.5 } } }, sec); await p.evaluate(() => window.__adv(16)) };
  const clockAt = (T) => T > 0 ? fmt(T) : '';
  const standings = (T, k = 6) => { const r = ranking(T); return { r, st: r.slice(0, k).map((idx, i) => [i + 1, idx, (racers[idx].num ? '#' + racers[idx].num + ' ' : '') + racers[idx].name]) } };

  /* the race itself: sped up, a cut every ~2 s, lead changes called out, slow-motion finish */
  const race = async (o) => {
    const speed = o.speed || 1.35, fin = o.fin || [W.t], slowA = Math.min(...fin) - 0.9, slowB = Math.max(...fin) + 0.35;
    let T = -9, nextCut = 0, lastLead = -1, leadCd = 0, k = 0, doneAt = -1, called = false, cand = -1, candF = 0;
    /* a steady shot order (rotated by day): the overview shots only early in the race, so the end always stays close on the action */
    const views = o.views || [CH, SIDE, MAP, LOW, WIDE, CH, SIDE, LOW, WIDE, CH]; k = Math.floor(rnd() * 3);
    const okView = (v, T) => !((v === MAP && T > W.t * 0.45) || (v === PACK && T > W.t * 0.3));
    while (true) {
      const slow = T > slowA && T < slowB;
      const sec = f / FPS, { r, st } = standings(Math.max(0, T), o.rows || 6), lead = r[0];
      let cue = null;
      /* lead change: caption, flash, whoosh and a cut to the new leader */
      /* a new leader only counts once it has held the lead for half a second and is clearly ahead (side by side flickers) */
      if (lead !== cand) { cand = lead; candF = f }
      const held = f - candF >= 15 && (r.length < 2 || prog[r[0]] - prog[r[1]] >= 2 || T >= racers[r[0]].t);
      if (o.leadCalls !== false && T > 1.5 && T < slowA - 0.5 && lastLead >= 0 && held && lead !== lastLead && sec > leadCd) {
        say(pickOne(['*lead change', '*new leader', 'and *' + racers[lead].name.split(' ')[0] + ' takes it']), { sub: racers[lead].name + ' in front' }); cue = 'whoosh'; leadCd = sec + 3; flash = 0.3;
        if (o.follow == null) await setView(lead, o.cam || LOW); nextCut = sec + 2.2 }
      if (lastLead < 0 || held) lastLead = lead;
      if (o.steady !== false) { if (!called) { called = true; await setView(o.follow != null ? o.follow : lead, o.cam || LOW) } }
      else if (!slow && sec >= nextCut && T < slowA - 1.2) {
        let v = views[k++ % views.length]; for (let g = 0; g < views.length && !okView(v, T); g++) v = views[k++ % views.length];
        const tgt = v === MAP || v === PACK ? 0 : (rnd() < 0.75 || r.length < 2 ? lead : r[1]);
        await setView(o.follow != null ? o.follow : tgt, v); nextCut = sec + (v === MAP || v === WIDE ? 2.0 : 2.3) + rnd() * 0.9 }
      if (o.steady === false && T >= slowA - 1.2 && !called) { called = true; await setView(o.follow != null ? o.follow : lead, o.finishView || FINV); if (o.onFinal) await o.onFinal() }
      if (cap && sec - capAt / FPS > (o.capHold || 2.2) && !o.keepCap) hush();
      const st2 = await frame(slow ? speed / FPS / 3 * (o.slowMul || 1) : speed / FPS, { st: o.rows === 0 ? null : st, clk: clockAt(T), cue, line: false });
      if (st2 === false) return false;
      T = st2.t;
      if (doneAt < 0 && fin.every(x => T >= x)) { doneAt = f; if (o.onDone) await o.onDone() }
      if (doneAt >= 0 && f - doneAt >= (o.after || 0.6) * FPS) return true;
      if (f > FPS * 120) return true;
    } };

  /* ---------- the formats ---------- */
  if (FORMAT === 'pick') {
    await startRace(Object.assign({}, PACK, { back: 19, up: 14, look: 2 }));
    await p.evaluate(() => window.__adv(16));
    say(pickOne(['*pick one before they start', '*pick a marble. no switching', 'which one *wins?']), { sub: 'comment your number' });
    if (!(await hold(2.3, { line: true }))) return finish();
    for (const n of ['3', '2', '1']) { say('*' + n, { big: true }); if (!(await hold(0.42, { line: true, cue: 'beep' }))) return finish() }
    await ffwd(1.15); say('*go', { big: true });
    snd.cueNext = 'go';
    const ok = await race({ fin: [W.t, ...(racers[1].t - W.t < 0.6 ? [racers[1].t] : [])], onDone: async () => { const gap = (G[1].real - W.real).toFixed(2); say(`*#${W.num || 1} ${W.name} *wins`, { sub: `by ${gap}s` }); flash = 0.3; snd.cueNext = 'win' } , after: 1.7, capHold: 1.4 });
    if (ok && !LIVE && G.length >= 3) { say(`shoutout *${G[0].name}, *${G[1].name} & *${G[2].name}`, { sub: `${when}'s top 3` }); await hold(1.6, { st: null }) }
    if (ok) { say('did you *pick right?', { sub: 'comment your number ↓' }); await hold(1.5, { st: null }) }
  } else if (FORMAT === 'finish') {
    const [A, B] = racers; await startRace(LOW); await ffwd(1.2 + A.t - 1.15);
    say(`*${list.gap} seconds`, { big: false, sub: 'for ' + list.place });
    await setView(0, LOW);
    let T = 0; for (let i = 0; i < 2.1 * FPS; i++) { const s = await frame(1 / FPS / 3, { cue: i === 0 ? 'hit' : null, clk: '' }); if (s === false) return finish(); T = s.t }
    say('watch it from the *start'); flash = 0.9;
    await startRace(LOW); await ffwd(1.2);
    await race({ speed: 1.55, fin: [A.t, B.t], rows: 2, leadCalls: true, slowMul: 0.8, onDone: async () => { say(`*${A.name} by ${list.gap}`, { sub: B.name + ', so close' }); flash = 0.6; snd.cueNext = 'win' }, after: 1.6, capHold: 1.6 });
    say('who did you *have?', { sub: 'comment ↓' }); await hold(1.2);
  } else if (FORMAT === 'pov') {
    await startRace(LOW); await ffwd(1.2);
    say(`pov: you're *${list.gap}s from *first`); let first = true;
    await race({ follow: 0, rows: 2, views: [LOW, LOW, CH, SIDE, LOW, CH], leadCalls: false, capHold: 3.5, finishView: LOW, fin: [racers[0].t, racers[1].t], onDone: async () => { say('*so close', { sub: `${list.gap} seconds` }); flash = 0.5; snd.cueNext = 'hit' }, after: 1.4 });
    say('could you find *' + list.gap + 's?', { sub: SITE }); await hold(1.3);
  } else if (FORMAT === 'swarm') {
    await startRace({ mode: null, focus: 1, back: 24, up: 15, look: 12 }); await ffwd(1.0);
    say(`every run ${when}. *at the same time`, { sub: `${G.length} racers. one track.` });
    await race({ speed: 1.45, rows: 3, cam: { mode: null, focus: 1, back: 24, up: 15, look: 12 }, leadCalls: false, capHold: 2.6, onFinal: async () => { say(`*${W.name} wins`, { sub: fmt(W.real) + 's' }) }, after: 2.0 });
    say('where would *you finish?', { sub: SITE }); await hold(1.3);
  } else if (FORMAT === 'devlog') {
    await startRace(LOW); await ffwd(1.2 + 1.0);
    say(`*day ${dayN} of building a game`, { sub: 'until it goes viral' });
    const intro = [[`today: *${DEV.text}`, '']];
    let k = 0, nextCut = 0, nextCap = 2.6, ci = 0, shown = 0; const views = [LOW];
    while (true) {
      const sec = f / FPS;
      if (sec >= nextCap && ci < intro.length) { say(intro[ci][0], { sub: intro[ci][1] }); ci++; nextCap = sec + Math.max(2.4, intro[ci - 1][0].split(' ').length * 0.32) }
      if (sec >= nextCut && sec >= 2.6) { const idx = k % racers.length; await setView(idx, views[k % views.length]);
        if (ci >= intro.length && sec >= nextCap) { say('*' + racers[idx].name, { sub: racers[idx].myst ? racers[idx].myst.toLowerCase() + ' marble' : '' }); shown++ } k++; nextCut = sec + 1.8 }
      const st = await frame(1.6 / FPS, { st: null, v: 26 }); if (st === false) break;
      if (sec > 4 && (shown >= racers.length || sec > 22)) break }
    say(`follow for *day ${dayN + 1}`, { sub: SITE }); await hold(1.6);
  } else if (FORMAT === 'reply') {
    await startRace(LOW); await ffwd(1.2);
    await hold(2.6, { bub: true, st: null });
    say('*prove it', { sub: `beat ${fmt(W.real)}s` }); flash = 0.25; snd.cueNext = 'whoosh';
    await race({ follow: 0, rows: 0, views: [LOW, CH, SIDE, MAP, LOW, WIDE], leadCalls: false, capHold: 2.2, fin: [W.t], onDone: async () => { say(`*${fmt(W.real)}s`, { sub: 'to beat today' }); snd.cueNext = 'win' }, after: 1.2 });
    say('your turn', { sub: SITE }); await hold(1.4);
  } else if (FORMAT === 'secret') {
    await startRace(LOW); await ffwd(1.2 + 1.5);
    const lines = [[`the map says *${trk.shortcuts} shortcuts`, trk.name], ['*there are more', ''], ['some are *really hidden', ''], ['can you find *all of them?', SITE]];
    let li = 0, nextLine = 0, nextCut = 0, k = 0; const views = [LOW];
    while (true) {
      const sec = f / FPS;
      if (sec >= nextLine && li < lines.length) { say(lines[li][0], { sub: lines[li][1] }); if (li === 1) { flash = 0.25; snd.cueNext = 'hit' } li++; nextLine = sec + 2.4 }
      if (sec >= nextCut) { await setView(0, views[k++ % views.length]); nextCut = sec + 1.6 }
      const st = await frame(2.0 / FPS, { st: null, v: 30 }); if (st === false) break;
      if (st.t >= racers[0].t - 0.2 || li >= lines.length && sec > nextLine) break }
    say('*race it free today', { sub: SITE }); await hold(1.4);
  } else {
    /* drop: open already moving, low and fast */
    await startRace(LOW); await ffwd(1.2 + 1.5);
    const lines = [[`*new track *just dropped`, `day ${trk.map}`], [`${trk.km} km`, trk.name], [`${trk.cps} checkpoints`, ''], ...(trk.shortcuts ? [[`*${trk.shortcuts} hidden *shortcuts`, 'can you find them?']] : []),
      [`*same track for *everyone`, ''], [`*24 hours to be the fastest`, SITE]];
    let li = 0, nextLine = 0, nextCut = 0, k = 0; const views = [LOW];
    while (true) {
      const sec = f / FPS;
      if (sec >= nextLine && li < lines.length) { say(lines[li][0], { sub: lines[li][1] }); li++; nextLine = sec + 2.3 }
      if (sec >= nextCut) { await setView(0, views[k++ % views.length]); nextCut = sec + 1.7 }
      const s = await frame(2.1 / FPS, { st: null, v: 30 }); if (s === false) break;
      if (s.t >= racers[0].t - 0.2 || li >= lines.length && sec > nextLine) break }
    say('*race it free today', { sub: SITE }); await hold(1.4);
  }
  return finish();

  async function finish() {
    ffm.stdin.end(); await new Promise(r => ffm.on('close', r)); await b.close();
    const dur = f / FPS;
    /* sound: game sounds + music. The -nomusic copy is for adding a trending sound inside TikTok. */
    const evf = path.join(OUT, OUTN + '-sfx.json'), sfx = path.join(OUT, OUTN + '-sfx.wav'), mus = path.join(OUT, OUTN + '-music.wav');
    fs.writeFileSync(evf, JSON.stringify(snd)); execFileSync('python3', [path.join(__dirname, 'sfx.py'), evf, sfx]);
    const style = process.env.MUSIC_STYLE || pickOne(['glide', 'glide', 'sleigh', 'drive']);
    try { execFileSync('python3', [path.join(__dirname, 'music2.py'), style, mus, String(Math.ceil(dur + 1)), String(seed % 1000)]) } catch (e) { execFileSync('python3', [path.join(__dirname, 'music.py'), mus, String(Math.ceil(dur + 1))]) }
    const fade = `afade=t=out:st=${Math.max(0, dur - 0.6).toFixed(2)}:d=0.6`;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', sfx, '-i', mus, '-filter_complex', `[1:a]volume=0.9[s];[2:a]volume=0.55[m];[s][m]amix=inputs=2:normalize=0:duration=first,${fade}[a]`,
      '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', path.join(OUT, OUTN + '.mp4')]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', sfx, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-af', fade, '-shortest', '-movflags', '+faststart', path.join(OUT, OUTN + '-nomusic.mp4')]);
    fs.unlinkSync(tmp);
    fs.writeFileSync(path.join(OUT, OUTN + '.json'), JSON.stringify({ mode: OUTN, format: FORMAT, date: DAY, live: LIVE, title, caption, pin: `Play free in your browser: ${SITE} · a new track every day at midnight ET · top 3 every day get a shoutout`, music: style, seconds: +dur.toFixed(1), track: trk,
      top: G.slice(0, 3).map(g => ({ name: g.name, time: fmt(g.real) })) }, null, 2));
    console.log('done', FORMAT, f, 'frames', dur.toFixed(1) + 's');
    process.exit(0);
  }
})().catch(e => { console.error(e); process.exit(1) });
