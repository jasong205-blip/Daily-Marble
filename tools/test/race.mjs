/* Can every track be finished? Two drivers race each day with the real physics, sped up:
     auto    the game's own test robot at full skill (also takes the side jumps)
     assist  a hands-off player: Steering help on, holding the gas
     node race.mjs [days] [auto,assist]        default: today and the next 9 days, both drivers       exit 1 if anyone doesn't finish */
import { serve, launch, open, days, today, nextDay } from './lib.mjs';
const list = days(process.argv[2], Array.from({ length: 10 }, (_, i) => nextDay(today(), i))), modes = (process.argv[3] || 'auto,assist').split(',');
const srv = await serve(), b = await launch(); let bad = 0;
for (const day of list) for (const mode of modes) {
  const g = await open(b, srv.url, { day, w: 200, h: 140, quality: 'low', clock: 'stepped', store: { 'dm-assist': mode === 'assist' ? 'true' : 'false' } }), p = g.page;
  await g.t('renderer.render=()=>{},0');   /* physics only: thousands of drawn frames in one go overload the software graphics and log false shader errors */
  if (mode === 'assist') { await p.evaluate(() => document.getElementById('bPlay').click()); await p.keyboard.down('ArrowUp') }
  else await p.evaluate(() => { window.__dm.auto.on = true; window.__dm.auto.skill = 1; document.getElementById('bPlay').click() });
  const r = await p.evaluate(() => { for (let k = 0; k < 60 * 150; k++) { window.__adv(1000 / 60); if (!document.getElementById('done').hidden) return document.getElementById('fTime').textContent }
    const q = window.__t('(()=>{const q=roadQ(pos.x,pos.z);return "stuck near road point "+q.i+" of "+NS+", "+q.d.toFixed(0)+" m from the middle"})()'); return 'DID NOT FINISH: ' + q });
  if (/DID NOT/.test(r) || g.errors.length) bad++;
  console.log(day, mode.padEnd(6), r, g.errors.length ? 'page error: ' + g.errors[0] : ''); await g.close();
}
await b.close(); srv.close(); console.log(bad ? bad + ' problem(s)' : 'all finished'); process.exit(bad ? 1 : 0);
