/* The start line of every coming day as a small picture: it is on the screen in the first second, while the game itself is still loading, and the real thing takes its place without a jump
   (same camera, see heroCam in the game). Phones held upright get the tall one, everything else the wide one. Days without a picture use winter-*.webp or green-*.webp.
     node startpics.mjs 2027-01-01 60        that day and the 59 after it      (about 10 seconds a day; run it for new days, and again when the look of the start changes)
     node startpics.mjs 2027-01-01 1 look    only into tools/test/out/start, to look at */
import fs from 'fs'; import path from 'path'; import { serve, launch, open, nextDay, today, SITE, out } from './lib.mjs';
const from = process.argv[2] || today(), n = +(process.argv[3] || 1), look = process.argv[4] === 'look', dir = look ? path.dirname(out('start', 'x')) : path.join(SITE, 'start'); fs.mkdirSync(dir, { recursive: true });
const srv = await serve(), b = await launch(); let day = from, sum = 0; const NF = path.join(dir, 'names.json'), names = {};
for (let i = 0; i < n; i++, day = nextDay(day)) {
  const g = await open(b, srv.url, { day, w: 1664, h: 640, quality: 'high', wait: 400, store: { 'dm-stats': '{"fin":0}' } }); if (g.errors.length) console.log(day, g.errors[0]);
  for (const [k, w, h, q] of [['l', 1664, 640, .55], ['p', 620, 1000, .62]]) {
    await g.page.setViewportSize({ width: w, height: h }); await g.page.waitForTimeout(250);
    const url = await g.page.evaluate(q => { const T = c => window.__t(c); T("(()=>{demoStop();show(null);document.getElementById('hud').hidden=true;prNow=1;renderer.setPixelRatio(1);resize();placeAt(0);placeMarble();HC.a=0;heroCam([.5,cam.aspect<.8?.5:.47]);return 0})()");
      /* a few pictures, so that the shadows, the reflection on the marble and the lights are all there */
      for (let i = 0; i < 3; i++) T("(()=>{ENV2.full=true;SHD.q='';const s=state;state='count';countT=3;try{shadowTick()}catch(e){}if(typeof envTick==='function')envTick();HC.a=0;HC.my=0;heroCam([.5,cam.aspect<.8?.5:.47]);cullTick(true);skyDome.position.copy(cam.position);renderer.render(scene,cam);state=s;return 0})()");
      const c = document.getElementById('c'); T('(renderer.render(scene,cam),0)'); return c.toDataURL('image/webp', q) }, q);
    const buf = Buffer.from(url.split(',')[1], 'base64'), f = path.join(dir, `${day}-${k}.webp`); fs.writeFileSync(f, buf); sum += buf.length; if (k === 'l') names[day] = await g.t('biome.name'); if (look || n < 4) console.log(path.basename(f), Math.round(buf.length / 1024) + ' KB') }
  await g.close() }
/* the names of the tracks: build.py puts them into the page, so the name is there in the first moment as well */
if (!look) { const all = { ...(fs.existsSync(NF) ? JSON.parse(fs.readFileSync(NF)) : {}), ...names }; fs.writeFileSync(NF, JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 0).replaceAll('","', '",\n"') + '\n') }
await b.close(); srv.close(); console.log(n + ' days, ' + Math.round(sum / 1024) + ' KB together');
