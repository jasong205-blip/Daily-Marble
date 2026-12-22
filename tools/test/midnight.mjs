/* Leaves the menu open over midnight New York: the new day's track must appear by itself, once, and be playable.
     node midnight.mjs [DAY that ends]      default: today */
import { serve, launch, open, out, today, nextDay } from './lib.mjs';
const day = process.argv[2] || today(), srv = await serve(), b = await launch(), g = await open(b, srv.url, { start: nextDay(day) + 'T04:59:25Z', phone: true, wait: 8000 }), p = g.page; let loads = 1; p.on('load', () => loads++);
const map = () => p.evaluate(() => document.getElementById('cMap').textContent + ' | ' + document.getElementById('cDate').textContent + ' | ' + new Date().toString().slice(4, 24)), a = await map(); console.log('before', a);
await p.waitForTimeout(70000); const c = await map(); console.log('after ', c, '| page loads', loads);
await p.evaluate(() => document.getElementById('bPlay').click()); let st = ''; for (let k = 0; k < 30 && st !== 'run'; k++) { await p.waitForTimeout(2000); st = await g.t('state') } await p.screenshot({ path: out('midnight.jpg'), type: 'jpeg', timeout: 120000 });
const ok = a.split(' | ')[0] !== c.split(' | ')[0] && loads <= 2 && st === 'run' && !g.errors.length; console.log(ok ? 'good: the new track came up by itself and races' : 'PROBLEM: state ' + st + ', loads ' + loads + ', errors ' + g.errors.slice(0, 2)); await b.close(); srv.close(); process.exit(ok ? 0 : 1);
