// Creates a Stripe Checkout page for a coin pack. The price and coin amount are set here on the
// server, never by the browser. Needs secrets: STRIPE_SECRET_KEY and SITE_URL.
// Dec 21 economy update: the price list lives in the database (coin_packs, read through pack_price()), so the
// $0.99 pack can become $1.99 for 200 coins and a first pack can show its bonus. Game pages that still show the old
// prices (they don't send v: 2), or a database without the update, get exactly the old prices below.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const LEGACY: Record<string, { coins: number; cents: number }> = {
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

  let pack = "", v = 0;
  try { const b = await req.json(); pack = String(b.pack ?? ""); v = Number(b.v) || 0; } catch { /* empty body */ }

  // the price this player's game showed: the database price list for the new shop (v: 2), the old list otherwise
  let p: { coins: number; cents: number } | null = null, bonus = 0;
  if (v === 2) {
    const { data, error } = await sb.rpc("pack_price", { p_pack: pack });
    if (!error && data && Number(data.cents) >= 50 && Number(data.coins) > 0) {
      p = { coins: Number(data.coins), cents: Number(data.cents) };
      bonus = Math.max(0, Number(data.bonus) || 0);
    } else if (error && error.code !== "PGRST202") {
      return json({ error: "Checkout is unavailable right now." }, 502);
    } else if (!error && !data) {
      return json({ error: "Unknown coin pack" }, 400);
    }
  }
  if (!p) p = LEGACY[pack] ?? null;   // an old game page, or the economy SQL isn't run yet (PGRST202: no such function)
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
  // the bonus is added when the coins are paid out (grant_coins), once per player and per card; say so honestly here
  if (bonus > 0) {
    body.set("line_items[0][price_data][product_data][description]",
      `First pack bonus: +${bonus} coins (${p.coins + bonus} in total). Your first coin pack only: one per player and per card.`);
    body.set("metadata[bonus]", String(bonus));
  }
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("STRIPE_SECRET_KEY")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const s = await r.json();
  if (!r.ok) return json({ error: s?.error?.message ?? "Checkout is unavailable right now." }, 502);
  return json({ url: s.url });
});
