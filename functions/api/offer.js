// Cloudflare Pages Function: receives the offer request form, creates an offer number
// and emails the request to the owner. The owner's own software sends the offer to the customer.
//
//   OFFER_SECRET          secret  long random text used to sign offer numbers; never change it while offers are open
//   TURNSTILE_SECRET_KEY  secret  optional; when set, the form's human check is verified
//   (TURNSTILE_SITE_KEY   text    is read by build.py to show the check on the form)

import { json, clean, oneLine, validEmail, sendMail } from "../../lib/mail.js";
import { PRODUCTS, createOffer, normEmail } from "../../lib/offer.js";

async function isHuman(env, token, ip) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip || undefined }),
  });
  return r.ok && (await r.json()).success === true;
}

export async function onRequestPost({ request, env }) {
  let d;
  try { d = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (d.website) return json({ ok: true }); // hidden field: only bots fill it in

  const email = normEmail(oneLine(d.email, 100));
  const required = ["first_name", "last_name", "company", "street", "postal_code", "city", "country"];
  if (!validEmail(email) || !PRODUCTS[d.product] || required.some((k) => !clean(d[k], 200))) return json({ error: "missing" }, 422);
  if (!(await isHuman(env, d["cf-turnstile-response"], request.headers.get("cf-connecting-ip")))) return json({ error: "human" }, 422);
  if (!env.OFFER_SECRET) return json({ error: "not_configured" }, 503);

  const lang = ["en", "fr", "nl"].includes(d.lang) ? d.lang : "en";
  const offer = await createOffer(env.OFFER_SECRET, d.product, email);
  const origin = new URL(request.url).origin;
  // One "Field: value" per line, so the email can be read by software.
  const text = [
    `Offer number: ${offer.id}`,
    `Valid until: ${offer.expires}`,
    `Order link: ${origin}/${lang}/order/?offer=${offer.id}`,
    `Product: ${offer.product}`,
    `Price: ${offer.price.toFixed(2)} EUR incl. VAT`,
    `First name: ${oneLine(d.first_name, 60)}`,
    `Last name: ${oneLine(d.last_name, 60)}`,
    `Email: ${email}`,
    `Company: ${oneLine(d.company, 120)}`,
    `VAT number: ${oneLine(d.vat, 30) || "-"}`,
    `Street: ${oneLine(d.street, 120)}`,
    `Postal code: ${oneLine(d.postal_code, 15)}`,
    `City: ${oneLine(d.city, 60)}`,
    `Country: ${oneLine(d.country, 50)}`,
    `Language: ${lang}`,
  ].join("\n");
  try {
    await sendMail(env, { replyTo: email, subject: `[Offer request] ${offer.id}`, text });
    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ error: "send_failed" }, 502);
  }
}
