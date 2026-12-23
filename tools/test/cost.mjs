/* What does a frame cost? Counts draw calls and triangles at three spots on the track, for High and Low on a phone-sized screen, and lists the heaviest things.
   Counts are exact and don't depend on this computer (speed.mjs compares drawing time).      node cost.mjs DAY [list] */
import { serve, launch, open, today } from './lib.mjs';
const day = process.argv[2] || today(), list = process.argv[3] === 'list', srv = await serve({ html: process.env.HTML }), b = await launch();
await Promise.all(['high', 'low'].map(async quality => { const g = await open(b, srv.url, { day, phone: true, w: 200, h: 400, quality, clock: 'stepped', wait: 0 });
  const r = JSON.parse(await g.t(`(()=>{const o=[];for(const f of [.06,.3,.7]){const at=Math.round(NS*f);placeAt(at);vel.set(TX[at]*28,0,TZ[at]*28);state='run';snapCam();placeMarble();updateCam(1/60);if(typeof farTick==="function"){farT=0;farTick(1)}renderer.render(scene,cam);o.push([renderer.info.render.calls,renderer.info.render.triangles])}
    const L=[];scene.updateMatrixWorld(true);const fr=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));world.traverse(m=>{if(!m.isMesh&&!m.isPoints)return;let p=m,v=1;while(p){if(!p.visible)v=0;p=p.parent}if(!v||m.frustumCulled&&!fr.intersectsObject(m))return;const G=m.geometry,t=(G.index?G.index.count:G.attributes.position.count)/3*(m.isInstancedMesh?m.count:1);L.push([Math.round(t),m.isInstancedMesh?m.count:0,G.type,m.material.type||'multi',(m.material.customProgramCacheKey?m.material.customProgramCacheKey.call(m.material):'').slice(0,12)])});
    return JSON.stringify({o,n:L.length,L:L.sort((a,b)=>b[0]-a[0]).slice(0,22),small:L.filter(x=>x[0]<300).length})})()`));
  const av = i => Math.round(r.o.reduce((a, x) => a + x[i], 0) / 3); console.log(day, quality.padEnd(5), av(0), 'draw calls |', av(1).toLocaleString(), 'triangles |', r.small, 'of', r.n, 'visible meshes are tiny', g.errors[0] || '');
  if (list) for (const l of r.L) console.log('   ', l.join('  ')); await g.close() }));
await b.close(); srv.close();
