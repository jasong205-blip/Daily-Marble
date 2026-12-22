/* Photos of every menu screen, the race screen and the finish screen, on a phone and on a computer.
     node screens.mjs [DAY] [phone,desktop]      saves to tools/test/out/screens/ */
import { serve, launch, open, out, today } from './lib.mjs';
const day = process.argv[2] || today(), kinds = (process.argv[3] || 'phone,desktop').split(','), srv = await serve(), b = await launch(); let bad = 0;
for (const kind of kinds) { const phone = kind === 'phone', o = { day, phone, w: phone ? 390 : 1280, h: 800, scale: phone ? 1.5 : 1 };
  const g = await open(b, srv.url, o), p = g.page, snap = async n => { await p.waitForTimeout(400); await p.screenshot({ path: out('screens', `${day}-${kind}-${n}.jpg`), type: 'jpeg', quality: 85, timeout: 120000 }) };
  await g.t('(window.requestAnimationFrame=()=>0,0)');
  const scroll = async (id, n, max) => { for (let k = 0; k < max; k++) { await snap(n + (k + 1)); if (!await p.evaluate(id => { const e = document.getElementById(id), t = e.scrollTop; e.scrollTop += e.clientHeight * .86; return e.scrollTop > t + 4 }, id)) break } };
  await scroll('menu', '1-menu-', 3);
  for (const [id, btn] of [['shop', 'bShop'], ['board', 'bBoard'], ['settings', 'bSet'], ['how', 'bHow'], ['past', 'fPast'], ['sup', 'bSup']]) {
    const ok = await p.evaluate(([id, btn]) => { window.__t("show('menu')"); document.getElementById(btn)?.click(); const s = document.getElementById(id); if (s.hidden) window.__t("show('" + id + "')"); return !s.hidden }, [id, btn]);
    await p.waitForTimeout(1200); if (!ok) { console.log(kind, id, 'did not open'); bad++ } await scroll(id, '2-' + id + '-', 3) }
  if (g.errors.length) { console.log(kind, 'page error:', g.errors[0]); bad++ } await g.close();
  const r = await open(b, srv.url, o); await r.page.evaluate(() => document.getElementById('bPlay').click()); await r.page.waitForTimeout(9000); await r.page.screenshot({ path: out('screens', `${day}-${kind}-3-race.jpg`), type: 'jpeg', quality: 85, timeout: 120000 });
  await r.t('(placeAt(NS-14),runT=49.975,finish(),0)').catch(e => { console.log('finish:', e.message.slice(0, 120)); bad++ }); await r.page.waitForTimeout(4000); await r.page.screenshot({ path: out('screens', `${day}-${kind}-4-finish.jpg`), type: 'jpeg', quality: 85, timeout: 120000 });
  if (r.errors.length) { console.log(kind, 'page error:', r.errors[0]); bad++ } await r.close(); console.log(kind, 'done') }
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
