/* The graphics setting must never change the race. Builds each track the four ways players can get it (computer and phone, High and Low)
   and compares everything that decides a run: road, ground, solid objects, hidden ways, props, boosts, jumps and coins.
     node fair.mjs [days]        default: the next 8 days from the first fair one (Dec 26 2026)        exit 1 if any setting differs */
import { serve, launch, open, days, today, nextDay, HASH } from './lib.mjs';
const FROM = '2026-12-26', first = nextDay(today()) > FROM ? nextDay(today()) : FROM;
const list = days(process.argv[2], Array.from({ length: 8 }, (_, i) => nextDay(first, i))), srv = await serve(), b = await launch(), got = {}; let bad = 0;
const MODES = [['computer High', 'high', false], ['phone High', 'high', true], ['computer Low', 'low', false], ['phone Low', 'low', true]];
/* one page per setting, and every day is built in it with the clock set to that day: much quicker than opening the game again for each */
await Promise.all(MODES.map(async ([name, quality, phone]) => { const g = {}; got[name] = g;
  const o = await open(b, srv.url, { day: list[0], quality, phone, w: phone ? 390 : 640, h: 400, clock: 'stepped', wait: 0 });
  for (const day of list) { await o.page.evaluate(d => { const D = window.__D0 || (window.__D0 = window.Date), t = D.parse(d + 'T17:00:00Z'); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(t) } static now() { return t } } }, day);
    await o.t('dayKey=' + JSON.stringify(day)); g[day] = await o.t(HASH(day)) }
  if (o.errors.length) { console.log(name, 'page error:', o.errors[0]); bad++ } await o.close() }));
for (const day of list) { const base = got['computer High'][day], out = [];
  for (const [name] of MODES.slice(1)) { const d = Object.keys(base).filter(k => got[name][day][k] !== base[k]); if (d.length) out.push(name + ': ' + d.join(', ')) }
  if (out.length) bad++; console.log(day, out.length ? 'DIFFERENT  ' + out.join(' | ') : 'same on every setting (' + base.solids + ' solid things)') }
await b.close(); srv.close(); console.log(bad ? bad + ' problem(s)' : 'all fair'); process.exit(bad ? 1 : 0);
