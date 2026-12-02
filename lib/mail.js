// Shared by the Pages Functions in functions/api/: small helpers and the SMTP sender.
// Settings (Cloudflare > project > Settings > Variables and Secrets): see .dev.vars.example.

import { connect } from "cloudflare:sockets";

export const validEmail = (v) => /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(v);
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
export const clean = (v, max) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);
export const oneLine = (v, max) => clean(v, max).replace(/\n/g, " ");

function base64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export async function sendMail(env, { replyTo, subject, text }) {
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
