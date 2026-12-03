// Cloudflare Pages Function: lets the order page show what an offer number covers.
// Needs the number and the email address it was issued for.

import { MAINTENANCE, verifyOffer } from "../../lib/offer.js";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  if (!env.OFFER_SECRET) return json({ ok: false, error: "not_configured" }, 503);
  const offer = await verifyOffer(env.OFFER_SECRET, q.get("offer"), q.get("email"));
  return json(offer.ok ? { ...offer, maintenance: MAINTENANCE } : offer);
}
