/* The leaderboard against a pretend database: the new get_board (all once, then only changes), the old get_lb when the new one isn't there,
   a day with more racers than the board holds, and racing before giving a name. Never touches the real one.     node board.mjs */
import { serve, launch, open } from './lib.mjs';
const day = '2026-12-28', srv = await serve(), b = await launch(); let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? '  ok  ' : '  FAIL', n, x) };
export const FAKE = old => `(()=>{const day='${day}',me='11111111-1111-4111-8111-111111111111',id=i=>'22222222-2222-4222-8222-'+String(i).padStart(12,'0');window.__calls=[];window.__db={runs:Array.from({length:300},(_,i)=>[id(i),day,30+i*.05,2,'silver','t-none']),n:812,mine:null,late:null};
  const rpc=async(fn,a)=>{__calls.push([fn,JSON.stringify(a||{}).length<400?a:'...']);const D=__db,who=l=>Object.fromEntries(l.map(r=>[r[0],[r[0]===me?(D.name||null):'P'+(+r[0].slice(-4)),null]]));
    if(fn==='get_board'){if(${old})return{data:null,error:{code:'PGRST202',message:'no function'}};const all=D.mine?D.runs.concat([D.mine]):D.runs,runs=a&&a.p_since?(D.late||[]):all;D.late=null;return{data:{at:new Date().toISOString(),full:!(a&&a.p_since),runs,who:who(runs),days:{[day]:[D.n,D.mine?700:null]}}}}
    if(fn==='get_lb')return{data:D.runs.slice(0,9).map(r=>({user_id:r[0],name:'P'+(+r[0].slice(-4)),day:r[1],best_t:r[2],attempts:2,skin:'silver',trail:'t-none'}))};
    if(fn==='set_name'){D.name=a.p_name;return{data:null}}if(fn==='get_profile')return{data:{coins:0,owned:['silver','t-none'],stats:{}}};if(fn==='submit_run'){D.pend=a;return{data:null}}if(fn==='submit_ghost'){D.mine=[me,day,a.p_t,1,'silver','t-none'];D.late=[D.mine];return{data:null}}return{data:null}};
  window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:me,is_anonymous:true}}}}),getUser:async()=>({data:{user:{id:me,is_anonymous:true}}})},rpc,functions:{invoke:async()=>({})}})};
  Object.defineProperty(window,'DM_SUPABASE',{get:()=>({url:'https://x.supabase.co',key:'k'}),set(){}})})()`;
async function page(old, store = {}) { const add = async ctx => { await ctx.addInitScript(FAKE(old)) }; return open(b, srv.url, { day, phone: true, w: 390, h: 740, quality: 'low', wait: 3500, store, before: add }) }
if (process.argv[1].endsWith('board.mjs')) {
  await Promise.all([(async () => { const g = await page(false), n = c => g.page.evaluate(c => window.__t(c), c), calls = f => g.page.evaluate(f => __calls.filter(c => c[0] === f).length, f);
    ok('new board loads', await n("lbState==='live'&&board(dayKey).length===300")); ok('counts everyone, not only the board', await n("racersOf(dayKey,board(dayKey))") === 812); ok('old function not used', await calls('get_lb') === 0);
    await g.page.evaluate(d => { __db.late = [['22222222-2222-4222-8222-000000000299', d, 20.5, 5, 'silver', 't-none']] }, day); await g.page.waitForTimeout(21500);
    ok('a change arrives and moves to first', await n("board(dayKey)[0].t===20.5&&board(dayKey).length===300&&lbDocs.get(board(dayKey)[0].id).name==='P299'")); ok('second look only asked for changes', await g.page.evaluate(() => !!__calls.filter(c => c[0] === 'get_board')[1][1].p_since)); ok('no page errors', !g.errors.length, g.errors[0] || ''); await g.close() })(),
  (async () => { const g = await page(true); ok('without the new function the old one works', await g.t("lbState==='live'&&board(dayKey).length===9")); ok('no page errors (old)', !g.errors.length, g.errors[0] || ''); await g.close() })()]);
  await b.close(); srv.close(); console.log(bad ? bad + ' problem(s)' : 'board all good'); process.exit(bad ? 1 : 0) }
