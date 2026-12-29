/* A marble with something standing on it (Sammy Huttt's mustache): shop window, buying, owning, leaderboard, ghost, replay and crowd, against a pretend
   database that charges and refuses like the real one. Never touches the real one.     node stache.mjs phone|desktop      pictures: out/stache/ */
import { serve, launch, open, out } from './lib.mjs';import fs from 'fs';
const [,,dev='phone',day='2026-12-29']=process.argv;const S=out('stache','x').slice(0,-1),ph=dev==='phone';let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'  ok  ':'  FAIL',n,x)};
const FAKE=`(()=>{const day='${day}',me='11111111-1111-4111-8111-111111111111',id=i=>'22222222-2222-4222-8222-'+String(i).padStart(12,'0');const L=k=>{try{return JSON.parse(localStorage.getItem('__srv'))||null}catch(e){return null}};
 const D=window.__db=L()||{coins:450,owned:['silver','t-none'],mine:null,cost:{sammy:200},stats:{fin:9},mySkin:null};const save=()=>localStorage.setItem('__srv',JSON.stringify(D));window.__calls=[];
 const runs=[[id(0),day,41.2,4,'sammy','t-none'],[id(1),day,43.5,2,'silver','t-none'],[id(2),day,44.1,7,'sammy','t-none'],[id(3),day,46.8,3,'nosuchmarble','t-none']];
 const rpc=async(fn,a)=>{__calls.push([fn,a]);const E=m=>({data:null,error:{code:'P0001',message:m}}),w=()=>({coins:D.coins,owned:D.owned,stats:D.stats});const all=D.mine?runs.concat([D.mine]):runs;
  if(fn==='get_board')return{data:{at:new Date().toISOString(),full:true,runs:all,names:Object.fromEntries(all.map(r=>[r[0],[r[0]===me?'Tester':['Sammy Fan','Bo','Cat','Di'][+r[0].slice(-1)],null]])),counts:{[day]:all.length}}};
  if(fn==='get_profile')return{data:w()};if(fn==='set_name')return{data:null};
  if(fn==='get_shop_today')return{data:{day,deal:null,spotlight:null,box5:null,packs:[],ladder:{v:2}}};
  if(fn==='buy_item'){if(window.__drop){window.__drop=0;D.coins-=200;D.owned.push(a.p_item);save();throw new Error('Failed to fetch')}const c=D.cost[a.p_item];if(!c)return E("That can't be bought");if(D.owned.includes(a.p_item))return{data:w()};if(D.coins<c)return E('Not enough coins');D.coins-=c;D.owned.push(a.p_item);save();return{data:w()}}
  if(fn==='submit_run'){D.mySkin=D.owned.includes(a.p_skin)?a.p_skin:'silver';D.mine=[me,day,a.p_t,1,D.mySkin,a.p_trail];save();return{data:null}}
  if(fn==='submit_ghost'){return{data:null}}
  if(fn==='get_top_ghosts'||fn==='get_ghost')return{data:null};return{data:null}};
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:me,is_anonymous:true}}}}),getUser:async()=>({data:{user:{id:me,is_anonymous:true}}})},rpc,functions:{invoke:async()=>({})}})};
 Object.defineProperty(window,'DM_SUPABASE',{get:()=>({url:'https://x.supabase.co',key:'k'}),set(){}})})()`;
const srv=await serve(),b=await launch(),add=async c=>{await c.addInitScript(FAKE)};
const g=await open(b,srv.url,{day,phone:ph,w:ph?390:1280,h:ph?800:760,scale:ph?2:1,quality:'low',before:add,wait:6000,store:{'dm-coins':'0'}}),p=g.page;
const c=async s=>{await p.evaluate(s=>{const e=document.querySelector(s);if(!e)throw new Error('missing '+s);e.click()},s);await p.waitForTimeout(500)};
await c('#bShop');await p.waitForTimeout(1500);await p.screenshot({path:S+dev+'-shop.png'});
ok('window of the shop shows Sammy Huttt',await p.evaluate(()=>document.querySelector('#shopNow .fhn').textContent)==='Sammy Huttt');
ok('Rare marble, 200 coins',await p.evaluate(()=>{const e=document.querySelector('#shopNow');return e.dataset.r==='Rare'&&/Rare marble/i.test(e.textContent)&&e.querySelector('.fhp').textContent.trim()==='200'}),await p.evaluate(()=>document.querySelector('#shopNow').textContent.slice(0,140)));
ok('live 3D picture runs',await p.evaluate(()=>document.querySelector('#shopNow .stg').classList.contains('live')));
ok('first in the New row',await p.evaluate(()=>document.querySelector('.skins.row .skin b').textContent)==='Sammy Huttt');
await c('#shopNow [data-act="hbuy"]');await p.waitForTimeout(400);await p.screenshot({path:S+dev+'-buy.png'});
const conf='.sheet [data-act="confirm"],.buypop [data-act="confirm"],#buyPop [data-act="confirm"],[data-act="confirm"]';await c(conf);await p.waitForTimeout(900);await p.screenshot({path:S+dev+'-bought.png'});
ok('charged 200 once',await p.evaluate(()=>__db.coins===250&&__db.owned.filter(x=>x==='sammy').length===1&&__calls.filter(c=>c[0]==='buy_item').length===1),await p.evaluate(()=>JSON.stringify([__db.coins,__db.owned])));
ok('wallet on the page is 250',await g.t('coins')===250);
const eq=await p.evaluate(()=>{const e=document.querySelector('[data-act="equip"][data-id="sammy"],[data-act="equipNew"][data-id="sammy"]');if(e)e.click();return!!e});await p.waitForTimeout(400);
ok('equipped',await g.t("skinId==='sammy'&&skinNow.id==='sammy'"),eq?'(by the button)':'(on buying)');ok('saved on the device',await p.evaluate(()=>localStorage.getItem('dm-skin'))==='"sammy"');
await g.close();
// come back later: a new page, same account
const srvState=await (async()=>JSON.stringify({coins:250,owned:['silver','t-none','sammy'],mine:null,cost:{sammy:200},stats:{fin:9}}))();
const h=await open(b,srv.url,{day,phone:ph,w:ph?390:1280,h:ph?800:760,scale:ph?2:1,quality:'low',before:add,wait:6000,store:{'__srv':srvState,'dm-skin':'"sammy"','dm-owned':'["sammy"]'}}),q=h.page;
ok('after a reload still Sammy',await h.t("skinNow.id==='sammy'&&stMe&&stMe.visible"));
// another device: signed in, nothing stored here, the account owns him
const k=await open(b,srv.url,{day,phone:ph,quality:'low',before:add,wait:6000,store:{'__srv':srvState}});ok('new device: the account owns him',await k.t("has(byId('sammy'))"));await k.close();
// leaderboard
await q.evaluate(()=>{document.querySelector('#bLB,#bBoard,[id*="oard"]')});
const lb=await h.t("(()=>{const e=[...document.querySelectorAll('button')].find(b=>/^\\s*Leaderboard/.test(b.textContent)&&b.offsetParent);e&&e.click();return!!e})()");await q.waitForTimeout(1200);await q.screenshot({path:S+dev+'-board.png'});
ok('leaderboard opened',lb);ok('two racers with a mustache on the board',await q.evaluate(()=>document.querySelectorAll('.ball.xs[style*="--stache"]').length)>=2,await q.evaluate(()=>document.querySelectorAll('.ball.xs[style*="--stache"]').length));
ok('an unknown marble falls back to silver',await q.evaluate(()=>document.querySelectorAll('.lbr').length)>=4);
// ghost, replay, crowd
await q.evaluate(()=>{window.requestAnimationFrame=()=>0;for(const e of document.querySelectorAll('.panel,#tops,#touch,#toast,#consent'))e.style.visibility='hidden'});
const mk="(o,n0=0)=>{const d=[];for(let i=20+n0;i<140;i+=1){const f=i;d.push(PX[f]+TZ[f]*o,RH[f]+R,PZ[f]-TX[f]*o)}return new Float32Array(d)}";
const shot=async n=>{const u=await h.t("(()=>{updateCam(1/60);stTick();skyDome.position.copy(cam.position);cullTick(true);ENV2.full=true;updateEnv2();renderer.shadowMap.needsUpdate=true;renderer.render(scene,cam);return renderer.domElement.toDataURL('image/jpeg',.93)})()");fs.writeFileSync(S+dev+'-'+n+'.jpg',Buffer.from(u.split(',')[1],'base64'))};
await h.t(`(()=>{CAMOV=null;show(null);state='run';placeAt(40);pos.x+=TZ[40]*-1.6;pos.z-=TX[40]*-1.6;pos.y=H(pos.x,pos.z)+R;vel.set(TX[40]*20,0,TZ[40]*20);placeMarble();snapCam();ghostWho='22222222-2222-4222-8222-000000000000';ghostSkinId=null;ghostSkin();setGhostTag('Sammy Fan');ghost.visible=true;const a=44;ghost.position.set(PX[a]+TZ[a]*2.2,RH[a]+R+.1,PZ[a]-TX[a]*2.2);for(let i=0;i<30;i++)updateCam(1/60)})()`);await shot('ghost');
ok('ghost wears the mustache',await h.t("stGh&&stGh.visible&&stGh.material.transparent"));
ok('your own best stays the pale ghost',await h.t("(()=>{const w=ghostWho;ghostWho=null;ghostSkin();stTick();const r=!stGh.visible&&ghost.material===ghostBaseMat;ghostWho=w;ghostSkin();stTick();return r&&stGh.visible})()"));
await h.t(`(()=>{const mk=${mk};startBroadcast([{d:mk(0),rate:10,skin:'sammy',tag:'Sammy Fan 0:41.20'},{d:mk(2.4,-3),rate:10,skin:'silver',tag:'Bo'},{d:mk(-2.4,-4),rate:10,skin:'sammy',tag:'Cat'}]);for(let i=0;i<150;i++){stepBroadcast(1/30);updateCam(1/30)}})()`);await shot('replay');
ok('replay: two mustaches, on their marbles',await h.t("BC.g.filter(o=>o.st&&o.st.visible).length===2&&BC.g.every(o=>!o.st||new THREE.Vector3().setFromMatrixPosition(o.st.matrix).distanceTo(o.m.position)<.001)"));
ok('upright: its up points up on the screen',await h.t("BC.g.filter(o=>o.st).every(o=>new THREE.Vector3().setFromMatrixColumn(o.st.matrix,1).normalize().dot(cam.up)>.8)"));
ok('filming helper sees the marble behind it',await h.t("(()=>{const p=BC.g[0].m.position,r=__dm.film.seen([[p.x-6,p.y+3,p.z-6],[p.x,p.y,p.z],50],1);return r[0][0]>.6})()"));
await h.t("(()=>{BC.view.mode='map';for(let i=0;i<4;i++){stepBroadcast(1/30);updateCam(1/30)}})()");await shot('top');
await h.t(`(()=>{const mk=${mk};startBroadcast(Array.from({length:60},(_,i)=>({d:mk((i%9-4)*1.1,-Math.floor(i/9)*2),rate:10,skin:i%3?'sammy':'red',crowd:1})));for(let i=0;i<120;i++){stepBroadcast(1/30);updateCam(1/30)}})()`);await shot('crowd');
ok('crowd: one drawn batch of mustaches',await h.t("BC.insts.length===3&&BC.insts.filter(i=>i.geometry===stGeoC).map(i=>i.count).join()==='40'"));
const kids=await h.t("(()=>{const n=()=>scene.children.filter(o=>o.geometry&&o.geometry===stGeoC).length;stopBroadcast();return n()})()");ok('nothing left behind after a replay (only you and the ghost)',kids===2,kids);
ok('no page errors',!h.errors.length&&!g.errors.length&&!k.errors.length,[...g.errors,...h.errors,...k.errors].slice(0,3).join(' | '));
await b.close();srv.close();console.log(dev,bad?bad+' problem(s)':'Sammy all good');process.exit(bad?1:0)
