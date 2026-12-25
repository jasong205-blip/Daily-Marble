/* Hands the coming days' tracks (from tools/test/tracks.mjs) to the database. Days that have begun are never changed there.
     node tracks.mjs FILE      send them
     node tracks.mjs           only say how many days are left, and how many times are waiting for the owner; fails under 20 days or with a time waiting, so GitHub writes an email */
import fs from 'fs';
const U = process.env.SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY, file = process.argv[2]; if (!U || !K) { console.log('no database settings'); process.exit(1) }
const call = async (f, a) => { for (let i = 0; ; i++) { try { const r = await fetch(U + '/rest/v1/rpc/' + f, { method: 'POST', headers: { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' }, body: JSON.stringify(a || {}) }); if (r.ok) return r.json(); const e = await r.json().catch(() => ({})); if (e.code === 'PGRST202') return null; throw new Error('HTTP ' + r.status + ' ' + (e.code || '')) } catch (e) { if (i > 2) throw e; await new Promise(s => setTimeout(s, 4000 * (i + 1))) } } };
if (file) { const n = await call('set_tracks', { p: JSON.parse(fs.readFileSync(file, 'utf8')) }); console.log(n === null ? 'the database has no track list yet' : n + ' days sent') }
const left = await call('tracks_ahead'); if (left === null) { console.log('the database has no track list yet'); process.exit(0) }
const held = await call('held_waiting') || 0; console.log(left + ' days of tracks ahead, ' + (held ? 'times are waiting for a look: select * from held_list(current_date - 1, current_date);' : 'nothing waiting'));
process.exit(left < 20 || held && !file ? 1 : 0);
