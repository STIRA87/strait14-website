// Cloudflare Pages Function: receives the order form.
// With a Mollie key it creates a payment and returns the checkout address;
// without one it emails the order as a request, as before.
//
//   MOLLIE_LIVE_KEY   secret  live API key (real payments)
//   MOLLIE_TEST_KEY   secret  test API key (simulated payments)
//   MOLLIE_TEST_CODE  text    a word of your choice; the order page opened with ?test=<word> uses the test key,
//                             and ?test=<word>-live makes a real payment of EUR 1.00 with the live key

import { json, clean, oneLine, validEmail, sendMail } from "../../lib/mail.js";

// Amounts charged, VAT included. Keep in step with the prices shown on the site (content/text.json).
const PRODUCTS = {
  isaac: { name: "Isaac", price: "5250.00" },
  marie: { name: "Marie", price: "8500.00" },
};
const LOCALES = { en: "en_GB", fr: "fr_BE", nl: "nl_BE" };

export async function onRequestPost(context) {
  const { request, env } = context;
  let d;
  try { d = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (d.website) return json({ ok: true }); // hidden field: only bots fill it in

  const email = oneLine(d.email, 100);
  const product = PRODUCTS[d.product];
  const required = ["first_name", "last_name", "company", "street", "postal_code", "city", "country"];
  if (!validEmail(email) || !product || required.some((k) => !clean(d[k], 200)) || d.accept !== "yes") {
    return json({ error: "missing" }, 422);
  }

  const lang = LOCALES[d.lang] ? d.lang : "en";
  const ref = "S14-" + Date.now().toString(36).toUpperCase();
  const order = {
    ref,
    product: product.name,
    name: `${oneLine(d.first_name, 40)} ${oneLine(d.last_name, 40)}`,
    email,
    company: oneLine(d.company, 100),
    vat: oneLine(d.vat, 20) || "-",
    address: `${oneLine(d.street, 100)}, ${oneLine(d.postal_code, 12)} ${oneLine(d.city, 50)}, ${oneLine(d.country, 40)}`,
  };
  const lines = [
    `Reference: ${ref}`,
    `Product: ${product.name} (EUR ${product.price} incl. VAT)`,
    `Name: ${order.name}`,
    `Email: ${email}`,
    `Company: ${order.company}`,
    `VAT number: ${order.vat}`,
    `Address: ${order.address}`,
    "Terms accepted: yes",
    `Site language: ${lang}`,
  ];

  const testing = Boolean(env.MOLLIE_TEST_KEY && env.MOLLIE_TEST_CODE && d.test === env.MOLLIE_TEST_CODE);
  // Live check: a real payment through the live key, but for EUR 1.00 instead of the product price.
  const liveTest = Boolean(env.MOLLIE_LIVE_KEY && env.MOLLIE_TEST_CODE && d.test === env.MOLLIE_TEST_CODE + "-live");
  const key = testing ? env.MOLLIE_TEST_KEY : env.MOLLIE_LIVE_KEY;
  const amount = liveTest ? "1.00" : product.price;
  const tag = testing ? "[TEST] " : liveTest ? "[LIVE TEST EUR 1] " : "";

  if (!key) { // online payment not switched on: send the order as a request
    try {
      await sendMail(env, { replyTo: email, subject: `Order request: ${product.name} - ${order.company} (${ref})`, text: lines.join("\n") });
      return json({ ok: true });
    } catch (err) {
      console.error(err);
      return json({ error: "send_failed" }, 502);
    }
  }

  const origin = new URL(request.url).origin;
  const r = await fetch("https://api.mollie.com/v2/payments", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      amount: { currency: "EUR", value: amount },
      description: `STRAIT 14 ${product.name}${liveTest ? " (live test)" : ""} - ${ref}`,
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
    subject: `${tag}Order started: ${product.name} - ${order.company} (${ref})`,
    text: [...lines, "", `Payment: ${payment.id}, awaiting payment of EUR ${amount}`].join("\n"),
  }).catch((err) => console.error(err)));

  return json({ ok: true, id: payment.id, checkout: payment._links.checkout.href });
}
