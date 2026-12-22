/* Makes one private page of the current build with a day picker at the top, so upcoming days can be played before they go live.
   It never talks to the database: times, coins and names stay in that browser.
     node preview.mjs [FIRST DAY] [HOW MANY DAYS] [FILE]      default: tomorrow, 10 days, tools/test/out/preview.html
   Open the file in a browser, or share it privately (a Claude artifact works: it's one file). Don't put it in site/. */
import fs from 'fs'; import path from 'path'; import { SITE, out, today, nextDay } from './lib.mjs';
const first = process.argv[2] || nextDay(today()), n = +(process.argv[3] || 10), file = process.argv[4] || out('preview.html'), D = Array.from({ length: n }, (_, i) => nextDay(first, i));
let s = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'); const once = (a, b) => { if (s.split(a).length !== 2) throw new Error('not found exactly once: ' + a.slice(0, 60)); s = s.replace(a, () => b) };
once('<head>', `<head><script>/* preview only: this page pretends it is the day picked at the top */
(()=>{const D=Date;let off=D.parse("${first}T17:00:00Z")-D.now();window.__setDay=k=>{off=D.parse(k+"T17:00:00Z")-D.now()};window.Date=class extends D{constructor(...a){if(a.length===0)super(D.now()+off);else super(...a)}static now(){return D.now()+off}}})();window.DM_SUPABASE=null;</script>`);
once('<script src="config.js"></script>', ''); once('<title>', '<title>Preview: ');
once('window.claude?.hot?.snapshot?.(()=>', "window.__pickDay=k=>{window.__setDay(k);dayOff=0;loadDay();refreshMenu();show('menu')};window.__inMenu=()=>state==='menu'&&!$('menu').hidden;\nwindow.claude?.hot?.snapshot?.(()=>");
const label = k => new Date(k + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const bar = `<style>#mapbar{position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top,0px) + 58px);z-index:60;display:flex;gap:6px;padding:6px;border-radius:14px;background:rgba(12,18,32,.86);box-shadow:0 6px 20px rgba(0,0,0,.3);overflow-x:auto;width:max-content;max-width:calc(100vw - 16px);margin:auto}#mapbar[hidden]{display:none}#mapbar button{flex:0 0 auto;min-width:62px;min-height:44px;border:0;border-radius:10px;background:rgba(255,255,255,.14);color:#fff;font:800 14px/1.15 Archivo,system-ui,sans-serif;cursor:pointer;padding:4px 10px}#mapbar button[aria-pressed=true]{background:#fff;color:#16213a}</style>
<div id="mapbar" role="group" aria-label="Pick a day to preview">${D.map((k, i) => `<button data-k="${k}" aria-pressed="${!i}">${label(k)}</button>`).join('')}</div>
<script>(()=>{const b=document.getElementById('mapbar');b.addEventListener('click',e=>{const x=e.target.closest('button');if(!x)return;const t=x.textContent;x.textContent='Loading';setTimeout(()=>{try{window.__pickDay(x.dataset.k);b.querySelectorAll('button').forEach(y=>y.setAttribute('aria-pressed',String(y===x)))}catch(err){console.error(err)}x.textContent=t},60)});setInterval(()=>{b.hidden=!(window.__inMenu&&window.__inMenu())},250)})()</script>
`, j = s.lastIndexOf('</body>'); s = s.slice(0, j) + bar + s.slice(j);
fs.writeFileSync(file, s); console.log(file, (s.length / 1e6).toFixed(2) + ' MB,', label(D[0]), 'to', label(D[n - 1]));
