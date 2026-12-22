/* Photos of the pages outside the game (terms, privacy, refunds, videos, stats) with made-up numbers; fails if a page is wider than the screen.
     node pages.mjs      saves to tools/test/out/pages/ */
import { serve, launch, out } from './lib.mjs';
const D = {}; for (let i = 1; i < 14; i++) D['2026-12-' + String(22 - i).padStart(2, '0')] = Object.fromEntries(Object.entries({ visit: 240, race_start: 180, race_finish: 122, finish_3: 60, finish_10: 21, shop_open: 44, first_finish: 50, src_tiktok: 130, src_youtube: 34, src_direct: 50, quit_mid: 30, pack_click: 4 }).map(([k, n]) => [k, { u: Math.round(n * (1 - i * .04)), t: n * 3 }]));
const base = '/storage/v1/object/public/daily/', srv = await serve({ extra: { [base + 'stats.json']: JSON.stringify({ days: D, players: 1840, made: Date.parse('2026-12-22T14:00:00Z'), returned: {} }) } }), b = await launch(); let bad = 0;
for (const [n, w, h] of [['phone', 390, 844], ['desktop', 1280, 900]]) { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: n === 'phone' ? 1.5 : 1 });
  await c.route('**/*', r => { const u = r.request().url(); if (u.endsWith('/config.js')) return r.fulfill({ contentType: 'text/javascript', body: `window.DM_SUPABASE={url:'${srv.url}'};` }); return u.startsWith(srv.url) ? r.continue() : r.abort() });
  for (const f of ['terms', 'privacy', 'refunds', 'videos', 'stats']) { const p = await c.newPage(); p.on('pageerror', e => { console.log(f, 'ERROR', e.message); bad++ }); await p.goto(srv.url + '/' + f + '.html'); await p.waitForTimeout(600);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) { console.log(f, n, 'is', over, 'px too wide'); bad++ } await p.screenshot({ path: out('pages', `${f}-${n}.jpg`), type: 'jpeg', quality: 88 }); await p.close() } await c.close() }
await b.close(); srv.close(); console.log(bad ? bad + ' problem(s)' : 'all pages fine'); process.exit(bad ? 1 : 0);
