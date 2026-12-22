/* Photos from the player's camera, to look at a change before anyone else does. LOOK AT THE PICTURES: they catch what numbers can't.
     node shot.mjs DAY '[{"at":300,"off":0,"v":25,"s":0.4}, ...]' [--desktop] [--low] [--name tag]
       at  road point (2 m apart)   off  metres left(+) or right(-) of the middle   v  speed   s  seconds of driving before the photo
     node shot.mjs DAY jumps|boosts|routes        photos of every jump / boost pad / hidden route entrance that day
   Saves to tools/test/out/shots/ */
import fs from 'fs'; import { serve, launch, open, out } from './lib.mjs';
const [day, what = 'jumps'] = process.argv.slice(2), has = f => process.argv.includes(f), tag = has('--name') ? process.argv[process.argv.indexOf('--name') + 1] : (what[0] === '[' ? 'spot' : what);
const srv = await serve(), b = await launch(), phone = !has('--desktop'), g = await open(b, srv.url, { day, phone, w: phone ? 390 : 1100, h: phone ? 700 : 620, scale: phone ? 2 : 1, quality: has('--low') ? 'low' : 'high' });
await g.page.evaluate(() => { window.requestAnimationFrame = () => 0; for (const e of document.querySelectorAll('.panel,#tops,#hud,#touch,#toast,#consent')) e.style.visibility = 'hidden' });
const list = what[0] === '[' ? JSON.parse(what) : JSON.parse(await g.t({
  jumps: 'JSON.stringify(KJ.map(K=>({at:K.i-15,off:K.full?0:-K.sd,v:20,s:.05})).concat(BIGJ?[{at:BIGJ.i-14,off:0,v:20,s:.05}]:[]))',
  boosts: 'JSON.stringify(BOOSTS.map(b=>({at:Math.max(4,b.i0-6),off:b.off*.5,v:20,s:.03})))',
  routes: 'JSON.stringify(ROUTES.map(p=>({at:Math.max(4,(p.i||60)-12),off:0,v:20,s:.05})))' }[what]));
let n = 0; for (const j of list) {
  const url = await g.t(`(()=>{const J=${JSON.stringify(j)},o=J.off||0,at=J.at,v=J.v||25;CAMOV=null;marble.visible=true;resetProps();placeAt(at);pos.x+=TZ[at]*o;pos.z-=TX[at]*o;pos.y=H(pos.x,pos.z)+R;vel.set(TX[at]*v,0,TZ[at]*v);state='run';runT=1;input.thr=1;resetTrail();snapCam();
    for(let k=0;k<Math.round((J.s||.4)*240);k++){const q=roadQ(pos.x,pos.z),la=Math.min(NS-1,q.i+7);input.steer=clamp(angDiff(Math.atan2(PX[la]+TZ[la]*o-pos.x,PZ[la]-TX[la]*o-pos.z),yaw)*4,-1,1);physics(1/240);runT+=1/240;if(k%4===3){placeMarble();stepTrail(1/60);updateCam(1/60);stepParticles(1/60)}}
    skyDome.position.copy(cam.position);if(sun.shadow){sun.position.copy(marble.position).addScaledVector(SUNDIR,120);sun.target.position.copy(marble.position);sun.target.updateMatrixWorld()}ENV2.full=true;updateEnv2();renderer.render(scene,cam);renderer.render(scene,cam);return renderer.domElement.toDataURL('image/jpeg',.92)})()`);
  const f = out('shots', `${day}-${tag}-${String(++n).padStart(2, '0')}.jpg`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f, JSON.stringify(j)) }
if (g.errors.length) console.log('page errors:', g.errors.slice(0, 3)); await b.close(); srv.close(); process.exit(g.errors.length ? 1 : 0);
