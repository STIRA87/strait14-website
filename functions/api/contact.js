// Cloudflare Pages Function: receives the contact form and emails it over SMTP.
//
// Settings live in Cloudflare, never in this repository:
// dashboard > Workers & Pages > your project > Settings > Variables and Secrets.
//
//   SMTP_HOST        text    e.g. email-smtp.eu-west-1.amazonaws.com
//   SMTP_PORT        text    587 (with starttls) or 465 (with tls)
//   SMTP_ENCRYPTION  text    starttls | tls
//   SMTP_USER        secret  SMTP user name
//   SMTP_PASS        secret  SMTP password
//   CONTACT_FROM     text    optional, sender address, defaults to stijn@strait14.com
//   CONTACT_TO       text    optional, destination address, defaults to info@strait14.com
//
// .dev.vars.example lists the same names for local testing.

import { json, clean, oneLine, validEmail, sendMail } from "../../lib/mail.js";

export async function onRequestPost({ request, env }) {
  let d;
  try { d = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (d.website) return json({ ok: true }); // hidden field: only bots fill it in

  const email = oneLine(d.email, 200);
  if (!validEmail(email)) return json({ error: "email" }, 422);

  const topic = oneLine(d.topic, 150), message = clean(d.message, 5000);
  if (!topic || !message) return json({ error: "missing" }, 422);
  const subject = `Contact: ${topic}`;
  const lines = [`From: ${oneLine(d.name, 100)} <${email}>`, "", message];
  lines.push("", `Site language: ${oneLine(d.lang, 5)}`);

  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) return json({ error: "not_configured" }, 503);
  try {
    await sendMail(env, { replyTo: email, subject, text: lines.join("\n") });
    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ error: "send_failed" }, 502);
  }
}
