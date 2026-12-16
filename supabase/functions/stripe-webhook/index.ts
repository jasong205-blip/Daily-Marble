// Stripe calls this after a payment. It checks Stripe's signature, then adds the coins once
// (a repeated event for the same checkout never pays twice). Needs secret: STRIPE_WEBHOOK_SECRET.
// Deploy with JWT verification OFF: Stripe can't send a Supabase login, the signature check protects it.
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

Deno.serve(async (req) => {
  const raw = await req.text();
  const ok = await verify(raw, req.headers.get("stripe-signature") ?? "", Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "");
  if (!ok) return new Response("bad signature", { status: 400 });

  const ev = JSON.parse(raw);
  if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") {
    const s = ev.data.object;
    if (s.payment_status === "paid" && s.metadata?.user_id && s.metadata?.pack) {
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { error } = await admin.rpc("grant_coins", { p_user: s.metadata.user_id, p_pack: s.metadata.pack, p_session: s.id, p_amount: s.amount_total });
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
