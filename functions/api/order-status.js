// Cloudflare Pages Function: lets the order confirmation page ask whether a payment went through.
// Returns only the status word, nothing about the order or the customer.

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function fetchStatus(id, key) {
  if (!key) return null;
  const r = await fetch(`https://api.mollie.com/v2/payments/${id}`, { headers: { authorization: `Bearer ${key}` } });
  return r.ok ? (await r.json()).status : null;
}

export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^tr_[A-Za-z0-9]+$/.test(id)) return json({ status: "unknown" }, 400);
  const status = (await fetchStatus(id, env.MOLLIE_LIVE_KEY)) || (await fetchStatus(id, env.MOLLIE_TEST_KEY));
  return json({ status: status || "unknown" });
}
