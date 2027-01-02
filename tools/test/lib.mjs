/* Shared by every check: opens the BUILT game (site/index.html; run `python3 build.py` first) in a headless browser with
   - a pretend New York date, so any day's track can be opened
   - no internet: three.js comes from node_modules, config.js is empty, everything else is blocked. Nothing here can reach the
     real database, so tests can never touch a player's data.
   - one hook, window.__t(code), which runs code inside the game's own scope (buildWorld, physics, pos, vel, RH, KJ, ROUTES ...).
     It is added on the fly while serving; no test page is ever written into site/. */
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
export const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), OUT = path.join(HERE, 'out');
export const SITE = path.join(ROOT, 'site');
const THREE = () => fs.readFileSync(path.join(HERE, 'node_modules/three/build/three.min.js'), 'utf8');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg', json: 'application/json', webmanifest: 'application/json', webp: 'image/webp', woff2: 'font/woff2' };
const MARK = 'window.__dm={';
/* html: serve this game page instead of site/index.html (to compare two builds) */
export function serve({ html, extra = {} } = {}) {
  let game = fs.readFileSync(html || path.join(SITE, 'index.html'), 'utf8');
  if (game.split(MARK).length !== 2) throw new Error('hook point "' + MARK + '" not found exactly once in the built game');
  game = game.replace(MARK, 'window.__t=c=>eval(c);\n' + MARK);
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), end = (t, b) => { r.setHeader('content-type', t); r.end(b) };
    if (extra[u] !== undefined) return end(TYPES[u.split('.').pop()] || 'text/plain', extra[u]);
    if (u === '/' || u === '/index.html') return end('text/html', game);
    if (u === '/config.js') return end('text/javascript', 'window.DM_SUPABASE=null;');
    const f = path.join(SITE, path.normalize(u)); if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end() }
    end(TYPES[f.split('.').pop()] || 'application/octet-stream', fs.readFileSync(f)) });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + srv.address().port, close: () => srv.close() })));
}
export const launch = () => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
export const days = (a, d) => (a && !a.startsWith('-') ? a.split(',') : d);
export const nextDay = (k, n = 1) => { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) };
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/* open the game on a day. phone: phone-sized touch screen. quality: 'low' | 'high'. start: exact pretend time (ISO), default noon New York.
   clock: 'real' (time runs) or 'stepped' (time only moves when window.__adv(ms) is called: physics as fast as the computer can) */
export async function open(browser, base, { day, start, phone = false, w = phone ? 390 : 1280, h = phone ? 800 : 800, scale = 1, quality = 'high', clock = 'real', store = {}, wait = 5000, before } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone, timezoneId: 'America/New_York' });
  await ctx.addInitScript(([t0, clock, st]) => {
    for (const k in st) if (localStorage.getItem(k) === null) localStorage.setItem(k, st[k]);
    const D = Date; let base = t0, r0 = D.now(); try { const s = sessionStorage.getItem('__r0'); if (s) r0 = +s; else sessionStorage.setItem('__r0', r0) } catch (e) { }
    window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(base + D.now() - r0) } static now() { return base + D.now() - r0 } };
    if (clock === 'stepped') { let vt = 1000; const q = []; window.requestAnimationFrame = f => { q.push(f); return q.length }; performance.now = () => vt; window.__adv = ms => { vt += ms; for (const f of q.splice(0)) f(vt) } }
  }, [Date.parse(start || day + 'T17:00:00Z'), clock, { 'dm-name': '"Tester"', 'dm-consent': '"all"', 'dm-intro': 'true', 'dm-mus': 'false', 'dm-snd': 'false', 'dm-stats': '{"fin":9}', 'dm-coins': '1240', 'dm-q': JSON.stringify(quality), ...store }]);
  const three = THREE();
  await ctx.route('**/*', r => { const u = r.request().url();
    if (u.includes('three.min.js')) return r.fulfill({ contentType: 'text/javascript', body: three });
    return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort() });
  if (before) await before(ctx);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load|Fetch API/.test(m.text())) errors.push(m.text().slice(0, 400)) });
  await page.goto(base + '/', { timeout: 180000 });
  if (clock === 'stepped') { for (let i = 0; i < 20; i++) { await page.evaluate(() => window.__adv(33.33)); await page.waitForTimeout(5) } } else await page.waitForTimeout(wait);
  return { page, errors, t: c => page.evaluate(c => window.__t(c), c), close: () => ctx.close() };
}
export function out(...p) { const f = path.join(OUT, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); return f }
/* everything that decides a run on day k, as short codes: used by fingerprint.mjs (did a day change?) and fair.mjs (is it the same on every graphics setting?) */
export const HASH = k => `(()=>{buildWorld(${JSON.stringify(k)});let h=2166136261;const f=v=>{const s=Math.round(v*1000)|0;h=Math.imul(h^s,16777619)>>>0},g=()=>{const r=h.toString(16);h=2166136261;return r};
 for(let i=0;i<NS;i++){f(PX[i]);f(PZ[i]);f(RH[i])}CPS.forEach(f);const road=g(),r=rng(7);for(let n=0;n<60000;n++)f(H((r()-.5)*760,(r()-.5)*760));const terrain=g();for(let i=0;i<NS;i+=2)for(let o=-22;o<=22;o+=2)f(H(PX[i]+TZ[i]*o,PZ[i]-TX[i]*o));const roadside=g();
 const L=[...trees.values()].flat().filter(t=>!(t.brk&&t.brk.ev==='pole')).map(t=>[t.kind||'cane',t.x,t.z,t.y,t.r,t.h]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]||a[3]-b[3]||a[4]-b[4]);for(const t of L)for(let q=1;q<6;q++)f(t[q]);const solid=g();for(let n=0;n<20000;n++)f(onTrail((r()-.5)*760,(r()-.5)*760,3.1)?1:0);const trails=g();
 for(const c of COINS){f(c.x);f(c.z)}const coins=g();for(const p of PROPS){f(p.x||0);f(p.z||0)}for(const d of DEER){f(d.ci);f(d.along);f(d.speed);f(d.span);f(d.lag)}for(const b of BOOSTS){f(b.i0);f(b.off)}for(const s of SECRETS){f(s.x);f(s.z)}for(const K of KJ){f(K.i);f(K.sd);f(K.full?1:0)}
 return{road,terrain,roadside,solid,trails,extras:g(),coins,solids:L.length}})()`;
