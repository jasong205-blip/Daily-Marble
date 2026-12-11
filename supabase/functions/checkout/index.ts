// Creates a Stripe Checkout page for a coin pack. The price and coin amount are set here on the
// server, never by the browser. Needs secrets: STRIPE_SECRET_KEY and SITE_URL.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const PACKS: Record<string, { coins: number; cents: number }> = {
  "pack-1": { coins: 100, cents: 99 },
  "pack-2": { coins: 550, cents: 499 },
  "pack-3": { coins: 1200, cents: 999 },
  "pack-4": { coins: 2600, cents: 1999 },
};
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json({ error: "Please reload the game and try again." }, 401);

  let pack = "";
  try { pack = (await req.json()).pack; } catch { /* empty body */ }
  const p = PACKS[pack];
  if (!p) return json({ error: "Unknown coin pack" }, 400);

  const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
  const body = new URLSearchParams({
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(p.cents),
    "line_items[0][price_data][product_data][name]": `${p.coins} Daily Marble coins`,
    success_url: `${site}/?paid=1`,
    cancel_url: `${site}/`,
    client_reference_id: user.id,
    "metadata[user_id]": user.id,
    "metadata[pack]": pack,
  });
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("STRIPE_SECRET_KEY")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const s = await r.json();
  if (!r.ok) return json({ error: s?.error?.message ?? "Checkout is unavailable right now." }, 502);
  return json({ url: s.url });
});
