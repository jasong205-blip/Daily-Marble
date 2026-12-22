/* Drives the parts a normal lap can miss: every hidden route from end to end, every snow jump at several speeds and positions, and the leap.
     node drive.mjs [days]        default: today and the next 9 days        exit 1 if a hidden route can't be driven */
import { serve, launch, open, days, today, nextDay } from './lib.mjs';
const list = days(process.argv[2], Array.from({ length: 10 }, (_, i) => nextDay(today(), i)));
const DRIVE = `(()=>{const out=[],to=(x,z,k=4)=>clamp(angDiff(Math.atan2(x-pos.x,z-pos.z),yaw)*k,-1,1);
const start=(x,z,ux,uz,v)=>{resetProps();placeAt(6);pos.set(x,0,z);pos.y=H(x,z)+R+.05;yaw=camYaw=Math.atan2(ux,uz);vel.set(ux*v,0,uz*v);state='run';runT=1;cpNext=0;input.thr=1;input.back=false;input.steer=0};
/* hidden routes: follow the middle line at a careful speed */
ROUTES.forEach((p,n)=>{const m=p.length,[x0,z0]=p[0],[x1,z1]=p[Math.min(3,m-1)],l=Math.hypot(x1-x0,z1-z0)||1;start(x0,z0,(x1-x0)/l,(z1-z0)/l,16);let k=0,t=0,ms=0,stuck=0;const N=p.map((q,i)=>i?Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]):0),tot=N.reduce((a,b)=>a+b,0);
  for(;t<70;t+=1/240){while(k<m-1&&Math.hypot(p[k][0]-pos.x,p[k][1]-pos.z)<4.5)k++;let g=k,d=0;while(g<m-1&&d<5)d+=N[++g];input.steer=to(p[g][0],p[g][1]);const sp=Math.hypot(vel.x,vel.z);input.thr=sp<(Math.abs(input.steer)>.6?10:19)?1:0;input.back=sp>24;physics(1/240);ms=sp<1.5?ms+1/240:0;if(ms>4){stuck=1;break}if(k>=m-1&&Math.hypot(p[m-1][0]-pos.x,p[m-1][1]-pos.z)<6)break}
  out.push((stuck||t>=70?'FAIL ':'ok   ')+'route '+(n+1)+' ('+p.kind+', '+tot.toFixed(0)+' m) '+(stuck?'stuck at '+k+'/'+m:t>=70?'too slow at '+k+'/'+m:t.toFixed(1)+' s'))});
/* snow jumps */
for(const K of KJ)for(const [v,ta] of K.full?[[10,0],[26,0],[40,0],[54,0],[36,5]]:[[10,5],[26,5],[40,5],[52,5],[36,3]]){start(K.x-K.ux*30+K.nx*ta,K.z-K.uz*30+K.nz*ta,K.ux,K.uz,v);if(v<20)input.thr=0;let air=0,mx=0,land=null,up=0,slow=99;
  for(let t=0;t<6;t+=1/240){const ex=pos.x-K.x,ez=pos.z-K.z,sa=ex*K.ux+ez*K.uz;if(v<20)input.thr=Math.hypot(vel.x,vel.z)<v?.8:0;if(sa<0)input.steer=to(K.x+K.nx*ta+K.ux*6,K.z+K.nz*ta+K.uz*6);else{const q=roadQ(pos.x,pos.z),j=Math.min(NS-1,q.i+10);input.steer=to(PX[j],PZ[j],2.5)}physics(1/240);if(sa>-14&&sa<20)slow=Math.min(slow,Math.hypot(vel.x,vel.z));if(sa>-2&&!grounded&&!land){air+=1/240;mx=Math.max(mx,pos.y-R-H(pos.x,pos.z));up=1}else if(up&&grounded&&!land&&air>.12)land=[sa,roadQ(pos.x,pos.z).d]}
  out.push((slow<2?'FAIL ':land&&land[1]>HW+3?'look ':'ok   ')+(K.full?'big jump':'side jump')+' at '+K.i+', '+v+' m/s: air '+air.toFixed(2)+' s, '+mx.toFixed(1)+' m high'+(land?', lands '+land[0].toFixed(0)+' m on, '+land[1].toFixed(1)+' m from the middle':', rolls over'))}
/* the leap: straight run-ups */
if(BIGJ)for(const v of [24,34,44]){const B=BIGJ;start(B.x-B.ux*40,B.z-B.uz*40,B.ux,B.uz,v);let air=0,up=0,land=null;for(let t=0;t<7;t+=1/240){const a=(pos.x-B.x)*B.ux+(pos.z-B.z)*B.uz;input.steer=a<0?to(B.x+B.ux*Math.min(a+15,12),B.z+B.uz*Math.min(a+15,12)):0;physics(1/240);if(a>-1.5&&!grounded){air+=1/240;up=1}else if(up&&grounded&&!land&&air>.3){const q=roadQ(pos.x,pos.z);land=[q.i,q.d];break}}
  out.push((land&&land[0]>B.i+20&&land[1]<HW+9?'ok   ':'look ')+'the leap at '+v+' m/s: air '+air.toFixed(2)+' s, lands at road point '+(land?land[0]+', '+land[1].toFixed(1)+' m from the middle':'?')+' (from '+B.i+', aiming for '+B.j+')')}
return out.join('\\n')})()`;
const srv = await serve(), b = await launch(); let bad = 0;
for (const day of list) { const g = await open(b, srv.url, { day, w: 300, h: 200, quality: 'low', wait: 3000 }); await g.page.evaluate(() => { window.requestAnimationFrame = () => 0 });
  const r = (await g.t(DRIVE)) || 'nothing to drive'; bad += (r.match(/^FAIL/gm) || []).length + (g.errors.length ? 1 : 0); console.log(day + '\n  ' + r.replace(/\n/g, '\n  ') + (g.errors.length ? '\n  page error: ' + g.errors[0] : '')); await g.close() }
await b.close(); srv.close(); console.log(bad ? bad + ' problem(s)' : 'all driven ("look" = worth a look, not a failure)'); process.exit(bad ? 1 : 0);
