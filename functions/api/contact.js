// Cloudflare Pages Function: receives the contact and order forms and emails them over SMTP.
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

import { connect } from "cloudflare:sockets";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const clean = (v, max) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
const oneLine = (v, max) => clean(v, max).replace(/\n/g, " ");

function base64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function sendMail(env, { replyTo, subject, text }) {
  const from = env.CONTACT_FROM || "stijn@strait14.com";
  const to = env.CONTACT_TO || "info@strait14.com";
  const implicitTls = (env.SMTP_ENCRYPTION || "starttls").toLowerCase() === "tls";
  const enc = new TextEncoder(), dec = new TextDecoder();

  let socket = connect(
    { hostname: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587) },
    { secureTransport: implicitTls ? "on" : "starttls" });
  let reader = socket.readable.getReader(), writer = socket.writable.getWriter(), buf = "";

  // Reads one complete SMTP reply (its last line is "NNN text") and checks the code.
  async function reply(expect) {
    for (;;) {
      const lines = buf.split("\r\n");
      const last = lines[lines.length - 2];
      if (buf.endsWith("\r\n") && /^\d{3}( |$)/.test(last)) {
        buf = "";
        if (!last.startsWith(expect)) throw new Error(`SMTP expected ${expect}, got: ${last}`);
        return;
      }
      const { value, done } = await reader.read();
      if (done) throw new Error("SMTP connection closed");
      buf += dec.decode(value, { stream: true });
    }
  }
  const cmd = async (line, expect) => { await writer.write(enc.encode(line + "\r\n")); await reply(expect); };

  try {
    await reply("220");
    await cmd("EHLO strait14.com", "250");
    if (!implicitTls) {
      await cmd("STARTTLS", "220");
      reader.releaseLock();
      writer.releaseLock();
      socket = socket.startTls();
      reader = socket.readable.getReader();
      writer = socket.writable.getWriter();
      await cmd("EHLO strait14.com", "250");
    }
    await cmd("AUTH LOGIN", "334");
    await cmd(base64(env.SMTP_USER), "334");
    await cmd(base64(env.SMTP_PASS), "235");
    await cmd(`MAIL FROM:<${from}>`, "250");
    await cmd(`RCPT TO:<${to}>`, "250");
    await cmd("DATA", "354");
    const message = [
      `From: STRAIT 14 website <${from}>`,
      `To: <${to}>`,
      `Reply-To: <${replyTo}>`,
      `Subject: =?UTF-8?B?${base64(subject)}?=`,
      `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
      `Message-ID: <${crypto.randomUUID()}@strait14.com>`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: base64",
      "",
      base64(text).replace(/.{76}/g, "$&\r\n"),
    ].join("\r\n");
    await cmd(message + "\r\n.", "250");
    await cmd("QUIT", "221").catch(() => {});
  } finally {
    await socket.close().catch(() => {});
  }
}

export async function onRequestPost({ request, env }) {
  let d;
  try { d = await request.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (d.website) return json({ ok: true }); // hidden field: only bots fill it in

  const email = oneLine(d.email, 200);
  if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email)) return json({ error: "email" }, 422);

  let subject, lines;
  if (d.kind === "order") {
    const required = ["product", "first_name", "last_name", "company", "street", "postal_code", "city", "country"];
    if (required.some((k) => !clean(d[k], 200)) || d.accept !== "yes") return json({ error: "missing" }, 422);
    subject = `Order: ${oneLine(d.product, 40)} - ${oneLine(d.company, 100)}`;
    lines = [
      `Product: ${oneLine(d.product, 40)}`,
      `Name: ${oneLine(d.first_name, 100)} ${oneLine(d.last_name, 100)}`,
      `Email: ${email}`,
      `Company: ${oneLine(d.company, 200)}`,
      `VAT number: ${oneLine(d.vat, 40) || "-"}`,
      `Address: ${oneLine(d.street, 200)}, ${oneLine(d.postal_code, 20)} ${oneLine(d.city, 100)}, ${oneLine(d.country, 100)}`,
      "Terms accepted: yes",
    ];
  } else {
    const topic = oneLine(d.topic, 150), message = clean(d.message, 5000);
    if (!topic || !message) return json({ error: "missing" }, 422);
    subject = `Contact: ${topic}`;
    lines = [`From: ${oneLine(d.name, 100)} <${email}>`, "", message];
  }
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
