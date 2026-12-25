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
     country ten flag marbles, one tight pack: every few seconds last place is OUT, the last two race for the line (countries.js;
             an animation on today's track, called by the sportscaster when there is a voice; wins kept in country-cup.json)
     reply   a reply to a viewer's comment (REPLY_USER, REPLY_TEXT): today's fastest run, "prove it"
   New formats that talk (not on any schedule yet; voice lines from voice.js, made as each moment happens):
     call    the colour race, called live by a British sportscaster (lead changes, the finish, the Color Cup story)
     glowup  "try 1 vs try N": the winner's first finished run races their best one, told by a nature-documentary narrator
     crown   how first place changed hands through the day: every run that took #1, raced together, told like a movie trailer
   Env: DAY (race day, default yesterday), LIVE=1 (today's race, still going), OUTN (file name, default FORMAT),
        SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_DOMAIN, FAKE_GHOSTS, LOCAL_THREE, MAX_FRAMES, SHOTS, MUSIC_STYLE
        KOKORO_DIR (voice for call/glowup/crown), SCALE (pixel ratio, default 2 = 1080x1920; 1 for quick previews),
        FAKE_NOW (YYYY-MM-DD: previews only, the page and the date maths act as if it is noon on that day in New York)
        CUP_FILE (previews only: a local color-cup.json instead of the one in the video bucket)
        COS=1 (show cosmetics that are still switched off for players: window.__DM_COS, for teasers before an update ships)
        Big-update videos (FORMAT=devlog): TEASE=1 (sneak peek, whispered) or LAUNCH=1 (the new marbles' first race, called live),
        DEV_TEXT / DEV_SKINS (comma list of marble ids) instead of that day's data/devlog.json line
   Writes out/<OUTN>.mp4 (music + sounds), out/<OUTN>-nomusic.mp4 (sounds only, to add a trending sound in TikTok), out/<OUTN>.json */
const { chromium } = require('playwright');
const { onTrack } = require('./ontrack');
const { clean: cleanName } = require('./names');
let createClient; try { ({ createClient } = require('@supabase/supabase-js')) } catch (e) { }
const fs = require('fs'), path = require('path'), { spawn, execFileSync } = require('child_process');
const { makeVoice, margin, secs } = require('./voice');
const CTRY = require('./countries'), FASTDRAW = require('./fastdraw');

const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'out');
fs.mkdirSync(OUT, { recursive: true });
const FAKE_NOW = /^\d{4}-\d\d-\d\d$/.test(process.env.FAKE_NOW || '') ? process.env.FAKE_NOW : null;   /* previews of a day that hasn't come yet */
const nyDate = (off) => { const d = FAKE_NOW ? new Date(FAKE_NOW + 'T12:00:00') : new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); d.setDate(d.getDate() + off); return d };
const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const LIVE = process.env.LIVE === '1';
const DAY = process.env.DAY || key(nyDate(LIVE ? 0 : -1));
const runId = g => DAY + ':' + (+g.real).toFixed(3);   /* a run is known by its day and time, the same in the studio's films: no names in the public files */
let FORMAT = process.env.FORMAT || 'pick';
const OUTN = process.env.OUTN || FORMAT;
const SITE = process.env.SITE_DOMAIN || 'dailymarble.net';
/* pick-a-colour races: one marble per colour, the same six every day (the Jelle's Marble Runs format): [name, colour, emoji, text on it] */
const COLORS = [['RED', '#E53935', '\u{1F534}', '#fff'], ['ORANGE', '#FB8C00', '\u{1F7E0}', '#111'], ['YELLOW', '#FDD835', '\u{1F7E1}', '#111'], ['GREEN', '#43A047', '\u{1F7E2}', '#fff'], ['BLUE', '#1E88E5', '\u{1F535}', '#fff'], ['PURPLE', '#8E24AA', '\u{1F7E3}', '#fff']];
const FPS = 30, MAX = +process.env.MAX_FRAMES || 1e9, DRY = +process.env.DRY || 0;   /* DRY=20: draw only every 20th frame, as pictures, to check the framing without filming */
const fmt = (t) => t < 60 ? t.toFixed(2) : Math.floor(t / 60) + ':' + (t % 60 < 10 ? '0' : '') + (t % 60).toFixed(2);
const esc = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const skip = (why) => { console.log('skip', FORMAT, why); fs.writeFileSync(path.join(OUT, OUTN + '.json'), JSON.stringify({ mode: OUTN, date: DAY, skip: why })); process.exit(0) };
/* a different but repeatable choice each day (camera order, wording, music) */
let seed = [...(DAY + FORMAT + (LIVE ? 'live' : ''))].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) || 1;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const pickOne = (a) => a[Math.floor(rnd() * a.length)];
const hrsLeft = () => { const ny = nyDate(0); return Math.max(1, 24 - ny.getHours() - (ny.getMinutes() > 30 ? 1 : 0)) };
const fontFile = (pkg, file) => { for (const base of [ROOT, process.cwd(), __dirname]) { try { return fs.readFileSync(require.resolve(pkg + '/files/' + file, { paths: [base] })) } catch (e) { } } return null };

(async () => {
  /* ---------- who raced (each player's best run, as they really drove it) ---------- */
  let G = [];
  /* the Color Cup: wins per colour across every pick-a-colour race, kept in the public video bucket (written after upload) */
  let CUP = null; try { if (process.env.CUP_FILE) CUP = JSON.parse(fs.readFileSync(process.env.CUP_FILE, 'utf8')); else if (process.env.SUPABASE_URL) { const r = await fetch(process.env.SUPABASE_URL.replace(/\/$/, '') + '/storage/v1/object/public/daily/color-cup.json?t=' + Date.now()); if (r.ok) CUP = await r.json() } } catch (e) { }
  const cupLine = () => 'color cup · race ' + (((CUP && CUP.races) || 0) + 1);
  /* the Color Cup as a running season, so every colour race continues a story (a streak, a drought, a leader, a rematch)
     and its hook and title come from that story; the kind used last time is skipped, so back-to-back videos differ */
  const hexOf = c => (COLORS.find(x => x[0] === c) || [0, '#fff'])[1];
  const cupStory = () => {
    const races = (CUP && CUP.races) || 0, W = (CUP && CUP.wins) || {}, H = ((CUP && CUP.hist) || []), hist = H.map(h => h.color);
    const order = COLORS.map(c => [c[0], W[c[0]] || 0]).sort((a, b) => b[1] - a[1] || (rnd() - .5)), cands = [];
    if (hist.length >= 2) { const c = hist[hist.length - 1]; let k = 0; for (let i = hist.length - 1; i >= 0 && hist[i] === c; i--) k++;
      if (k >= 2) cands.push({ kind: 'streak', w: 5 + k, c, k, hook: `*${c} won the last ${k}`, sub: `${k + 1} in a row?`, title: `Can anyone stop ${c}? ${k} wins in a row` }) }
    if (order[0][1] >= 2 && order[0][1] > order[1][1]) cands.push({ kind: 'leader', w: 3, c: order[0][0], hook: `*${order[0][0]} leads the color cup`, sub: `${order[0][1]} wins · ${order[1][0].toLowerCase()} has ${order[1][1]}`, title: `${order[0][0]} leads the Color Cup with ${order[0][1]} wins` });
    if (order[0][1] >= 1 && order[0][1] === order[1][1]) cands.push({ kind: 'tie', w: 3, c: order[0][0], c2: order[1][0], hook: `*${order[0][0]} and *${order[1][0]} are tied`, sub: `${order[0][1]} wins each · race ${races + 1}`, title: `${order[0][0]} and ${order[1][0]} are tied at the top` });
    const zero = order.filter(x => x[1] === 0).map(x => x[0]);
    if (races >= 4 && zero.length) { const c = zero[Math.floor(rnd() * zero.length)]; cands.push({ kind: 'drought', w: 4, c, hook: `*${c} has never won`, sub: `${races} races · is today the day?`, title: `${c} has never won a Color Cup race. Today?` }) }
    const last = H[H.length - 1]; if (last && last.by != null && last.by < 0.15) cands.push({ kind: 'rematch', w: 3, c: last.color, hook: `last race: *${last.color} by ${(+last.by).toFixed(2)}s`, sub: 'rematch', title: `${last.color} won the last one by ${(+last.by).toFixed(2)}s. Rematch` });
    const pool = cands.filter(c => c.kind !== (CUP && CUP.lastStory)), use = pool.length ? pool : cands;
    if (!use.length) return { kind: 'race', hook: races ? `color cup race *${races + 1}` : 'race *1 of the color cup', sub: 'pick a color before the gate', title: races ? `Color Cup race ${races + 1}: pick your color` : 'Color Cup race 1: pick your color' };
    let tot = use.reduce((a, c) => a + c.w, 0), x = rnd() * tot; for (const c of use) { x -= c.w; if (x <= 0) return c } return use[0] };
  /* what the result means for the season, for the winner card */
  const storyEnd = (st, win, W) => { const n = ((W || {})[win] || 0) + 1;
    if (st.kind === 'streak') return win === st.c ? `${st.c} makes it ${st.k + 1} in a row!` : `streak over! ${win} now has ${n}`;
    if (st.kind === 'drought' && win === st.c) return `${win}'s first ever win!`;
    if (st.kind === 'tie') return win === st.c || win === st.c2 ? `${win} takes the lead · ${n} wins` : `${win} now has ${n}`;
    return `${win} now has ${n} win${n > 1 ? 's' : ''}` };
  const DEVSTART = process.env.DEVLOG_START || '2026-12-11';
  let DEV = null; if (FORMAT === 'devlog') { try { DEV = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'devlog.json'), 'utf8'))[DAY] || null } catch (e) { }
    if (process.env.DEV_TEXT || process.env.DEV_SKINS) DEV = { text: process.env.DEV_TEXT || (DEV && DEV.text) || 'new marbles', skins: (process.env.DEV_SKINS || '').split(',').map(x => x.trim()).filter(Boolean) };
    if (!DEV) FORMAT = 'swarm' }
  const TEASE = FORMAT === 'devlog' && process.env.TEASE === '1', LAUNCH = FORMAT === 'devlog' && process.env.LAUNCH === '1' && !TEASE;
  const REPLY = { user: (process.env.REPLY_USER || '').replace(/^@/, '').replace(/[^\w.]/g, '').slice(0, 24), text: (process.env.REPLY_TEXT || '').replace(/\s+/g, ' ').trim().slice(0, 90) };
  if (FORMAT === 'reply' && !REPLY.text) FORMAT = 'pov';
  if (!['drop', 'secret', 'devlog', 'country'].includes(FORMAT)) {
    let rows;
    if (process.env.FAKE_GHOSTS) rows = JSON.parse(fs.readFileSync(process.env.FAKE_GHOSTS, 'utf8')).rows;
    else { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const c = await sb.rpc('get_top_ghosts', { p_day: DAY, p_limit: 100 }); if (c.error) throw c.error; rows = c.data }
    G = (rows || []).filter(r => r.ghost && Array.isArray(r.ghost.d) && r.ghost.d.length >= 30).map(r => ({
      d: r.ghost.d.slice(), rate: 10, t: (r.ghost.d.length / 3 - 1) / 10, skin: r.skin || 'silver', name: ((n) => /[a-z0-9]/i.test(n) ? n : 'Racer')([...cleanName(r.name || 'Racer')].slice(0, 14).join('')), real: r.best_t, uid: r.user_id, raw: r.name }));
    /* NAMES=approved (the schedule): a player's name is only shown when the owner approved it. Everyone else races as their colour or their marble */
    if (process.env.NAMES === 'approved') { const ok = new Set(); if (!process.env.FAKE_GHOSTS) { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }), a = await sb.rpc('approved_video_names'); for (const n of (!a.error && a.data) || []) ok.add(n.user_id + '|' + n.name) } let shown = 0; for (const g of G) if (!ok.has(g.uid + '|' + g.raw)) g.anon = true; else shown++; console.log('approved names in this video:', shown, 'of', G.length) }
    G.sort((a, b) => a.real - b.real);
    /* "Racer" twice reads as a bug: number the unnamed ones */
    { let n = 0; const dup = G.filter(g => /^racer$/i.test(g.name)).length > 1; if (dup) G.forEach(g => { if (/^racer$/i.test(g.name)) g.name = 'Racer ' + (++n) }) }
    if ((FORMAT === 'pick' || FORMAT === 'call') && G.length < 3) FORMAT = G.length >= 2 ? 'finish' : 'pov';
    if ((FORMAT === 'finish' || FORMAT === 'pov') && G.length < 2) skip('not enough runs');
    if (FORMAT === 'swarm' && G.length < 5) FORMAT = G.length >= 3 ? 'pick' : 'finish';
    if (FORMAT === 'reply' && G.length < 1) skip('no runs today');
    if (G.length < (FORMAT === 'reply' ? 1 : 2)) skip('not enough runs');
  }

  /* no caster voice (the download failed): make the silent colour race instead of promising a call nobody can hear */
  if (FORMAT === 'call' && !makeVoice('caster', OUT, 'probe').line('Ready.')) { console.log('call: no voice; making the silent colour race'); FORMAT = 'pick' }
  /* glowup and crown tell a story from the day's single attempts (who finished when, and how fast), not only each
     player's best: they read the attempts table (the nightly recap already does), in order, finished runs only */
  let ATT = [];
  if (FORMAT === 'glowup' || FORMAT === 'crown') {
    if (process.env.FAKE_GHOSTS) ATT = (JSON.parse(fs.readFileSync(process.env.FAKE_GHOSTS, 'utf8')).attempts || []).map((a, i) => Object.assign({ id: i + 1 }, a));
    else { const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      /* the light columns for every attempt first; the paths only for the few runs the video shows */
      const a = await sb.from('attempts').select('id,user_id,t,done,created_at,x:d->0,z:d->2').eq('day', DAY).order('id').limit(20000);
      if (a.error) console.log('attempts:', a.error.message); else ATT = a.data || [];
      ATT.fetchPaths = async (ids) => { if (!ids.length) return; const r = await sb.from('attempts').select('id,d').in('id', ids); if (r.error) throw r.error; const m = new Map(r.data.map(x => [x.id, x.d])); for (const x of ATT) if (m.has(x.id)) x.d = m.get(x.id) } }
    { const fp = ATT.fetchPaths, all = ATT.length; ATT = onTrack(ATT, G.map(g => ({ ghost: { d: g.d } }))); if (fp) ATT.fetchPaths = fp; if (ATT.length < all) console.log('attempts left out:', all - ATT.length, 'of', all) }   /* another track (an old copy of the game) */
    if (!ATT.fetchPaths) ATT.fetchPaths = async () => { };
  }
  const nameOf = uid => { const g = G.find(x => x.uid && x.uid === uid); return g ? g.name : 'Racer' };
  const clockOf = (iso) => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) };
  const runOf = (a, extra) => Object.assign({ d: a.d.slice(), rate: 10, t: (a.d.length / 3 - 1) / 10, skin: 'silver', real: +a.t, uid: a.user_id, name: nameOf(a.user_id) }, extra || {});
  /* glowup: the day's winner (or the top-5 player who improved the most) on their first finished try vs their best */
  let GLOW = null;
  if (FORMAT === 'glowup') {
    const cands = [];
    for (const g of G.slice(0, 5)) { const mine = ATT.filter(a => a.user_id === g.uid), fins = mine.filter(a => a.done);
      if (fins.length < 2 || !mine[0].done) continue; const first = fins[0], bestI = mine.reduce((bi, a, i) => a.done && (bi < 0 || +a.t < +mine[bi].t) ? i : bi, -1);
      const gain = +first.t - g.real; if (gain < 0.8 || first === mine[bestI] || Math.abs(+mine[bestI].t - g.real) > 0.01) continue;
      cands.push({ g, first, tries: bestI + 1, gain, score: gain + (g === G[0] ? 3 : 0) }) }
    cands.sort((a, c) => c.score - a.score); GLOW = cands[0] || null;
    /* no glow-up today: tell the crown story instead (or, failing that, the photo finish this slot used to make) */
    if (!GLOW) { console.log('glowup: nobody improved enough; trying the crown instead'); FORMAT = 'crown' }
    else { await ATT.fetchPaths([GLOW.first.id]); if (!Array.isArray(GLOW.first.d) || GLOW.first.d.length < 30) { GLOW = null; FORMAT = 'crown' } }
  }
  /* crown: every time first place changed hands, in the order it happened (one run per spell on top: its fastest) */
  let CROWN = null, HANDS = 0;
  if (FORMAT === 'crown') {
    let best = 1e9; const spells = [];
    for (const a of ATT) { if (!a.done || !(+a.t > 0) || +a.t >= best - 1e-6) continue; best = +a.t;
      const last = spells[spells.length - 1]; if (last && last.user_id === a.user_id) spells[spells.length - 1] = Object.assign(a, { took: last.took || last.created_at, tookT: last.tookT || last.t }); else spells.push(a) }
    /* only when the last leader really is the day's #1; HANDS counts every change even when more than 5 leaders */
    const top = spells[spells.length - 1]; CROWN = top && G[0] && top.user_id === G[0].uid && Math.abs(+top.t - G[0].real) < 0.01 ? spells.slice(-5) : []; HANDS = spells.length - 1;
    await ATT.fetchPaths(CROWN.map(a => a.id));
    CROWN = CROWN.filter(a => Array.isArray(a.d) && a.d.length >= 30);
    if (CROWN.length < 2) { console.log('crown: first place never changed hands; making the photo finish instead'); CROWN = null; FORMAT = 'finish'; if (G.length < 2) skip('not enough runs') }
  }

  /* ---------- the game, headless, on a virtual clock ---------- */
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: +process.env.SCALE || 2, timezoneId: 'America/New_York' });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('page error:', e.message));
  if (FAKE_NOW) await p.addInitScript((day) => { const off = Date.parse(day + 'T17:00:00Z') - Date.now(), D = Date;
    class FD extends D { constructor(...a) { if (a.length === 0) super(D.now() + off); else super(...a) } static now() { return D.now() + off } } window.Date = FD }, FAKE_NOW);
  if (process.env.COS === '1') await p.addInitScript(() => { window.__DM_COS = 1 });
  await p.addInitScript(FASTDRAW);
  await p.addInitScript(() => { let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt;
    window.__adv = ms => { vt += ms; const fs = q.splice(0); for (const f of fs) f(vt) };
    try { localStorage.setItem('dm-mus', 'false'); localStorage.setItem('dm-intro', 'true'); localStorage.setItem('dm-q', '"high"'); localStorage.setItem('dm-consent', '"all"') } catch (e) { } });
  if (process.env.LOCAL_THREE) { await p.route(/cdnjs/, r => r.fulfill({ body: fs.readFileSync(process.env.LOCAL_THREE), contentType: 'application/javascript' })); await p.route(/jsdelivr|fonts\.g/, r => r.fulfill({ body: '', contentType: 'text/plain' })) }
  await p.route('**/config.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.DM_SUPABASE=null;' }));
  await p.goto('file://' + path.join(ROOT, 'site', 'index.html'));
  for (let i = 0; i < 60; i++) { await p.evaluate(b => { window.__blind = b; window.__adv(33.33) }, i < 56); await p.waitForTimeout(30) }
  const off = Math.round((new Date(key(nyDate(0)) + 'T12:00:00') - new Date(DAY + 'T12:00:00')) / 864e5);
  if (off) { await p.evaluate(o => window.__dm.setDay(-o), off); for (let i = 0; i < 90; i++) { await p.evaluate(b => { window.__blind = b; window.__adv(33.33) }, i < 86); await p.waitForTimeout(25) } }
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
  /* new-track mornings: nobody has raced it yet, so six colours race it: each rolls the road in its own lane, its pace
     rising and falling along the track so the lead changes, and the finish is close (a few hundredths to a few tenths) */
  const SIM = FORMAT === 'drop' || FORMAT === 'secret';
  const simRace = (nn) => { const cum = [0]; for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
    const total = cum[cum.length - 1], at = (s) => { let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m }
      const u = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]), a = road[lo], c = road[hi], tl = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      return [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, ((a[2] || 0) + ((c[2] || 0) - (a[2] || 0)) * u), -(c[1] - a[1]) / tl, (c[0] - a[0]) / tl] };
    const n = nn || 6, prof = [...Array(n)].map(() => ({ ph: rnd() * 6.283, w: 2 + rnd() * 3, amp: 0.02 + rnd() * 0.025, lp: rnd() * 6.283, lw: 60 + rnd() * 50 }));
    const fac = (q, u) => 1 + q.amp * Math.sin(u * q.w * 6.283 + q.ph);
    const I = prof.map(q => { let a = 0; const N = 2000; for (let k = 0; k < N; k++) a += (total / N) / fac(q, (k + 0.5) / N); return a });
    const T0 = total / 44, m = 0.05 + rnd() * 0.12, order = [...Array(n).keys()].sort(() => rnd() - 0.5), target = [];
    order.forEach((k, r) => target[k] = T0 + (r === 0 ? 0 : m + (r - 1) * (0.08 + rnd() * 0.14)));
    return prof.map((q, k) => { const base = I[k] / target[k], d = []; let sd = 0, t = 0, next = 0;
      /* sampled 30 times a second, so the finish order on screen is exactly the order of the times */
      let tf = 0; while (sd < total) { if (t >= next - 1e-9) { const w = at(Math.min(sd, total)), lane = 2.6 * Math.sin(sd / q.lw + q.lp) * Math.min(1, sd / 40); d.push(w[0] + w[3] * lane, w[2] + 1, w[1] + w[4] * lane); next += 1 / 30 }
        const v = base * fac(q, sd / total); if (sd + v * 0.005 >= total && !tf) tf = t + (total - sd) / v; sd += v * 0.005; t += 0.005 }
      const w = at(total); d.push(w[0], w[2] + 1, w[1]);
      return { d, rate: 30, t: (d.length / 3 - 1) / 30, skin: 'silver', name: '', real: tf || t } }) };
  if (SIM) G = simRace().sort((a, c) => a.t - c.t);
  /* country knockout: who is in it (the biggest marble-race audiences most days, the rest take turns), and the race */
  let KO = null, CC = null;
  if (FORMAT === 'country') {
    try { if (process.env.SUPABASE_URL) { const r = await fetch(process.env.SUPABASE_URL.replace(/\/$/, '') + '/storage/v1/object/public/daily/country-cup.json?t=' + Date.now()); if (r.ok) CC = await r.json() } } catch (e) { }
    CC = CC || { races: 0, wins: {}, hist: [] };
    const seen = new Map(); (CC.hist || []).slice(-6).forEach((h, i) => (h.ids || []).forEach(c => seen.set(c, i + 1)));
    const lastWin = CC.hist && CC.hist.length ? CC.hist[CC.hist.length - 1].country : null, ids = ['USA'];
    if (lastWin && lastWin !== 'USA') ids.push(lastWin);   /* the champion always defends */
    const big = ['IND', 'BRA', 'IDN', 'PHL'].filter(c => !ids.includes(c)).sort(() => rnd() - 0.5).slice(0, 2); ids.push(...big);
    const rest = CTRY.CODES.map(c => c[0]).filter(c => !ids.includes(c)).map(c => [c, (seen.get(c) || 0) + rnd() * 2.5]).sort((a, c) => a[1] - c[1]);
    while (ids.length < 10) ids.push(rest.shift()[0]);
    KO = CTRY.knockout(road, ids, rnd); KO.ids = ids; KO.champ = lastWin;
    const info = c => CTRY.CODES.find(x => x[0] === c);
    G = KO.M.map((m, k) => { const c = info(m.id); return { d: m.d, rate: 30, t: (m.d.length / 3 - 1) / 30, skin: 'silver', name: c[1], say: c[3] || c[1], code: c[0], flag: true, gold: false, tagAlways: true, paint: 'flag:' + c[0], tagCol: 'rgba(12,18,26,.9)', tagInk: '#fff', real: m.fin || 999 } });
    await p.evaluate(src => { const draw = (0, eval)(src), Old = THREE.MeshPhysicalMaterial, tex = {};
      window.__flag = (code, px) => { const c = document.createElement('canvas'); c.width = c.height = px; draw(c.getContext('2d'), px, px, code); return c };
      /* the game paints a video marble with one colour; "flag:XXX" is answered with that flag on both sides of the ball */
      THREE.MeshPhysicalMaterial = function (o) { if (o && o.color === 'flag:-') return new Old({ visible: false });   /* the marble the camera rides on */
        if (o && typeof o.color === 'string' && o.color.startsWith('flag:')) { const code = o.color.slice(5);
          if (!tex[code]) { const c = document.createElement('canvas'), f = window.__flag(code, 512), g = c.getContext('2d'); c.width = 1024; c.height = 512; g.drawImage(f, 0, 0); g.drawImage(f, 512, 0); tex[code] = new THREE.CanvasTexture(c); tex[code].anisotropy = 8 }
          o = Object.assign({}, o, { color: '#ffffff', map: tex[code], envMapIntensity: .45, roughness: .22 }) }
        return new Old(o) };
      THREE.MeshPhysicalMaterial.prototype = Old.prototype }, CTRY.DRAW) }
  const shuffledEmoji = () => { const o = COLORS.map(c => c[2]); for (let k = o.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [o[k], o[j]] = [o[j], o[k]] } return o.join('') };
  const CAT = await p.evaluate(() => window.__dm.catalog());
  if (FORMAT === 'devlog') { const ids = (DEV.skins && DEV.skins.length ? DEV.skins : ['cosmos', 'heartbeat', 'storm', 'fishbowl']).filter(id => CAT.some(c => c.id === id)).slice(0, 7);
    /* the day's new marbles race each other on the current track (every video ends with a winner) */
    const sims = simRace(Math.min(6, Math.max(2, ids.length)));
    G = ids.slice(0, sims.length).map((id, k) => { const c = CAT.find(x => x.id === id) || {}; return Object.assign(sims[k], { skin: id, name: (c.name || id).slice(0, 16), myst: c.myst, gold: false, tagAlways: false, cname: (c.name || id).split(' ')[0].slice(0, 9).toUpperCase() }) }).sort((a, c) => a.t - c.t);
    /* cards and starting grid in a shuffled order (never winner-first), side by side across the start like a real grid */
    const ord = G.map((g, k) => k); for (let k = ord.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [ord[k], ord[j]] = [ord[j], ord[k]] }
    G.forEach((g, k) => g.num = ord[k] + 1);
    const d0 = G[0].d, hx = d0[30] - d0[0], hz = d0[32] - d0[2], hl = Math.hypot(hx, hz) || 1, px = -hz / hl, pz = hx / hl;
    G.forEach(g => { const o = (g.num - 1 - (G.length - 1) / 2) * 1.7; for (let i = 0; i < 40 && i * 3 < g.d.length; i++) { const w = Math.cos(i / 39 * Math.PI / 2); g.d[i * 3] += px * o * w; g.d[i * 3 + 2] += pz * o * w } }) }
  const dayN = Math.floor((new Date(DAY + 'T12:00:00') - new Date(DEVSTART + 'T12:00:00')) / 864e5) + 1;

  /* runs that all start on the same spot fan out across the start line for the first second, so they don't sit inside each other */
  const gridOut = (L) => { const d0 = L[0].d, hx = d0[30] - d0[0], hz = d0[32] - d0[2], hl = Math.hypot(hx, hz) || 1, px = -hz / hl, pz = hx / hl;
    L.forEach((g, k) => { g.d = g.d.slice(); const o = (k - (L.length - 1) / 2) * 1.7; for (let i = 0; i < 14 && i * 3 < g.d.length; i++) { const w = Math.cos(i / 13 * Math.PI / 2); g.d[i * 3] += px * o * w; g.d[i * 3 + 2] += pz * o * w } }) };
  /* ---------- who is in the video ---------- */
  let result = null;
  let list, capPlan = [], endCaps = [], title = '', caption = '', tags = [], STORY = null;
  const W = G[0], when = LIVE ? 'today' : 'yesterday', When = LIVE ? 'Today' : 'Yesterday';
  { const n = {}; for (const g of G) if (g.anon) { const b = ((CAT.find(c => c.id === g.skin) || {}).name || 'Marble').slice(0, 16); n[b] = (n[b] || 0) + 1; g.name = n[b] > 1 ? b + ' ' + n[b] : b } }
  if (FORMAT === 'pick' || FORMAT === 'call' || SIM) {
    if (!SIM) {
      /* six real runs chosen for drama: neighbours on the leaderboard (similar pace); the window with the most lead changes
         and the closest finish wins. Each run gets a colour to pick; the run itself (its path and time) is real. */
      const cand = G.slice(0, 18);
      const series = cand.map(g => { const out = []; let pi = 0; for (let T = 0; T <= g.t + 0.01; T += 0.5) { const i = Math.min(Math.floor(T * g.rate), g.d.length / 3 - 1), x = g.d[i * 3], z = g.d[i * 3 + 2]; let best = pi, bd = 1e18;
          for (let j = Math.max(0, pi - 10); j < Math.min(road.length, pi + 140); j++) { const dd = (road[j][0] - x) ** 2 + (road[j][1] - z) ** 2; if (dd < bd) { bd = dd; best = j } } pi = best; out.push(best) } return out });
      const scoreSet = (ix) => { const n = Math.max(...ix.map(k => series[k].length)); let lc = 0, last = -1, held = 0, cur = -1;
        for (let st = 2; st < n; st++) { let lead = -1, lv = -1e9; for (const k of ix) { const v = st < series[k].length ? series[k][st] : 1e6 - cand[k].t; if (v > lv) { lv = v; lead = k } }
          if (lead === cur) held++; else { cur = lead; held = 0 } if (held === 1 && cur !== last) { if (last >= 0) lc++; last = cur } }
        const ts = ix.map(k => cand[k].real).sort((a, c) => a - c), gp = ts[1] - ts[0];
        return Math.min(lc, 4) + (gp < 0.3 ? 2 : 0) + (gp < 0.1 ? 1 : 0) - ix[0] * 0.12 - Math.max(0, ts[ts.length - 1] - ts[0] - 1.5) * 0.6 };   /* a tight pack keeps more marbles in shot */
      /* never race the same six twice on one track: the evening video (today's runs) and the nightly one (same track, a day later) pick different windows */
      const uid = g => runId(g), used = ((CUP && CUP.picks) || []).filter(q => q.track === DAY).map(q => new Set(q.ids || []));
      let bestIx = null, bs = -1e9; const nn = Math.min(6, cand.length);
      for (let s0 = 0; s0 + nn <= cand.length && s0 <= 10; s0++) { const ix = [...Array(nn).keys()].map(k => s0 + k), same = Math.max(0, ...used.map(u => ix.filter(k => u.has(uid(cand[k]))).length)), sc = scoreSet(ix) - (same >= 3 ? 8 + same : 0); if (sc > bs) { bs = sc; bestIx = ix } }
      if (used.length) console.log('pick: avoided', used.length, 'earlier race(s) on this track; window starts at rank', bestIx[0] + 1);
      list = bestIx.map(k => cand[k]);
    } else list = G.slice();
    list.sort((a, c) => a.t - c.t);
    const ord = COLORS.map((c, k) => k); for (let k = ord.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [ord[k], ord[j]] = [ord[j], ord[k]] }
    list.forEach((g, k) => { const c = COLORS[ord[k]]; g.num = ord[k] + 1; g.cname = c[0]; g.paint = c[1]; g.tagCol = c[1]; g.tagInk = c[3]; g.gold = false; g.tagAlways = true; if (g.anon) g.name = c[0][0] + c[0].slice(1).toLowerCase() });
    /* a starting grid in colour order, left to right like the cards; then each marble runs its own line */
    const d0 = list[0].d, hx = d0[30] - d0[0], hz = d0[32] - d0[2], hl = Math.hypot(hx, hz) || 1, px = -hz / hl, pz = hx / hl;
    list.forEach(g => { const o = (g.num - 1 - (list.length - 1) / 2) * 1.7; for (let i = 0; i < 14 && i * 3 < g.d.length; i++) { const w = Math.cos(i / 13 * Math.PI / 2); g.d[i * 3] += px * o * w; g.d[i * 3 + 2] += pz * o * w } });
    tags = list.map(g => SIM ? g.cname : g.name);
    const gp = list.length > 1 ? list[1].real - list[0].real : 9, emo = shuffledEmoji(), payoff = gp < 0.1 ? ' Photo Finish!' : gp < 0.3 ? ' Close Finish!' : '';
    list.gap = gp.toFixed(2);
    /* three colour races a day, three different titles */
    STORY = cupStory();
    title = (SIM ? `New track! ${STORY.title}` : STORY.title) + ` ${emo} Marble Race${payoff}` + (FORMAT === 'call' ? ' 🎙️' : '');
    caption = SIM ? `First race on today's brand new Daily Marble track (${trk.km} km${trk.shortcuts ? ', ' + trk.shortcuts + '+ shortcuts' : ''}). Pick a color before the gate drops 🏁 then race it yourself, free in your browser. #marblerace #pickacolor #satisfying #marblerun #dailymarble`
      : `Pick a color before the gate drops 🏁 ${list.length} real players' runs from ${when}'s Daily Marble track${gp < 0.3 ? ', decided by ' + list.gap + 's' : ''}. Comment your color 👇 #marblerace #pickacolor #satisfying #marblerun #dailymarble`;
    if (FORMAT === 'call') caption = caption.replace('Pick a color before the gate drops 🏁', 'Pick a color, then listen to the call 🎙️🏁');
  } else if (FORMAT === 'country') {
    list = G.slice(); tags = G.map(g => g.code);
    const n = list.length, fl = KO.ids.slice().sort(() => rnd() - 0.5).map(CTRY.emoji), ch = KO.champ ? CTRY.CODES.find(c => c[0] === KO.champ) : null, raceNo = (CC.races || 0) + 1;
    const opts = [`${n} countries. Last place is OUT ${fl.slice(0, 7).join('')}`, `Will your country survive? ${fl.slice(0, 8).join('')}`, `Every few seconds a country is OUT ${fl.slice(0, 7).join('')}`, `Which country is the last one left? ${fl.slice(0, 7).join('')}`];
    if (ch) opts.push(`Can anyone knock out ${ch[3] || ch[1]}? ${fl.slice(0, 7).join('')}`, `Can ${ch[3] || ch[1]} win again? ${fl.slice(0, 7).join('')}`);
    title = pickOne(opts) + ` Country Marble Race #${raceNo}`;
    caption = `${n} countries, one marble track, and last place gets knocked out until two are left. Country Cup race ${raceNo}: ${KO.ids.map(c => CTRY.emoji(c)).join(' ')} Did yours survive? 👇 Which country should race next? The marbles are simulated; the track is real, and you can race it yourself, free in your browser. #marblerace #countries #elimination #satisfying #dailymarble`;
  } else if (FORMAT === 'glowup') {
    /* the same player twice: their first finished try (cool grey) against their best (gold) */
    const { g, first, tries } = GLOW, A = runOf(first, { name: g.name, skin: g.skin }), B = Object.assign({}, g);
    A.cname = 'TRY 1'; A.paint = '#9FB3C8'; A.tagCol = '#9FB3C8'; A.tagInk = '#111'; B.cname = 'TRY ' + tries; B.paint = '#FFC21A'; B.tagCol = '#FFC21A'; B.tagInk = '#111';
    [A, B].forEach(x => { x.gold = false; x.tagAlways = true });
    list = [B, A]; gridOut(list); tags = ['TRY ' + tries, 'TRY 1']; list.tries = tries; list.gain = (A.real - B.real).toFixed(2); list.who = g.name;
    title = `Try 1 vs try ${tries}: ${list.gain} seconds faster`;
    caption = `${g.name}'s first finished run on ${when}'s Daily Marble track vs their best, ${tries - 1} ${tries === 2 ? 'try' : 'tries'} later: ${list.gain} seconds faster. Real runs, same player. Your try 1 starts today, free in your browser. #dailymarble #glowup #progress #marblerace #satisfying`;
  } else if (FORMAT === 'crown') {
    /* every run that took first place, in the order it happened, each with the time of day it was set; the last one won the day */
    const pal = [COLORS[4], COLORS[3], COLORS[5], COLORS[1], COLORS[0]];
    list = CROWN.map((a, k) => { const c = pal[(k + pal.length - CROWN.length) % pal.length], r = runOf(a);
      return Object.assign(r, { cname: clockOf(a.took || a.created_at), clock: clockOf(a.took || a.created_at), tookT: +(a.tookT || a.t), paint: c[1], tagCol: c[1], tagInk: c[3], gold: false, tagAlways: true }) });
    gridOut(list); tags = list.map(g => g.name);
    const hands = HANDS, champ = list[list.length - 1];
    list.hands = hands; list.champ = champ;
    title = hands >= 2 ? `First place changed hands ${hands} times ${when}` : `${champ.name} took first place at ${champ.clock}`;
    caption = `${hands > list.length - 1 ? 'The last ' + list.length + ' leaders' : 'Everyone who led'} on ${when}'s Daily Marble track, in the order they took over, racing each other: ${list.map(g => g.clock + ' ' + g.name).join(', ')}. ${champ.name} held on with ${fmt(champ.real)}s. Same track for everyone, a new one every day. Where would yours land? #dailymarble #leaderboard #marblerace #satisfying #gaming`;
  } else if (FORMAT === 'finish') {
    /* the closest finish in the top 10 */
    /* #1 vs #2; only if first place was won by more than a second, the closest pair in the top 10 instead */
    let bi = 0; if (G[1].real - G[0].real > 1.0) for (let i = 0; i < Math.min(9, G.length - 1); i++) if (G[i + 1].real - G[i].real < G[bi + 1].real - G[bi].real) bi = i;
    list = [G[bi], G[bi + 1]]; const flip = rnd() < .5;   /* the faster one isn't always red: nobody can guess it from the colour */
    /* red corner vs blue corner, so the two are never two identical silver balls */
    [[list[0], COLORS[flip ? 4 : 0]], [list[1], COLORS[flip ? 0 : 4]]].forEach(([g, c]) => { g.cname = c[0]; g.paint = c[1]; g.tagCol = c[1]; g.tagInk = c[3]; g.gold = false; g.tagAlways = true; if (g.anon) g.name = c[0][0] + c[0].slice(1).toLowerCase() }); tags = [list[0].name, list[1].name];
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
    list = G; tags = G.map(g => g.name);
    title = TEASE ? `Something new is rolling in 👀 ${DEV.text}` : LAUNCH ? `The update is live: ${DEV.text} 🏁` : `Day ${dayN} of building a game until it goes viral`;
    caption = `Day ${dayN} of building a browser game until it goes viral. Today: ${DEV.text}. Play free at ${SITE}, a new track every day. #gamedev #indiedev #buildinpublic #devlog #dailymarble #gaming #fyp #foryou #marblerace #browsergame`;
    if (TEASE) caption = `Sneak peek 👀 ${DEV.text}. Coming to Daily Marble very soon. Which one do you want first? 👇 #dailymarble #marblerace #comingsoon #satisfying #gaming`;
    if (LAUNCH) caption = `The big Daily Marble update is live: ${DEV.text}. Here are the new marbles' first ever race. Which one is yours? Free in your browser: ${SITE} #dailymarble #marblerace #update #satisfying #gaming`;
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
  if (['pick', 'call', 'glowup', 'crown', 'finish', 'pov', 'swarm', 'reply'].includes(FORMAT)) caption = caption.replace(' #', ' Top 3 every day get a shoutout in our videos. #');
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
#st div{display:flex;align-items:center;gap:8px;background:rgba(10,12,20,.74);padding:5px 12px 5px 8px;border-radius:8px;font:400 18px AB,'Arial Black';min-width:150px}
#st div b{width:20px;text-align:center;font:400 22px AN,Impact}#st div:first-child{background:rgba(242,183,5,.92);color:#111}
#st i{width:20px;height:20px;border-radius:50%;display:block;background-size:cover;flex:none}
#clk{position:absolute;right:0;top:15%;font:400 32px AN,Impact;letter-spacing:.02em;-webkit-text-stroke:5px #000;paint-order:stroke fill}
#url{position:absolute;left:0;right:0;top:69%;text-align:center;font:400 15px AB,'Arial Black';opacity:.85;-webkit-text-stroke:4px rgba(0,0,0,.7);paint-order:stroke fill}
#line{position:absolute;left:0;right:0;top:37%;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;opacity:0}
#line div{background:rgba(10,12,20,.8);border-radius:10px;padding:6px 3px 6px;text-align:center;border:2px solid rgba(255,255,255,.18)}
#line b{display:block;font:400 16px/1 AN,Impact;color:#ffd23f;letter-spacing:.02em}#line i{display:block;width:34px;height:34px;border-radius:50%;margin:2px auto 5px;background-size:cover}#line small{display:block;font:400 11px AB,'Arial Black';color:#ffd23f;margin-top:3px}
#line div.one b{font:400 15px/1.05 AN,Impact;min-height:32px;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:0 2px}
#line span{display:block;font:400 11px AB,'Arial Black';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ko{position:absolute;left:-7%;right:-7%;top:12.5%;display:none;justify-content:center;gap:4px}
#ko i{position:relative;display:block;width:41px;height:41px;border-radius:50%;background-size:cover;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.5);box-sizing:border-box}
#ko i.last{border-color:#ff2a2a;box-shadow:0 0 0 3px #ff2a2a,0 0 14px #ff2a2a}#ko i.out{filter:grayscale(1) brightness(.55);border-color:#666;opacity:.85}
#ko i.out::after{content:'\\2715';position:absolute;inset:-5px 0 0 0;text-align:center;font:400 34px/41px AN,Impact;color:#ff3b30;-webkit-text-stroke:3px #000;paint-order:stroke fill}
#kob{position:absolute;left:4%;right:4%;top:calc(12.5% + 52px);height:24px;border-radius:12px;background:rgba(10,12,20,.78);overflow:hidden;display:none}
#kob u{position:absolute;left:0;top:0;bottom:0;background:#ff2a2a;border-radius:12px}#kob b{position:absolute;inset:0;text-align:center;font:400 14px/24px AB,'Arial Black';letter-spacing:.03em}
#fl{position:absolute;top:0;bottom:0;left:-20%;right:-20%;background:#fff;opacity:0}
#bub{position:absolute;left:0;right:0;top:21%;background:#fff;color:#111;border-radius:18px;padding:14px 16px;box-shadow:0 8px 24px rgba(0,0,0,.3);opacity:0;font:400 15px/1.3 AB,'Arial Black',sans-serif}
#bub b{display:block;font:400 13px AB,'Arial Black';color:#8a8f98;margin-bottom:5px}#bub span{display:block;font:400 22px/1.2 AB,'Arial Black'}` });
  if (FORMAT === 'reply') await p.evaluate(r => { window.__reply = r }, REPLY);
  await p.evaluate(([racers, site, lineup]) => {
    const th = s => window.__dm.thumb(s) || '', thg = g => g.flag ? `background-image:url(${window.__flag(g.code, 96).toDataURL()})` : g.paint ? `background:radial-gradient(circle at 34% 30%,#ffffffd0 0 9%,${g.paint} 36%,${g.paint} 62%,#00000070 100%)` : th(g.skin), LU = racers.map((g, k) => Object.assign({ num: k + 1 }, g)).sort((a, c) => a.num - c.num);
    const d = document.createElement('div'); d.id = 'v';
    d.innerHTML = `<div id="url">${site}</div><div id="ko"></div><div id="kob"><u></u><b></b></div><div id="st"></div><div id="clk"></div><div id="cap"></div><div id="sub"></div><div id="line" style="${LU.length < 6 ? `grid-template-columns:repeat(${LU.length},minmax(0,1fr));left:${(6 - LU.length) * 50 / 6}%;right:${(6 - LU.length) * 50 / 6}%` : ''}">${lineup ? LU.map(g => `<div style="border-color:${g.col || 'rgba(255,255,255,.18)'};background:${g.col ? g.col + '30' : ''}"><i style="${thg(g)}"></i><b style="${g.col ? 'color:' + g.col : ''}">${g.cname || g.num || ''}</b><span></span>${g.wins ? `<small>&#9733; ${g.wins}</small>` : ''}</div>`).join('') : ''}</div><div id="fl"></div><div id="bub"><b></b><span></span></div>`;
    document.body.append(d);
    if (lineup) d.querySelectorAll('#line div').forEach((el, k) => { const g = LU[k], same = g.cname && (g.name || '').toUpperCase().startsWith(g.cname); if (same) { el.classList.add('one'); el.querySelector('b').textContent = g.name } else el.querySelector('span').textContent = g.name });
    if (window.__reply) { d.querySelector('#bub b').textContent = window.__reply.user ? 'Reply to @' + window.__reply.user + '\'s comment' : 'Reply to a comment'; d.querySelector('#bub span').textContent = window.__reply.text }
    const TH = racers.map(g => thg(g)); let ck = null;
    window.__vf = s => {
      const cap = document.getElementById('cap'), sub = document.getElementById('sub');
      if (s.ck !== ck) { ck = s.ck; cap.className = s.big ? 'big' : ''; cap.innerHTML = ''; (s.words || []).forEach(([w, y]) => { const e = document.createElement('span'); e.textContent = w; if (y) { e.className = 'y'; if (s.col) e.style.color = s.col } cap.append(e) });
        sub.textContent = s.sub || ''; }
      cap.querySelectorAll('span').forEach((e, i) => { const a = s.ca - i * 0.07 + 0.02; e.style.opacity = a > 0 ? 1 : 0; e.style.transform = `scale(${a > 0 ? 1 + 0.34 * Math.exp(-a * 13) : .6}) rotate(${a > 0 ? -5 * Math.exp(-a * 11) : 0}deg)` });
      const st = document.getElementById('st');
      const sk = JSON.stringify(s.st || []);   /* rebuild only when the order changes: the marble pictures are big */
      if (sk !== window.__stk) { window.__stk = sk; st.innerHTML = (s.st || []).map(([pos, k, txt]) => `<div style="${racers[k].col ? 'box-shadow:inset 5px 0 0 ' + racers[k].col : ''}"><b>${pos}</b><i style="${TH[k]}"></i><span></span></div>`).join('');
        st.querySelectorAll('span').forEach((e, i) => e.textContent = s.st[i][2]) }
      /* a caption never sits on the standings: it moves down to just under them when both show */
      const capTop = !s.big && s.st && s.st.length && cap.childNodes.length ? Math.max(innerHeight * .22, st.getBoundingClientRect().bottom + 14) : innerHeight * .22;
      cap.style.top = capTop + 'px'; sub.style.opacity = s.sub && s.ca > 0.25 ? 1 : 0; sub.style.top = (capTop + cap.offsetHeight + 8) + 'px';
      document.getElementById('clk').textContent = s.clk || '';
      if (s.ko) { const ko = document.getElementById('ko'), kb = document.getElementById('kob'); ko.style.display = 'flex'; kb.style.display = s.ko.w == null ? 'none' : 'block';
        const kk = s.ko.o.join() + '|' + s.ko.x.join() + '|' + (s.ko.w != null); if (kk !== window.__kk) { window.__kk = kk; ko.innerHTML = s.ko.o.map((k, i) => `<i class="${s.ko.w != null && i === s.ko.o.length - 1 ? 'last' : ''}" style="${TH[k]}"></i>`).join('') + s.ko.x.map(k => `<i class="out" style="${TH[k]}"></i>`).join('') }
        if (s.ko.w != null) { kb.firstChild.style.width = Math.max(0, Math.min(1, s.ko.w)) * 100 + '%'; kb.lastChild.textContent = 'LAST PLACE OUT IN ' + Math.max(1, Math.ceil(s.ko.left)) } }
      document.getElementById('line').style.opacity = s.line ? 1 : 0;
      /* long marble names shrink to fit their card instead of breaking mid-word */
      if (s.line && !window.__fit && document.fonts.status === 'loaded') { window.__fit = 1; document.querySelectorAll('#line div.one b').forEach(b => { for (let fs = 15; fs > 9 && b.scrollWidth > b.clientWidth + 1; fs--) b.style.fontSize = fs + 'px' }) }
      document.getElementById('fl').style.opacity = s.fl || 0;
      document.getElementById('url').style.opacity = s.url === false ? 0 : .85;
      document.getElementById('bub').style.opacity = s.bub ? 1 : 0;
    } }, [racers.map(g => ({ skin: g.skin, name: g.name, num: g.num, col: g.tagCol, cname: g.cname, paint: g.paint, flag: g.flag, code: g.code, wins: g.cname && CUP && CUP.wins ? CUP.wins[g.cname] || 0 : 0 })), esc(SITE.toUpperCase()), FORMAT === 'pick' || FORMAT === 'call' || SIM || FORMAT === 'devlog']);

  /* ---------- live standings from where each marble is on the road ---------- */
  const prog = racers.map(() => 0);
  const posAt = (g, T) => { const i = Math.min(Math.floor(Math.max(0, T) * g.rate), g.d.length / 3 - 1); return [g.d[i * 3], g.d[i * 3 + 2]] };
  const ranking = (T) => {
    racers.forEach((g, k) => { const [x, z] = posAt(g, T); let best = prog[k], bd = 1e18;
      for (let i = Math.max(0, prog[k] - 8); i < Math.min(road.length, prog[k] + 70); i++) { const dd = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; if (dd < bd) { bd = dd; best = i } } prog[k] = best });
    return racers.map((g, k) => k).sort((a, c) => { const da = T >= racers[a].t, dc = T >= racers[c].t; if (da && dc) return racers[a].t - racers[c].t || racers[a].real - racers[c].real; if (da !== dc) return da ? -1 : 1; return prog[c] - prog[a] || racers[a].real - racers[c].real || a - c }) };

  /* ---------- cameras ---------- */
  const CH = { mode: null, focus: 1, back: 9, up: 3.8, look: 8 }, LOW = { mode: null, focus: 1, back: 8, up: 3, look: 11 }, SIDE = { mode: 'side', focus: 1, back: 8, up: 2.8, look: 3 },
    WIDE = { mode: null, focus: 1, back: 24, up: 13, look: 12 }, MAP = { mode: 'map' }, FINV = { mode: 'side', focus: 1, back: 14, up: 4.5, look: 4 }, PACK = { mode: null, focus: 40, back: 12, up: 6, look: 8 };
  const PACKCAM = { mode: null, focus: 1, back: 13, up: 6, look: 10 }, GATE = { mode: null, focus: 1, back: 11, up: 3, look: 9, noTags: false };   /* GATE: low enough to roll under the start gate */
  const setView = (idx, v) => p.evaluate(([i, v]) => window.__dm.bcView(Object.assign({ idx: i, focus: 1, noTags: false }, v)), [idx, v]);
  /* the start is filmed by a camera that rides down the middle of the road at the pack's pace: a marble that is still waiting on the
     grid has no direction, so a camera that asks it where to look can end up facing a hillside. It rides on an unseen marble,
     which is number racers.length in the cast. */
  const RIDE = racers.length;
  const rideCam = () => { const cum = [0]; for (let i = 1; i < road.length; i++) cum.push(cum[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1]));
    const L = cum[cum.length - 1], at = racers.map(() => 0), d = []; let i0 = 0, last = -1;
    for (let k = 0; k / 30 < W.t + 4; k++) { let sum = 0, n = 0;
      racers.forEach((g, q) => { const [x, z] = posAt(g, k / 30); let b = at[q], bd = 1e18; for (let i = Math.max(0, b - 4); i < Math.min(road.length, b + 40); i++) { const dd = (road[i][0] - x) ** 2 + (road[i][1] - z) ** 2; if (dd < bd) { bd = dd; b = i } } at[q] = b;
        const a = road[Math.max(0, b - 1)], c = road[Math.min(road.length - 1, b + 1)], tl = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; sum += cum[b] + ((x - road[b][0]) * (c[0] - a[0]) + (z - road[b][1]) * (c[1] - a[1])) / tl; n++ });
      let s = sum / Math.max(1, n); s = last < 0 ? s : last + Math.max(0.012, (s - last) * 0.5); s = Math.min(s, L + k * 0.001); last = s;
      while (i0 < road.length - 2 && cum[i0 + 1] < s) i0++; const u = (s - cum[i0]) / Math.max(1e-6, cum[i0 + 1] - cum[i0]), a = road[i0], c = road[i0 + 1]; d.push(a[0] + (c[0] - a[0]) * u, (a[2] || 0) + ((c[2] || 0) - (a[2] || 0)) * u + 1, a[1] + (c[1] - a[1]) * u) }
    return { d, rate: 30, skin: 'silver', gold: false, tag: null, paint: 'flag:-' } };
  const startRace = async (v, ride) => { if (ride) await p.evaluate(() => { if (window.__hid) return; window.__hid = 1; const Old = THREE.MeshPhysicalMaterial; THREE.MeshPhysicalMaterial = function (o) { return new Old(o && o.color === 'flag:-' ? { visible: false } : o) }; THREE.MeshPhysicalMaterial.prototype = Old.prototype });
    await p.evaluate(([g, v, ride]) => { window.__dm.broadcast(g, { view: Object.assign({ noTags: false }, v) }); if (ride && window.__dm.bcSeek) window.__dm.bcSeek(-1.2) }, [ride ? racers.concat([rideCam()]) : racers, ride ? Object.assign({}, v, { idx: RIDE, focus: 1 }) : v, !!ride]); racers.forEach((g, k) => prog[k] = 0) };

  /* ---------- filming ---------- */
  const tmp = path.join(OUT, OUTN + '.part.mp4');
  const ffm = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-vf', 'format=yuv420p', '-c:v', 'libx264', '-crf', '21', '-maxrate', '8M', '-bufsize', '16M', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', String(FPS), tmp]);
  ffm.stderr.pipe(process.stderr);
  let f = 0, cap = null, capAt = 0, flash = 0, sub = '';
  const snd = [];   /* per frame: v (rolling speed), ev (gate ticks), fin (finishes), cue (one-off sounds) */
  const say = (text, o = {}) => { const words = text.split(/\s+/).filter(Boolean).map(w => w.startsWith('*') ? [w.slice(1), true] : [w, false]); cap = { words, big: !!o.big, col: o.col || '', ck: text + '|' + f }; capAt = f === 0 ? -20 : f; sub = o.sub || '' };   /* the opening hook is fully on screen in the very first frame */
  const hush = () => { cap = null; sub = '' };
  const frame = async (simDt, extra = {}) => {
    if (f >= MAX) return false;
    const skipDraw = DRY && f % DRY;
    await p.evaluate(([s, b]) => { window.__blind = b; window.__step(s) }, [simDt, !!skipDraw]);
    const st = await p.evaluate(() => { const s = window.__dm.bc(); return s ? { t: s.t, ls: s.ls || 0, ev: s.ev || 0, fin: s.fin || 0, done: s.done } : { t: 0, ls: 0, ev: 0, fin: 0, done: [] } });
    const st2 = extra.st || null;
    await p.evaluate(s => window.__vf(s), { ck: cap ? cap.ck : null, words: cap ? cap.words : [], big: cap && cap.big, col: cap ? cap.col : '', sub, ca: cap ? (f - capAt) / FPS : 0, st: st2, clk: extra.clk || '', line: !!extra.line, fl: flash, url: extra.url, bub: !!extra.bub, ko: extra.ko || null });
    flash = Math.max(0, flash - 0.25);
    if (!DRY) ffm.stdin.write(await p.screenshot({ type: 'jpeg', quality: 90 }));
    else if (!skipDraw) fs.writeFileSync(path.join(OUT, OUTN + '-dry' + String(f).padStart(4, '0') + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 80 }));
    snd.push({ v: extra.v != null ? extra.v : (st.t > 0 && !st.done[0] ? st.ls : 0), ev: st.ev - (snd.ev || 0), fin: st.fin - (snd.fin || 0), cue: extra.cue || snd.cueNext || null, ...(snd.x ? { xcue: snd.x } : {}) }); snd.cueNext = null; snd.x = null; snd.ev = st.ev; snd.fin = st.fin;
    if (process.env.SHOTS && process.env.SHOTS.split(',').map(Number).includes(f)) fs.writeFileSync(path.join(OUT, OUTN + '-shot' + f + '.jpg'), await p.screenshot({ type: 'jpeg', quality: 82 }));
    f++; if (f % 150 === 0) console.log(FORMAT, 'frame', f, 'race t', st.t.toFixed(1));
    return st };
  const hold = async (sec, extra = {}) => { const n = Math.round(sec * FPS); for (let i = 0; i < n; i++) { const c = i === 0 ? extra.cue : null; if ((await frame(0.0005, Object.assign({}, extra, { cue: c }))) === false) return false } return true };
  const ffwd = async (sec) => { await p.evaluate(s => { const b = window.__dm.bc(); if (window.__dm.bcSeek && b) window.__dm.bcSeek(b.t + s); else { let r = s; while (r > 0) { window.__step(Math.min(r, 0.5)); r -= 0.5 } } }, sec); await p.evaluate(() => window.__adv(16)) };
  const clockAt = (T) => T > 0 ? fmt(T) : '';
  const standings = (T, k = 6) => { const r = ranking(T); return { r, st: r.slice(0, k).map((idx, i) => [i + 1, idx, (racers[idx].cname && !(racers[idx].name || '').toUpperCase().startsWith(racers[idx].cname) ? racers[idx].cname + (racers[idx].name ? ' · ' + racers[idx].name : '') : racers[idx].name || racers[idx].cname)]) } };

  /* the race itself: sped up, a cut every ~2 s, lead changes called out, slow-motion finish */
  const race = async (o) => {
    const speed = (o.speed || 1.35) * Math.max(1, Math.min(1.5, W.t / 36)) /* longer tracks play a little faster, so every video stays about half a minute */, fin = o.fin || [W.t], slowA = Math.min(...fin) - 0.9, slowB = Math.max(...fin) + 0.35;
    let camOn = -1, camAt = 0, T = -9, nextCut = 0, lastLead = -1, leadCd = 0, k = 0, doneAt = -1, called = false, cand = -1, candF = 0;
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
        if (racers[lead].cname) say(pickOne([`*${racers[lead].cname} takes the lead`, `*${racers[lead].cname} in front`, `here comes *${racers[lead].cname}`]), { col: racers[lead].paint }); else say(pickOne(['*lead change', '*new leader', 'and *' + racers[lead].name.split(' ')[0] + ' takes it']), { sub: racers[lead].name + ' in front' }); cue = 'whoosh'; leadCd = sec + 3; flash = 0.3;
        if (o.follow == null) { await setView(lead, o.cam || LOW); camOn = lead; camAt = sec } nextCut = sec + 2.2; if (o.onLead) await o.onLead(lead, r) }
      if (lastLead < 0 || held) lastLead = lead;
      if (o.steady !== false) { if (!called) { called = true; camOn = o.follow != null ? o.follow : o.ride ? RIDE : lead; camAt = sec; await setView(camOn, camOn === RIDE ? Object.assign({}, GATE, { noTags: !!(o.cam || {}).noTags }) : o.cam || LOW) }
        /* the camera must never sit on a marble that has dropped back, or on one rolling alone: it goes to the leader when
           someone is close to it, and otherwise to the closest fight on the track (seen from behind, so both are in shot) */
        else if (o.follow == null && !(o._fs) && T > 1.5 && T < slowA - 1.0 && sec - camAt > 2.4) { const P = r.map(k2 => posAt(racers[k2], T)), dist = (a, c) => Math.hypot(P[a][0] - P[c][0], P[a][1] - P[c][1]);
          let tgt = r[0]; if (r.length > 1 && dist(0, 1) > 11) { let bi = -1, bd = 26; for (let a = 0; a < Math.min(r.length - 1, 5); a++) { const d = dist(a, a + 1) + a * 1.5; if (d < bd) { bd = d; bi = a } } if (bi >= 0) tgt = r[bi + 1] }
          if (tgt !== camOn) { camOn = tgt; camAt = sec; await setView(tgt, o.cam || LOW) } }
        else if (o.follow == null && !o._fs && !o.finishSide && T >= slowA - 1.0 && camOn !== r[0] && sec - camAt > .5) { camOn = r[0]; camAt = sec; await setView(r[0], o.cam || LOW) } }
      else if (!slow && sec >= nextCut && T < slowA - 1.2) {
        let v = views[k++ % views.length]; for (let g = 0; g < views.length && !okView(v, T); g++) v = views[k++ % views.length];
        const tgt = v === MAP || v === PACK ? 0 : (rnd() < 0.75 || r.length < 2 ? lead : r[1]);
        await setView(o.follow != null ? o.follow : tgt, v); nextCut = sec + (v === MAP || v === WIDE ? 2.0 : 2.3) + rnd() * 0.9 }
      if (o.finishSide && slow && !o._fs) { o._fs = true; await setView(r[0], o.finCam || FINV) }
      if (o.steady === false && T >= slowA - 1.2 && !called) { called = true; await setView(o.follow != null ? o.follow : lead, o.finishView || FINV); if (o.onFinal) await o.onFinal() }
      if (cap && sec - capAt / FPS > (o.capHold || 2.2) && !o.keepCap) hush();
      if (o.onTick) await o.onTick({ T, sec, r, slow, slowA, lead: lastLead });
      const st2 = await frame(slow ? speed / FPS / 3 * (o.slowMul || 1) : speed / FPS, { st: o.rows === 0 ? null : st, clk: clockAt(T), cue, line: false });
      if (st2 === false) return false;
      T = st2.t;
      if (doneAt < 0 && fin.every(x => T >= x)) { doneAt = f; if (o.onDone) await o.onDone() }
      if (doneAt >= 0 && f - doneAt >= (o.after || 0.6) * FPS) return true;
      if (f > FPS * 120) return true;
    } };

  /* ---------- voice: the talking formats each have their own character (voice.js) ---------- */
  const CHAR = { call: 'caster', country: 'caster', glowup: 'nature', crown: 'trailer' }[FORMAT] || (TEASE ? 'whisper' : LAUNCH ? 'caster' : null);
  const VOX = CHAR ? makeVoice(process.env.VOICE_CHAR || CHAR, OUT, OUTN) : null, VO = [];
  let voUntil = 0, koView = 0;
  /* say a line now; one that would talk over another is dropped, unless it must be heard (then it waits its turn) */
  const speak = (text, o = {}) => { if (!VOX) return null; const now = f / FPS + (o.delay || 0);
    if (!o.must && now < voUntil) return null;
    /* no voice installed: keep the same rhythm (the captions still follow the story), just silent */
    const v = VOX.on ? VOX.line(text) : null; if (!v) { voUntil = Math.max(now, voUntil) + text.split(/\s+/).length * 0.34 + 0.2; return { d: 0, text } }
    const at = Math.max(now, voUntil); VO.push([v, at]); voUntil = at + v.d + (o.gap != null ? o.gap : 0.12); return v };
  const left = () => Math.max(0, voUntil - f / FPS);   /* seconds of talking still to come */
  /* stop whatever is being said right now (a line not started yet is dropped), so a big moment can be called at once */
  const cutVoice = () => { const now = f / FPS; for (const e of VO) if (e[1] + e[0].d > now) e[2] = Math.max(0, now - e[1]); voUntil = Math.min(voUntil, now) };
  const cap1 = (w) => w.charAt(0) + w.slice(1).toLowerCase();   /* RED -> Red, for the voice */

  /* ---------- the formats ---------- */
  if (FORMAT === 'pick' || FORMAT === 'call' || SIM) {
    const CALL = FORMAT === 'call';
    /* frame 0 is the start gate with all six marbles and the hook; the gate drops at 1.5 s; the finish is in slow motion;
       the winner card; then the opening frame again, so it loops */
    const lineV = Object.assign({}, PACK, { back: 19, up: 14, look: 2, noTags: true }), PW = racers.slice().sort((a, c) => a.t - c.t), CUPLINE = cupLine();
    const HOOK = STORY.hook, HSUB = (SIM ? 'new track · ' : '') + STORY.sub;
    const opening = async (sec) => { say(HOOK, { sub: HSUB, col: STORY.c ? hexOf(STORY.c) : '' }); return hold(sec, { line: true, st: null }) };
    await startRace(lineV, true); await p.evaluate(() => window.__adv(16));
    /* call: the caster sets up the story over the start gate (the Color Cup storyline as one spoken line) */
    if (CALL) { const c = STORY.c ? cap1(STORY.c) : '', c2 = STORY.c2 ? cap1(STORY.c2) : '', nW = (CUP && CUP.wins && STORY.c) ? CUP.wins[STORY.c] || 0 : 0, races = ((CUP && CUP.races) || 0) + 1;
      const intro = { streak: [`${c} has won ${STORY.k} in a row. Can anyone stop them?`, `${STORY.k} straight wins for ${c}. Who's got an answer?`],
        leader: [`${c} leads the Color Cup on ${nW} wins. Pick your color.`, `${c} is top of the Color Cup. Can anyone catch them?`],
        tie: [`${c} and ${c2} are level at the top. Something has to give.`], drought: [`${c} has never won a Color Cup race. Is today the day?`],
        rematch: [`${c} won the last one by a whisker. Rematch!`], race: [`Color Cup, race ${races}. Pick your color!`] }[STORY.kind] || [`Color Cup, race ${races}. Pick your color!`];
      speak(pickOne(intro), { must: true }) }
    if (!(await opening(CALL ? Math.min(2.6, Math.max(0.6, left() - 0.7)) : 0.6))) return finish();
    for (const n of ['3', '2', '1']) { say('*' + n, { big: true }); if (!(await hold(0.3, { line: true, cue: 'beep' }))) return finish() }
    await ffwd(1.15); say('*go', { big: true }); await setView(RIDE, GATE);
    snd.cueNext = 'go';
    if (CALL) { speak(pickOne([`And they're away!`, `Gates down! Here we go!`, `And we're racing!`]), { must: true, delay: 0.1 }); snd.x = 'crowd' }
    const [A, B] = PW, close = B && B.t - A.t < 0.6;
    let stretch = false, chatter = 0, stab = -1, stabAt = 0; const saidAlready = new Set();
    const ro = { cam: PACKCAM, ride: true, finishSide: close, finCam: { mode: null, back: 9, up: 4.5, look: 9 }, fin: [A.t, ...(close ? [B.t] : [])], rows: 3, slowMul: 0.55, capHold: 1.2, onDone: async () => {
      say(`*${A.cname} wins`, { big: true, col: A.paint, sub: storyEnd(STORY, A.cname, CUP && CUP.wins) + ` · by ${list.gap}s` }); flash = 0.3; snd.cueNext = 'win';
      if (CALL) { const w = cap1(A.cname), by = margin(+list.gap), n = ((CUP && CUP.wins && CUP.wins[A.cname]) || 0) + 1;
        snd.x = 'cheer'; cutVoice();   /* the finish call cuts in over any chatter */
        speak(+list.gap < 0.1 ? pickOne([`Photo finish! ${w} wins it by ${by}!`, `${w}! By ${by}! What a finish!`]) : pickOne([`${w} wins it! By ${by}.`, `And it's ${w}! ${w} wins by ${by}.`]), { must: true });
        const after = STORY.kind === 'streak' ? (A.cname === STORY.c ? `That's ${STORY.k + 1} in a row for ${w}!` : `And the streak is over!`)
          : STORY.kind === 'drought' && A.cname === STORY.c ? `${w}'s first ever win!` : n === 1 ? `First Color Cup win for ${w}.` : `That's ${n} wins for ${w}.`;
        speak(after, { must: true, gap: 0.3 }); speak('Who did you pick?', { must: true });
        ro.after = Math.max(1.6, left() + 0.2) } }, after: 1.6 };
    if (CALL) Object.assign(ro, {
      onLead: async (lead) => { const c = cap1(racers[lead].cname); if (speak(pickOne([`${c} takes the lead!`, `${c} goes to the front!`, `Here comes ${c}!`, `And it's ${c} now!`, `${c} hits the front!`]))) snd.x = 'crowd' },
      onTick: async ({ T, sec, r, slowA, lead }) => {
        if (!stretch && T > slowA - 2.4) { stretch = true; speak(close ? pickOne([`It's going to be close!`, `Nothing in it as they come to the line!`]) : pickOne([`${cap1(racers[r[0]].cname)} can see the line!`, `Into the final stretch!`]), ); return }
        /* chatter only agrees with the standings on screen: the same marble has been first there for a second and the race has
           called it the leader (while a lead change is still being confirmed, wait for "Here comes ...!"); never the same line twice */
        if (r[0] !== stab) { stab = r[0]; stabAt = sec }
        if (!stretch && T > 3 && sec > voUntil + 2.2 && chatter < 3 && r.length > 1 && lead >= 0 && stab === lead && sec - stabAt >= 1) { const L1 = lead, L2 = r[1], a = cap1(racers[L1].cname), b2 = cap1(racers[L2].cname);
          const opts = [`${a} out in front, ${b2} chasing.`, `${b2} right on ${a}'s tail.`, `${a} still leads.`, `${b2} is closing in!`].filter(x => !saidAlready.has(x));
          if (opts.length) { const t = pickOne(opts); if (speak(t)) { saidAlready.add(t); chatter++ } } } } });
    const ok = await race(ro);
    result = { color: A.cname, by: +list.gap, track: DAY, ids: SIM ? [] : list.map(runId), story: STORY.kind };
    if (ok) { await startRace(lineV, true); await p.evaluate(() => window.__adv(16)); await opening(0.33) }
  } else if (FORMAT === 'country') {
    /* already rolling on the very first frame; the strip on top is the running order, and the red bar is the time left
       before last place goes; a cut after every knockout keeps it moving; the last two race to the line in slow motion */
    const camG = { d: KO.cam, rate: 30, skin: 'silver', gold: false, tag: null, paint: 'flag:-' }, cast = racers.concat([camG]), CI = racers.length, up1 = x => x.toUpperCase();
    /* the pack is followed without lag (countries.js), so it sits just above the middle of the picture, clear of the captions, and the
       camera moves in as countries drop out; it stays low enough to pass under the arches */
    const BEHIND = { mode: null, focus: 1, back: 17, up: 7.6, look: 4 }, HIGH = { mode: null, focus: 1, back: 14.5, up: 8.4, look: 3 }, NEAR = { mode: null, focus: 1, back: 13.5, up: 5.8, look: 4 }, SIDEV = { mode: 'side', focus: 1, back: 12, up: 6.4, look: 2 }, DUEL = { mode: null, focus: 1, back: 8.5, up: 4.3, look: 4 };
    const go = async (v) => { await p.evaluate(([g, v]) => window.__dm.broadcast(g, { view: v }), [cast, v]) }, view = v => setView(CI, v);
    const speed = Math.max(1.25, Math.min(2.1, KO.t / 25)), ordAt = T => KO.order[Math.max(0, Math.min(KO.order.length - 1, Math.round(T * 30)))], gone = [];
    const strip = (T) => { const i = KO.log.findIndex(l => l.t > T), nx = i < 0 ? null : KO.log[i].t, pv = i > 0 ? KO.log[i - 1].t : 0; return { o: ordAt(T), x: gone, w: nx == null ? null : (nx - T) / (nx - pv), left: nx == null ? 0 : (nx - T) / speed } };
    await go(Object.assign({}, BEHIND, { up: 3.4, back: 18, look: 5 })); await ffwd(1.25);   /* low: the camera has to fit under the start gate; the first cut takes it up */
    const HOOKS = [[`last place is *OUT`, `${racers.length} countries · who survives?`], [`pick a *country`, `last place gets knocked out`], [`will *your *country survive?`, `last place is out every few seconds`]], hk = pickOne(HOOKS);
    say(hk[0], { sub: hk[1], col: '#ff4b3e' });
    speak(pickOne([`Ten countries. Last place is out!`, `Pick a country. Last place gets knocked out!`]), { must: true }); snd.cueNext = 'go';
    const views = [NEAR, BEHIND, SIDEV, HIGH]; let vi = Math.floor(rnd() * 4), T = 0, ki = 0, warn = false, fin2 = false, won = -1;
    const A = racers[KO.win], B = racers[KO.second], names = o => { const m = [`${o.say} is out!`, `Goodbye, ${o.say}!`, `${o.say}, you're out!`, `That's it for ${o.say}!`]; return m };
    while (true) {
      const slow = T > KO.t - 0.7 && T < KO.t2 + 0.25, S = strip(T); let cue = null;
      if (S.w != null && S.left < 0.75 && !warn) { warn = true; cue = 'beep' }
      const s2 = await frame(slow ? speed / FPS / 3 : speed / FPS, { st: null, ko: S, cue }); if (s2 === false) return finish(); T = s2.t;
      while (ki < KO.log.length && T >= KO.log[ki].t) { const L = KO.log[ki++], g = racers[L.k]; gone.unshift(L.k); warn = false; flash = 0.35; snd.cueNext = 'hit';
        say(`*${up1(g.name)} *IS *OUT`, { sub: L.left > 2 ? `${L.left} left` : 'final two!', col: '#ff4b3e' });
        speak(pickOne(names(g).map(cap2 => cap2.charAt(0).toUpperCase() + cap2.slice(1)))); koView = f + Math.round(0.75 * FPS) }
      if (koView && f >= koView) { koView = 0; vi++; const c = views[vi % views.length], z = [1, 1, 1, 1, .98, .95, .91, .87, .82][Math.min(8, ki)]; await view(Object.assign({}, c, { back: c.back * z, up: c.up * z })) }
      if (ki === KO.log.length && !fin2 && f / FPS - capAt / FPS > 1.3) { fin2 = true; say(`*${up1(A.name < B.name ? A.name : B.name)} vs *${up1(A.name < B.name ? B.name : A.name)}`, { sub: 'first to the line' }); speak(`${A.name < B.name ? A.say : B.say} against ${A.name < B.name ? B.say : A.say}! Who wants it?`, { must: true }); snd.x = 'crowd'; await view(DUEL) }
      if (cap && f / FPS - capAt / FPS > 1.25 && won < 0) hush();
      if (won < 0 && T >= KO.t2) { won = f; await view(Object.assign({}, DUEL, { noTags: true })); const n = ((CC.wins || {})[A.code] || 0) + 1; flash = 0.35; snd.cueNext = 'win'; snd.x = 'cheer'; cutVoice();
        say(`*${up1(A.name)} *wins`, { big: up1(A.name).length < 8, sub: `by ${KO.by.toFixed(2)}s · ${n === 1 ? 'first Country Cup win' : n + ' Country Cup wins'}`, col: '#ffd23f' });
        speak(`${A.say.charAt(0).toUpperCase() + A.say.slice(1)} ${A.code === 'USA' || A.code === 'GBR' ? 'wins' : 'wins'} it, by ${margin(KO.by)}!`, { must: true }); speak(pickOne(['Did yours survive?', 'Which country next?']), { must: true }) }
      if (won >= 0 && f - won >= FPS * Math.max(1.7, 0)) { if (left() <= 0.1 || f - won > FPS * 4.5) break }
      if (f > FPS * 58) break }
    result = { country: A.code, ids: KO.ids, by: +KO.by.toFixed(2), track: DAY };
    gone.length = 0; await go(Object.assign({}, BEHIND, { up: 3.4, back: 18, look: 5 })); await ffwd(1.25); say(hk[0], { sub: hk[1], col: '#ff4b3e' }); await hold(0.3, { st: null, ko: strip(0) });
  } else if (FORMAT === 'glowup') {
    /* a nature documentary about one player getting good: try 1 and try N set off together; the narrator follows the
       story (first try, N tries later, the gap opening, the finish), the camera cuts between the two */
    const [B, A] = racers, who = list.who, n1 = list.tries - 1;
    await startRace(LOW); await ffwd(1.2);
    say(`*try 1 vs *try ${list.tries}`, { sub: who + ' · same track, same day' });
    speak(pickOne([`Here we observe ${who}, on their very first try.`, `This is ${who}. First try. Full of hope.`, `${who}, attempt number one. Cautious. Curious.`]), { must: true });
    let said = 0;
    const lines2 = [pickOne([`Notice the racing line. The confidence.`, `A remarkable adaptation. Braking before the corner, not after.`, `It has learned where the road goes.`]),
      pickOne([`Try one, meanwhile, is still finding its way.`, `Somewhere behind, try one presses on.`, `Try one is taking the scenic route.`])];
    await race({ speed: 1.4, steady: false, views: [CH, WIDE, SIDE, CH, MAP, LOW, CH], rows: 2, leadCalls: false, capHold: 2.4, fin: [B.t], after: 2.0, cam: CH,
      onTick: async ({ T, sec, slowA }) => {
        if (said === 0 && sec > voUntil + 0.3) { if (speak(`And here is the same marble, ${n1} ${n1 === 1 ? 'try' : 'tries'} later.`)) { said++; say(`*${n1} ${n1 === 1 ? 'try' : 'tries'} later`, { sub: who }); flash = 0.2 } }
        else if ((said === 1 || said === 2) && sec > voUntil + 0.9 && T < slowA - 3.2) { if (speak(lines2[said - 1])) said++ }
        else if (said < 4 && T > slowA - 2.2 && sec > voUntil) { said = 4; speak(pickOne([`And there it is.`, `The moment arrives.`])) } },
      onDone: async () => { cutVoice(); say(`*${list.gain}s faster`, { sub: `try ${list.tries} vs try 1` }); flash = 0.3; snd.cueNext = 'win';
        speak(`${secs(+list.gain)} faster than try one.`, { must: true, delay: 0.2 }) } });
    speak(pickOne([`Practice. Paying off. Nature is beautiful.`, `Truly, one of nature's great glow-ups.`, ...(GLOW.g === G[0] ? [`From hopeful beginner to the top of the board. Nature is healing.`] : [])]), { must: true, gap: 0.4 });
    speak(`Your try one is today.`, { must: true });
    say('your *try 1 is today', { sub: SITE }); await hold(Math.max(1.6, left() + 0.3));
  } else if (FORMAT === 'crown') {
    /* the day's fight for first place as a movie trailer: every run that took #1 sets off together, labelled with the
       time it was set; the narrator walks through the day in order while they race; the last one to take it wins */
    const champ = list.champ, hands = list.hands, order = racers.map((g, k) => k);   /* racers are in the order they took first */
    await startRace(WIDE); await ffwd(1.2);
    snd.cueNext = 'braam';
    say(hands >= 2 ? `first place changed hands *${hands} *times` : `*${champ.clock}: the move that won it`, { sub: `${when} · one track · real runs` });
    speak(hands >= 2 ? pickOne([`${When}, first place changed hands ${hands} times.`, `In a world where everyone races the same track... first place changed hands ${hands} times.`]) : `${When}, it came down to one move.`, { must: true, gap: 0.35 });
    let li = 0, ticks = 0;
    await race({ speed: 1.35, steady: false, views: [CH, WIDE, LOW, SIDE, CH, MAP, LOW], rows: Math.min(4, racers.length), leadCalls: false, capHold: 2.6, fin: [champ.t], after: 2.0, cam: CH,
      onTick: async ({ T, sec, slowA }) => {
        if (++ticks % 15 === 0 && !snd.x) snd.x = 'tick';   /* a clock ticking under the whole story */
        if (li < order.length && sec > voUntil + 0.15 && T < slowA - 1.0) { const g = racers[order[li]], last = li === order.length - 1;
          const t = li === 0 ? pickOne([hands > order.length - 1 ? `${g.clock}. ${g.name} is in front.` : `${g.clock}. ${g.name} sets the time to beat.`, `${g.clock}. ${g.name} takes first.`]) : last ? `And at ${g.clock}... ${g.name}.` : pickOne([`${g.clock}. ${g.name} takes the crown.`, `${g.clock}. ${g.name} goes faster.`, `${g.clock}. Now it's ${g.name}.`]);
          if (speak(t)) { say(`*${g.clock}`, { sub: `${g.name} takes #1 · ${fmt(g.tookT)}s`, col: g.paint }); if (last) snd.x = 'braam'; else snd.cueNext = 'hit'; li++ } } },
      onDone: async () => { cutVoice(); say(`*${champ.name} holds on`, { sub: `${fmt(champ.real)}s · first place`, col: champ.paint }); flash = 0.35; snd.cueNext = 'win';
        speak(`${champ.name}. ${secs(champ.real)}. First place.`, { must: true, delay: 0.15 }) } });
    speak(pickOne([`Tonight, the crown is up for grabs again.`, `A new track. A new day. Who takes it next?`]), { must: true, gap: 0.3 });
    say(`today's track is *live`, { sub: SITE }); await hold(Math.max(1.6, left() + 0.3));
  } else if (FORMAT === 'finish') {
    const [A, B] = racers; await startRace(LOW); await ffwd(1.2 + A.t - 1.15);
    const FHOOK = [`*${A.name} vs *${B.name}`, `${list.gap}s apart for ${list.place}. who wins?`];
    say(FHOOK[0], { sub: FHOOK[1] });
    await setView(0, LOW);
    let T = 0; for (let i = 0; i < 2.1 * FPS; i++) { const s = await frame(1 / FPS / 3, { cue: i === 0 ? 'hit' : null, clk: '' }); if (s === false) return finish(); T = s.t }
    say('watch it from the *start'); flash = 0.9;
    await startRace(LOW); await ffwd(1.2);
    await race({ speed: 1.55, fin: [A.t, B.t], rows: 2, leadCalls: true, slowMul: 0.8, onDone: async () => { say(`*${A.name} by ${list.gap}`, { sub: B.name + ', so close', col: A.paint }); flash = 0.6; snd.cueNext = 'win' }, after: 1.6, capHold: 1.6 });
    say('who did you *have?', { sub: 'comment ↓' }); await hold(1.0);
    /* loop: back to the opening moment */
    await startRace(LOW); await ffwd(1.2 + A.t - 1.15); await setView(0, LOW); say(FHOOK[0], { sub: FHOOK[1] }); await hold(0.33, { clk: '' });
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
    /* the day's new marbles line up and race: hook on frame 0, gate at 1.5 s, slow-motion finish, winner, loop */
    const lineV = Object.assign({}, PACK, { back: 19, up: 14, look: 2, noTags: true }), PW = racers.slice().sort((a, c) => a.t - c.t);
    const hook = TEASE ? ['*something *new is rolling in', 'coming soon'] : LAUNCH ? ['*the update is *live', `${racers.length} new marbles · first race ever`] : [`*day ${dayN} of building a game`, 'until it goes viral'];
    const opening = async (sec) => { say(hook[0], { sub: hook[1] }); return hold(sec, { line: true, st: null }) };
    await startRace(lineV, true); await p.evaluate(() => window.__adv(16));
    if (TEASE) speak(pickOne([`Something new is rolling in.`, `Shh. Nobody's seen these yet.`]), { must: true });
    if (LAUNCH) speak(`The update is live. ${racers.length} new marbles, racing for the very first time. Pick one.`, { must: true });
    if (!(await opening(VOX ? Math.min(3.2, Math.max(1.0, left() - 0.7)) : 1.0))) return finish();
    for (const n of ['3', '2', '1']) { say('*' + n, { big: true }); if (!(await hold(0.3, { line: true, cue: 'beep' }))) return finish() }
    await ffwd(1.15); say(TEASE ? `*${DEV.text}` : `today: *${DEV.text}`); await setView(RIDE, Object.assign({}, GATE, { noTags: true }));
    snd.cueNext = 'go';
    if (LAUNCH) { speak(pickOne([`And they're away!`, `Gates down! Here we go!`]), { must: true, delay: 0.1 }); snd.x = 'crowd' }
    if (TEASE) speak(`Which one would you pick?`, { must: true, delay: 0.6 });
    const [A, B] = PW;
    let stab = -1, stabAt = 0, chatter = 0; const saidAlready = new Set();
    const dro = { cam: Object.assign({}, PACKCAM, { noTags: true }), ride: true, finishSide: true, finCam: { mode: null, back: 9, up: 4.5, look: 9, noTags: true }, fin: [A.t, B.t], rows: 3, slowMul: 0.55, capHold: 3.2,
      ...(LAUNCH ? { onLead: async (lead) => { if (speak(pickOne([`${racers[lead].name} takes the lead!`, `Here comes ${racers[lead].name}!`, `${racers[lead].name} goes to the front!`]))) snd.x = 'crowd' },
        /* between lead changes the caster keeps talking about the marbles by name (only what the standings on screen show) */
        onTick: async ({ T, sec, r, slowA, lead }) => { if (r[0] !== stab) { stab = r[0]; stabAt = sec }
          if (T > 3 && T < slowA - 2 && sec > voUntil + 2.0 && chatter < 4 && r.length > 1 && lead >= 0 && stab === lead && sec - stabAt >= 1) {
            const a = racers[lead].name, b2 = racers[r[1]].name, opts = [`${a} out in front, ${b2} chasing.`, `${b2} right on ${a}'s tail.`, `${a} still leads.`, `${b2} is closing in!`, `What a debut for ${a}.`].filter(x => !saidAlready.has(x));
            if (opts.length) { const t = pickOne(opts); if (speak(t)) { saidAlready.add(t); chatter++ } } } } } : {}),
      onDone: async () => {
      say(`*${A.name} wins`, { big: true, sub: TEASE ? 'coming soon · ' + SITE : LAUNCH ? 'race them free · ' + SITE : `follow for day ${dayN + 1}` }); flash = 0.3; snd.cueNext = 'win';
      if (LAUNCH) { snd.x = 'cheer'; cutVoice(); speak(`${A.name} wins the first ever race!`, { must: true }); speak(`Race them yourself. Daily marble dot net.`, { must: true, gap: 0.3 }) }
      if (TEASE) { cutVoice(); speak(pickOne([`Coming soon.`, `Soon.`]), { must: true }) }
      if (VOX) dro.after = Math.max(1.6, left() + 0.3) }, after: 1.6 };   /* stay on the finish until the last word is said */
    const ok = await race(dro);
    if (ok) { await startRace(lineV, true); await p.evaluate(() => window.__adv(16)); await opening(0.33) }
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
    if (DRY) { ffm.stdin.destroy(); ffm.kill(); await b.close(); console.log('contact sheet pictures are in out/'); process.exit(0) }
    ffm.stdin.end(); await new Promise(r => ffm.on('close', r)); await b.close();
    const dur = f / FPS;
    /* sound: game sounds + music. The -nomusic copy is for adding a trending sound inside TikTok. */
    const evf = path.join(OUT, OUTN + '-sfx.json'), sfx = path.join(OUT, OUTN + '-sfx.wav'), mus = path.join(OUT, OUTN + '-music.wav');
    fs.writeFileSync(evf, JSON.stringify(snd)); execFileSync('python3', [path.join(__dirname, 'sfx.py'), evf, sfx]);
    const style = process.env.MUSIC_STYLE || ({ glowup: 'glide', crown: 'drive' }[FORMAT]) || pickOne(['glide', 'glide', 'sleigh', 'drive']);
    /* a real track from tools/daily-video/music when there are any; otherwise our own generated music */
    let real = false; try { execFileSync('python3', [path.join(__dirname, 'track.py'), mus, String(Math.ceil(dur + 1)), String(seed % 100000), FORMAT], { stdio: 'inherit' }); real = true } catch (e) { }
    if (!real) try { execFileSync('python3', [path.join(__dirname, 'music2.py'), style, mus, String(Math.ceil(dur + 1)), String(seed % 1000)]) } catch (e) { execFileSync('python3', [path.join(__dirname, 'music.py'), mus, String(Math.ceil(dur + 1))]) }
    const fade = `afade=t=out:st=${Math.max(0, dur - 0.25).toFixed(2)}:d=0.25`;   /* short, so the loop back to the start isn't a gap */
    const vo = VO.filter(e => e[2] == null || e[2] > 0.05);
    if (!vo.length) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', sfx, '-i', mus, '-filter_complex', `[1:a]volume=0.9[s];[2:a]volume=${real ? 0.8 : 0.55}[m];[s][m]amix=inputs=2:normalize=0:duration=first,${fade}[a]`,
      '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', path.join(OUT, OUTN + '.mp4')]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', sfx, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-af', fade, '-shortest', '-movflags', '+faststart', path.join(OUT, OUTN + '-nomusic.mp4')]);
    } else {
      /* talking formats: the voice on top, music lower under it, a limiter so nothing clips; the -nomusic copy keeps the voice */
      const ins = vo.flatMap(e => ['-i', e[0].file]), vp = vo.map((e, i) => { const ms = Math.round(e[1] * 1000), tr = e[2] != null ? `atrim=0:${e[2].toFixed(2)},afade=t=out:st=${Math.max(0, e[2] - 0.08).toFixed(2)}:d=0.08,` : '';
        return `[${i + 3}:a]aresample=44100,${tr}volume=1.55,adelay=${ms}|${ms}[v${i}]` }).join(';'), vl = vo.map((e, i) => `[v${i}]`).join('');
      const mg = { call: 0.32, country: 0.34, glowup: 0.42, crown: 0.3 }[FORMAT] || 0.35;
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', sfx, '-i', mus, ...ins, '-filter_complex', `[1:a]volume=0.85[s];[2:a]volume=${(real ? mg * 1.4 : mg).toFixed(2)}[m];${vp};[s][m]${vl}amix=inputs=${vo.length + 2}:normalize=0:duration=first,alimiter=limit=0.89,${fade}[a]`,
        '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', path.join(OUT, OUTN + '.mp4')]);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-i', sfx, '-i', mus, ...ins, '-filter_complex', `[1:a]volume=0.85[s];${vp};[s]${vl}amix=inputs=${vo.length + 1}:normalize=0:duration=first,alimiter=limit=0.89,${fade}[a]`,
        '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', path.join(OUT, OUTN + '-nomusic.mp4')]);
    }
    fs.unlinkSync(tmp);
    fs.writeFileSync(path.join(OUT, OUTN + '.json'), JSON.stringify({ mode: OUTN, format: FORMAT, date: DAY, live: LIVE, title, caption, result, pin: result && result.country ? `Did your country survive? 👇 Tell me which one should race next. Race this track yourself, free: ${SITE}` : result ? `Which color did you pick? 👇 Race today's track free in your browser: ${SITE}` : `Play free in your browser: ${SITE} · a new track every day at midnight ET · top 3 every day get a shoutout`, music: style, seconds: +dur.toFixed(1), track: trk,
      ...(VO.length ? { voice: { character: CHAR, kokoro: VOX.voice, lines: VO.filter(e => e[2] == null || e[2] > 0.05).map(e => ({ at: +e[1].toFixed(2), text: e[0].text })) } } : {}),
      top: G.slice(0, 3).map(g => ({ name: g.name, time: fmt(g.real) })) }, null, 2));
    console.log('done', FORMAT, f, 'frames', dur.toFixed(1) + 's');
    process.exit(0);
  }
})().catch(e => { console.error(e); process.exit(1) });
