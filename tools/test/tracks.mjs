/* Where each day's track starts, where its checkpoints are and where it ends, for the database: a time counts on the day's own track.
   The page is opened afresh ON each of the days, exactly as a player gets it, never once for all of them: what a page builds can depend on the date it was opened.
   It also builds the next day in the same page (somebody who left it open past midnight) and stops if that would be a different track.
     node tracks.mjs [FIRST DAY] [HOW MANY DAYS] [FILE]       default: today, 90 days, tools/test/out/tracks.json. Q=high PHONE=1: as another device gets it */
import fs from 'fs'; import { serve, launch, open, today, nextDay, out } from './lib.mjs';
const first = process.argv[2] || today(), n = +(process.argv[3] || 90), file = process.argv[4] || out('tracks.json'), D = Array.from({ length: n }, (_, i) => nextDay(first, i)), srv = await serve(), b = await launch(), O = {}, N = {}; let k = 0, bad = 0;
const READ = `(()=>{const P=i=>[+PX[i].toFixed(1),+PZ[i].toFixed(1)];return JSON.stringify({w:HW,s:P(0),c:CPS.map(P)})})()`;
await Promise.all([0, 1, 2, 3].map(async () => { while (k < n) { const d = D[k++], g = await open(b, srv.url, { day: d, w: 120, h: 80, phone: !!process.env.PHONE, quality: process.env.Q || 'low', wait: 0, before: c => c.addInitScript('window.requestAnimationFrame=()=>0') });   /* nothing is drawn */
  if (await g.t('dayKey') !== d) { console.log(d, 'did not open'); bad++ } O[d] = await g.t(READ); const m = nextDay(d); N[m] = await g.t(`(buildWorld('${m}'),${READ})`); if (g.errors.length) { console.log(d, 'page error:', g.errors[0]); bad++ } await g.close() } }));
const S = {}; for (const d of D) { S[d] = O[d] && JSON.parse(O[d]); if (!S[d] || S[d].c.length < 3 || S[d].s.some(v => !isFinite(v))) { console.log('no track for', d); bad++ } if (N[d] && N[d] !== O[d]) { console.log(d, 'differs in a page opened the day before'); if (d > today()) bad++ } }
if (!bad) fs.writeFileSync(file, JSON.stringify(S)); console.log(bad ? bad + ' problem(s), nothing written' : `${n} tracks, ${D[0]} to ${D[n - 1]}`); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
