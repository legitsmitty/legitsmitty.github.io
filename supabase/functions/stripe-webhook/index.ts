// Stripe webhook: credits token bundles after Stripe confirms a payment.
// Needs the Edge Function secret STRIPE_WEBHOOK_SECRET (the "whsec_..." signing secret from the Stripe webhook).
// Deployed with JWT verification off: Stripe can't send a Supabase JWT, so the Stripe signature is the check.
import { createClient } from "npm:@supabase/supabase-js@2";

const enc = new TextEncoder();

async function validSignature(payload: string, header: string | null, secret: string): Promise<boolean> {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = parts["t"];
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // 5 minute tolerance
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${payload}`)));
  const hex = Array.from(mac).map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === hex.length && timingSafeEqual(s, hex));
}
function timingSafeEqual(a: string, b: string): boolean {
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!secret) return new Response("webhook secret not set", { status: 500 });
  const body = await req.text();
  if (!(await validSignature(body, req.headers.get("stripe-signature"), secret))) {
    return new Response("bad signature", { status: 400 });
  }
  const event = JSON.parse(body);
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return new Response("ignored", { status: 200 });
  }
  const s = event.data?.object ?? {};
  if (s.payment_status !== "paid" || !s.client_reference_id) return new Response("nothing to credit", { status: 200 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("credit_donation", {
    p_ref: String(s.client_reference_id), p_session: String(s.id), p_cents: Number(s.amount_total) || 0,
  });
  if (error) return new Response("credit failed: " + error.message, { status: 500 }); // Stripe retries
  return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
});
