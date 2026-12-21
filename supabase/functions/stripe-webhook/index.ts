// Stripe calls this after a payment. It checks Stripe's signature, then adds the coins once
// (a repeated event for the same checkout never pays twice). Needs secret: STRIPE_WEBHOOK_SECRET.
// Deploy with JWT verification OFF: Stripe can't send a Supabase login, the signature check protects it.
// Dec 21 economy update: a player's first coin pack gets a bonus (grant_coins2 in the database decides). So the same
// card or email can't collect it again on a second account, the payout sends hashed keys for the card and email.
// Nothing readable is stored: only SHA-256 hashes. Uses STRIPE_SECRET_KEY (already set for checkout) to read the card's
// fingerprint; if that read fails the coins are still paid, just without the card key.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const enc = new TextEncoder();
async function verify(raw: string, header: string, secret: string) {
  const parts = header.split(",");
  const t = parts.find((p) => p.startsWith("t="))?.slice(2);
  const sigs = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${raw}`)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.includes(hex);
}
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// "e:<hash of the email>" and "c:<hash of the card fingerprint>", whichever Stripe has
async function payerKeys(s: any): Promise<string[]> {
  const keys: string[] = [];
  const email = String(s.customer_details?.email ?? s.customer_email ?? "").trim().toLowerCase();
  if (email) keys.push("e:" + await sha("email:" + email));
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id;
  const sk = Deno.env.get("STRIPE_SECRET_KEY");
  if (pi && sk) {
    try {
      const r = await fetch(`https://api.stripe.com/v1/payment_intents/${encodeURIComponent(pi)}?expand[]=payment_method`, {
        headers: { Authorization: `Bearer ${sk}` }, signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const fp = (await r.json())?.payment_method?.card?.fingerprint;
        if (typeof fp === "string" && fp) keys.push("c:" + await sha("card:" + fp));
      }
    } catch { /* no card key this time; the coins are still paid */ }
  }
  return keys;
}

Deno.serve(async (req) => {
  const raw = await req.text();
  const ok = await verify(raw, req.headers.get("stripe-signature") ?? "", Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "");
  if (!ok) return new Response("bad signature", { status: 400 });

  const ev = JSON.parse(raw);
  if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") {
    const s = ev.data.object;
    if (s.payment_status === "paid" && s.metadata?.user_id && s.metadata?.pack) {
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const args = { p_user: s.metadata.user_id, p_pack: s.metadata.pack, p_session: s.id, p_amount: s.amount_total };
      let { error } = await admin.rpc("grant_coins2", { ...args, p_keys: await payerKeys(s) });
      // the database doesn't have the Dec 21 update yet: pay out the old way
      if (error && error.code === "PGRST202") ({ error } = await admin.rpc("grant_coins", args));
      if (error) return new Response("grant failed: " + error.message, { status: 500 });
    } else if (s.payment_status === "paid" && s.payment_link && !s.metadata?.pack && s.amount_total > 0) {
      // a tip through the "Support the game" Payment Link; client_reference_id is the player's id (the game adds it to the link)
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { error } = await admin.rpc("record_tip", { p_session: s.id, p_user: s.client_reference_id ?? "", p_amount: s.amount_total, p_currency: s.currency ?? "usd" });
      if (error) return new Response("tip failed: " + error.message, { status: 500 });
    }
  }
  return new Response("ok");
});
