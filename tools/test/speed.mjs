/* Did a change make drawing slower? Compares the current build with another built page on the same spots. The times are from software drawing,
   so only the comparison means anything, not the numbers themselves.
     git show origin/main:site/index.html > /tmp/live.html && node speed.mjs /tmp/live.html [DAY] [ROUNDS]      (more rounds = steadier; one takes about 2 minutes) */
import { serve, launch, open, today } from './lib.mjs';
const other = process.argv[2], day = process.argv[3] || today(), rounds = +(process.argv[4] || 1), b = await launch(), res = {};
for (const q of ['high', 'low']) for (let round = 0; round < rounds; round++) for (const [name, html] of [['other', other], ['this', undefined]]) { if (name === 'other' && !other) continue;
  const srv = await serve({ html }), g = await open(b, srv.url, { day, phone: true, h: 700, quality: q }); await g.page.evaluate(() => { window.requestAnimationFrame = () => 0 });
  const r = JSON.parse(await g.t(`(()=>{const gl=renderer.getContext(),px=new Uint8Array(4),o=[];for(const f of [.06,.3,.7]){const at=Math.round(NS*f);resetProps();placeAt(at);vel.set(TX[at]*28,0,TZ[at]*28);state='run';runT=1;snapCam();let t=0,n=0;for(let k=0;k<5;k++){for(let s=0;s<4;s++)physics(1/240);placeMarble();stepTrail(1/60);updateCam(1/60);stepParticles(1/60);const c=performance.now();updateEnv2();renderer.render(scene,cam);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);if(k>1){t+=performance.now()-c;n++}}o.push(t/n)}return JSON.stringify({ms:o.reduce((a,b)=>a+b)/o.length,draws:renderer.info.render.calls,tris:renderer.info.render.triangles})})()`));
  (res[q + ' ' + name] ||= []).push(r); await g.close(); srv.close() }
for (const k in res) console.log(k.padEnd(11), 'best', Math.min(...res[k].map(r => r.ms)).toFixed(0), 'ms |', res[k][0].draws, 'draw calls |', res[k][0].tris.toLocaleString(), 'triangles'); await b.close();
