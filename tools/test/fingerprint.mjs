/* Tracks never change once their day has started (every time on the leaderboard was set on that exact track). This proves it.
   For each day it builds the world and hashes everything that decides a run: road, terrain, solid objects, trails, coins, props, animals, boosts, jumps.
     node fingerprint.mjs                 compare every day in baseline.json with the current build   (exit 1 if any day changed)
     node fingerprint.mjs --save 2026-12-23,2026-12-24     record these days (only when their change is approved, and never a day that has started)
   Always measured on High graphics: Low places some boulders and coins elsewhere (see docs/KNOWN-ISSUES.md).
   Every day is opened twice, on its own date and on a later date, because players open old tracks from "Past races". Normal there:
   coins only exist on the day itself, and tracks from before Dec 22 2026 pick up the newer look (hills, trees, breakable signs); their road doesn't change. */
import fs from 'fs'; import path from 'path'; import { HERE, serve, launch, open, days, today } from './lib.mjs';
const FILE = path.join(HERE, 'baseline.json'), base = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : {}, save = process.argv.includes('--save');
const list = days(process.argv[save ? 3 : 2], Object.keys(base).sort()); const force = process.argv.includes('--force');
const HASH = k => `(()=>{buildWorld(${JSON.stringify(k)});let h=2166136261;const f=v=>{const s=Math.round(v*1000)|0;h=Math.imul(h^s,16777619)>>>0},g=()=>{const r=h.toString(16);h=2166136261;return r};
 for(let i=0;i<NS;i++){f(PX[i]);f(PZ[i]);f(RH[i])}CPS.forEach(f);const road=g(),r=rng(7);for(let n=0;n<60000;n++)f(H((r()-.5)*760,(r()-.5)*760));const terrain=g();for(let i=0;i<NS;i+=2)for(let o=-22;o<=22;o+=2)f(H(PX[i]+TZ[i]*o,PZ[i]-TX[i]*o));const roadside=g();
 const L=[...trees.values()].flat().filter(t=>!(t.brk&&t.brk.ev==='pole')).map(t=>[t.kind||'cane',t.x,t.z,t.y,t.r,t.h]).sort((a,b)=>a[1]-b[1]||a[2]-b[2]||a[3]-b[3]||a[4]-b[4]);for(const t of L)for(let q=1;q<6;q++)f(t[q]);const solid=g();for(let n=0;n<20000;n++)f(onTrail((r()-.5)*760,(r()-.5)*760,3.1)?1:0);const trails=g();
 for(const c of COINS){f(c.x);f(c.z)}const coins=g();for(const p of PROPS){f(p.x||0);f(p.z||0)}for(const d of DEER){f(d.ci);f(d.along);f(d.speed);f(d.span);f(d.lag)}for(const b of BOOSTS){f(b.i0);f(b.off)}for(const s of SECRETS){f(s.x);f(s.z)}for(const K of KJ){f(K.i);f(K.sd);f(K.full?1:0)}
 return{road,terrain,roadside,solid,trails,extras:g(),coins,solids:L.length}})()`;
const srv = await serve(), b = await launch(); let bad = 0, later = null;
const still = async day => { const g = await open(b, srv.url, { day, quality: 'high', wait: 2000 }); await g.page.evaluate(() => { window.requestAnimationFrame = () => 0 }); return g };
for (const k of list) {
  if (save && k <= today() && base[k] && !force) { console.log(k, 'NOT saved: this day has started. A started track must not change.'); bad++; continue }
  const g = await still(k), v = await g.t(HASH(k)); if (g.errors.length) { console.log('  page error:', g.errors[0]); bad++ } await g.close();
  if (save) { base[k] = v; console.log(k, 'saved', JSON.stringify(v)); continue }
  if (!base[k]) { console.log(k, 'no baseline'); continue }
  const late = await (later || (later = await still('2027-01-05'))).t(HASH(k)), diff = Object.keys(v).filter(q => v[q] !== base[k][q]), dl = Object.keys(v).filter(q => q !== 'coins' && (k >= '2026-12-22' || ['road', 'trails'].includes(q)) && late[q] !== base[k][q]);
  if (diff.length || dl.length) bad++;
  console.log(k, diff.length ? 'CHANGED: ' + diff.join(', ') : 'same', dl.length ? '| opened later: CHANGED: ' + dl.join(', ') : '| opened later: same');
}
if (save) fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(base).sort()), null, 1) + '\n');
await b.close(); srv.close(); console.log(bad ? bad + ' problem(s)' : 'all good'); process.exit(bad ? 1 : 0);
