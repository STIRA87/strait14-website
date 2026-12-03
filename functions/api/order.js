// Cloudflare Pages Function: receives the order form (offer number, email, maintenance choice,
// two acceptances), checks the offer number and starts the Mollie payment.
//
//   OFFER_SECRET      secret  the same secret that signed the offer numbers
//   MOLLIE_LIVE_KEY   secret  live API key (real payments)
//   MOLLIE_TEST_KEY   secret  test API key (simulated payments)
//   MOLLIE_TEST_CODE  text    a word of your choice; the order page opened with ?test=<word> uses the test key,
//                             and ?test=<word>-live makes a real payment of EUR 1.00 with the live key

import { json, sendMail } from "../../lib/mail.js";
import { MAINTENANCE, verifyOffer, normEmail, orderLines } from "../../lib/offer.js";

const LOCALES = { en: "en_GB", fr: "fr_BE", nl: "nl_BE" };

export async function onRequestPost(context) {
  const { request, env } = context;
  let d;
  try { d = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (d.website) return json({ ok: true }); // hidden field: only bots fill it in

  const maintenance = Object.hasOwn(MAINTENANCE, d.maintenance) ? d.maintenance : null;
  if (!maintenance || d.accept !== "yes" || d.accept_offer !== "yes") return json({ error: "missing" }, 422);
  if (!env.OFFER_SECRET) return json({ error: "not_configured" }, 503);

  const email = normEmail(d.email);
  const offer = await verifyOffer(env.OFFER_SECRET, d.offer, email);
  if (!offer.ok) return json({ error: offer.error }, 422);

  const testing = Boolean(env.MOLLIE_TEST_KEY && env.MOLLIE_TEST_CODE && d.test === env.MOLLIE_TEST_CODE);
  // Live check: a real payment through the live key, but for EUR 1.00 instead of the real total.
  const liveTest = Boolean(env.MOLLIE_LIVE_KEY && env.MOLLIE_TEST_CODE && d.test === env.MOLLIE_TEST_CODE + "-live");
  const key = testing ? env.MOLLIE_TEST_KEY : env.MOLLIE_LIVE_KEY;
  if (!key) return json({ error: "not_configured" }, 503);
  const tag = testing ? "[TEST] " : liveTest ? "[LIVE TEST EUR 1] " : "";

  const lang = LOCALES[d.lang] ? d.lang : "en";
  const total = offer.price + MAINTENANCE[maintenance];
  const charged = liveTest ? "1.00" : total.toFixed(2);
  const order = {
    offer: offer.id,
    product: offer.product,
    price: offer.price.toFixed(2),
    maintenance,
    maintenance_amount: MAINTENANCE[maintenance].toFixed(2),
    total: total.toFixed(2),
    email,
    accepted_at: new Date().toISOString(),
    lang,
    ...(liveTest ? { live_test: true } : {}),
  };

  const origin = new URL(request.url).origin;
  const r = await fetch("https://api.mollie.com/v2/payments", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      amount: { currency: "EUR", value: charged },
      description: `STRAIT 14 ${offer.product}${maintenance !== "none" ? " + maintenance" : ""}${liveTest ? " (live test)" : ""} - ${offer.id}`,
      redirectUrl: `${origin}/${lang}/order/thanks/`,
      webhookUrl: `${origin}/api/mollie-webhook`,
      locale: LOCALES[lang],
      metadata: order,
    }),
  });
  if (!r.ok) {
    console.error("Mollie create payment failed", r.status, await r.text());
    return json({ error: "payment_failed" }, 502);
  }
  const payment = await r.json();

  // Tell the owner an order was started, without making the customer wait for it.
  context.waitUntil(sendMail(env, {
    replyTo: email,
    subject: `${tag}[Order started] ${offer.id}`,
    text: [...orderLines(order), `Mollie payment: ${payment.id}`, `Payment status: awaiting payment of ${charged} EUR`].join("\n"),
  }).catch((err) => console.error(err)));

  return json({ ok: true, id: payment.id, checkout: payment._links.checkout.href });
}
