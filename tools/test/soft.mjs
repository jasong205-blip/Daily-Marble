/* Players' browsers build the track step by step, with the second core. This proves it is the same track as built in one go (what fingerprint.mjs checks), also when something goes wrong meanwhile.
     node soft.mjs [2026-12-31,2027-01-08] [plain,lost,lvl,nojob,mute,half]
     plain  nothing goes wrong      lost   the graphics card takes its picture back in the middle and returns it      lvl   the graphics setting changes in the middle
     nojob  no second core          mute   the second core never answers
     half   it only forgets the shade of the hills: made up for a little later, in the menu */
import { serve, launch, open, days, HASH } from './lib.mjs';
const list = days(process.argv[2], ['2026-12-31', '2027-01-08']), kinds = (process.argv[3] || 'plain,lost,lvl,nojob,mute,half').split(','), srv = await serve(), b = await launch(); let bad = 0;
const at = (p, js) => `(()=>{const f=()=>{try{if(window.__t&&window.__t('BOOT.p')>=${p}){window.__hit=1;${js};return}}catch(e){}setTimeout(f,0)};f()})();`;
const TRICK = { plain: '', lvl: at(.3, "window.__t('(setLvl(LVL>0?0:1),0)')"), nojob: 'delete window.Worker;', mute: 'window.Worker=class{postMessage(){}terminate(){}};', half: "{const W=window.Worker;window.Worker=class extends W{postMessage(m){if(m.f!=='hills')super.postMessage(m)}}}",
  lost: at(.3, "const x=window.__t('renderer.getContext()').getExtension('WEBGL_lose_context');x.loseContext();setTimeout(()=>x.restoreContext(),30)") };
for (const k of list) for (const n of kinds) {
  const g = await open(b, srv.url, { day: k, quality: 'low', wait: 300, before: c => c.addInitScript('window.__DM_REAL=1;' + TRICK[n]) }), t0 = Date.now(); while (Date.now() - t0 < 60000 && !await g.page.evaluate(() => !!window.__t && !!window.__t('BOOT.ready'))) await g.page.waitForTimeout(100); await g.page.waitForTimeout(1200); const open1 = await g.t('JOB.on.size'); if (n === 'half') await g.page.waitForTimeout(9500);
  const hit = await g.page.evaluate(() => !!window.__hit), was = await g.t(HASH(k).replace(/buildWorld\("[\d-]+"\);/, '')), now = await g.t(HASH(k)), diff = Object.keys(now).filter(q => was[q] !== now[q]), miss = (n === 'lost' || n === 'lvl') && !hit || n === 'half' && !(open1 === 1 && await g.t('JOB.on.size') === 0);
  if (diff.length || g.errors.length || miss) bad++; console.log(diff.length || g.errors.length || miss ? 'FAIL' : 'ok  ', k, n.padEnd(5), diff.length ? 'other track: ' + diff.map(q => q + ' ' + was[q] + '>' + now[q]).join(', ') : 'same track', miss ? n === 'half' ? '(the hills were not made up for)' : '(it was over too soon to be tested)' : '', g.errors[0] || ''); await g.close();
}
await b.close(); srv.close(); console.log(bad ? bad + ' problem(s)' : 'all good'); process.exit(bad ? 1 : 0);
