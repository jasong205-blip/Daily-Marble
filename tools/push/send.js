/* Morning job: tells everyone who turned on reminders that today's track is live, and saves the
   visitor stats for /stats.html. Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PRIVATE, SITE_URL */
const webpush = require('web-push');
const { createClient } = require('@supabase/supabase-js');
const VAPID_PUBLIC = 'BAzi6eJI0HjuVHhE32Ylw4S7pvWsDvl6PVQvcLAY55r4nUdgyQLohXgVozfB49zJEV-y4oL_P_Qu8umd0FlflHI';
const SITE = (process.env.SITE_URL || 'https://dailymarble.netlify.app').replace(/\/$/, '');
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const nyDay = (o = 0) => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })); d.setDate(d.getDate() + o); return d.toISOString().slice(0, 10) };
const mapNo = k => Math.floor((Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) - Date.UTC(2026, 0, 1)) / 864e5) + 1;

(async () => {
  /* 1. visitor stats for /stats.html (counts only, no names) */
  try { const s = await sb.rpc('get_stats', { p_days: 60 }); if (s.error) throw s.error; delete s.data.bought;
    const up = await sb.storage.from('daily').upload('stats.json', Buffer.from(JSON.stringify(s.data)), { upsert: true, contentType: 'application/json', cacheControl: '60' });
    if (up.error) throw up.error; console.log('stats saved') } catch (e) { console.log('stats failed:', e.message || e) }

  /* 2. reminders */
  /* the signing key lives in a GitHub secret, or else in the database (readable only with the service key) */
  let priv = process.env.VAPID_PRIVATE;
  if (!priv) { const k = await sb.rpc('get_app_secret', { p_key: 'vapid_private' }); priv = k.data || null }
  if (!priv) { console.log('No reminder key yet: reminders are off'); return }
  webpush.setVapidDetails('mailto:jasongentile205@gmail.com', VAPID_PUBLIC, priv);
  const today = nyDay(), yday = nyDay(-1);
  let body = 'A brand new track, the same for everyone. Can you take first?';
  try { const w = await sb.rpc('get_top_ghosts', { p_day: yday, p_limit: 1 }); const top = w.data && w.data[0];
    if (top && top.best_t) body = `Yesterday ${top.name || 'a racer'} won in ${(+top.best_t).toFixed(2)} s. Today's track is new. Can you take first?` } catch (_) {}
  const payload = JSON.stringify({ title: `Daily Marble #${mapNo(today)} is live`, body, url: SITE + '/?utm_source=reminder' });
  const { data: subs, error } = await sb.rpc('get_push_subs'); if (error) throw error;
  let ok = 0, gone = 0, bad = 0;
  for (const s of subs || []) {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600 }); ok++ }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { gone++; await sb.rpc('drop_push_admin', { p_endpoint: s.endpoint }) } else bad++ }
  }
  console.log(`reminders sent ${ok}, expired ${gone}, failed ${bad}`);
})().catch(e => { console.error(e); process.exit(1) });
