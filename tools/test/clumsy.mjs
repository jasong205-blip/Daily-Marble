/* Does a clumsy beginner get round? Real physics, a first race exactly as somebody new has it (Steering help by itself), four kinds of hands:
     gas   only holds the gas                    taps  presses the arrows at random
     over  steers late, too much and too long    mix   like over, and lets go of the gas and jumps as well
     left  right   holds that arrow down all the time: the help has to bring them back to the road, and round
     node clumsy.mjs [days] [kinds] [drivers]    default: today and tomorrow, all kinds, 4 drivers each.   exit 1 if anybody doesn't finish within three minutes
   With the old help (?guide=0, before Dec 30 2026) 2 out of 3 needed two minutes or never got there. */
import { serve, launch, open, days, today, nextDay } from './lib.mjs';
const list = days(process.argv[2], [today(), nextDay(today())]), kinds = (process.argv[3] || 'gas,over,mix,taps').split(','), N = process.argv[4] || '4', srv = await serve(), b = await launch(); let bad = 0;
for (const day of list) for (const kind of kinds) {
const NEW={'dm-name':'""','dm-intro':'false','dm-stats':'{"fin":0}','dm-consent':'"all"','dm-coins':'0'};
const g=await open(b,srv.url,{day,w:200,h:140,quality:'low',clock:'stepped',store:NEW});await g.t('renderer.render=()=>{},0');const R=[];
for(let n=0;n<(/gas|left|right/.test(kind)?1:+N);n++){
 const r=await g.page.evaluate(([kind,seed])=>{let s=seed*7919+13;const rnd=()=>(s=s*16807%2147483647)/2147483647,T=c=>window.__t(c);
  T("stats.fin=0;store.set('dm-assist',null);assistOn=false;helpRun=false;store.set('dm-intro',false);0");try{localStorage.removeItem('dm-assist')}catch(e){}
  T("show('intro')");document.getElementById('bIntroGo').click();let k=0;while(T('state')!=='run'&&k++<400)window.__adv(1000/60);
  let hold=0,dir=0,gas=1,off=0,offT=0,slow=0,rec=0,react=0,want=0,jump=0,maxd=0,cps=[],seen=0;
  for(let f=0;f<60*180;f++){
   if(kind!=='gas'){
    if(kind==='left'||kind==='right'){dir=f>90?(kind==='left'?1:-1):0}
    else if(kind==='taps'){if(hold--<=0){hold=6+rnd()*40;dir=rnd()<.5?0:rnd()<.5?-1:1}}
    else{ /* looks at the road ahead with a delay of about a third of a second, and holds the arrow too long */
      if(react--<=0){react=14+rnd()*16;const e=T("(()=>{const q=roadQ(pos.x,pos.z),j=Math.min(NS-1,q.i+7);return angDiff(Math.atan2(PX[j]-pos.x,PZ[j]-pos.z),yaw)})()");want=Math.abs(e)>.09?Math.sign(e):0;if(rnd()<.12)want=-want;hold=want?10+rnd()*26:0;dir=want}
      else if(hold--<=0)dir=0}
    if(kind==='mix'){if(gas>0&&rnd()<.004)gas=-Math.floor(20+rnd()*50);else if(gas<0)gas++;if(!gas)gas=1;if(rnd()<.003)jump=4}}
   T(`touch.gas=${gas>0};touch.L=${dir>0?1:0};touch.R=${dir<0?1:0};touch.jump=${jump-->0};0`);window.__adv(1000/60);
   const st=T('state');if(st==='done')break;const q=T("(()=>{const q=roadQ(pos.x,pos.z);return [q.i,q.d,Math.hypot(vel.x,vel.z),cpNext,HW]})()");if(q[1]>q[4]+2)off++;maxd=Math.max(maxd,q[1]);if(q[2]<4)slow++;else slow=Math.max(0,slow-2);if(q[3]>seen){seen=q[3];cps.push(+(f/60).toFixed(0))}
   if(slow>60*4){document.getElementById('pRec')?0:0;T('typeof recover==="function"?recover():0');rec++;slow=0}}
  const done=T('state')==='done',t=T('runT');T("touch.gas=touch.L=touch.R=touch.jump=false;0");const o={end:T("(()=>{const q=roadQ(pos.x,pos.z);return 'at '+q.i+' help '+asI+' next cp '+cpNext+' at '+CPS[cpNext]+' dist '+q.d.toFixed(0)+' v '+Math.hypot(vel.x,vel.z).toFixed(1)+' of '+NS+' stuck '+stuckT.toFixed(1)+' y '+(pos.y-H(pos.x,pos.z)).toFixed(1)})()"),done,t:+t.toFixed(1),off:+(off/60).toFixed(1),rec,cps:cps.join('/')};for(let i=0;i<60;i++)window.__adv(1000/60);return o},[kind,n+1]);R.push(r)}
const D=R.filter(r=>r.done);console.log(day,kind.padEnd(5),'finished',D.length+'/'+R.length,'times',D.map(r=>r.t).sort((a,b)=>a-b).join(' '),'| off road s',R.map(r=>r.off).join(' '),'| resets',R.map(r=>r.rec).join(' '),D.length<R.length?'| lost: '+R.filter(r=>!r.done).map(r=>(r.cps||'none')+' ['+r.end+']').join(' ; '):'',g.errors[0]||'');bad+=R.length-D.length+g.errors.length;await g.close() }
await b.close();srv.close();console.log(bad?bad+' did not finish':'everybody finished');process.exit(bad?1:0);
