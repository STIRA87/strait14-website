// Cloudflare Pages Function: Mollie calls this address when a payment changes status.
// The call only carries a payment id. The status is always fetched from Mollie with our
// own key, so a forged call cannot fake a payment.

import { sendMail } from "../../lib/mail.js";
import { orderLines } from "../../lib/offer.js";

const FINAL = ["paid", "failed", "canceled", "expired"];

async function fetchPayment(id, key) {
  if (!key) return null;
  const r = await fetch(`https://api.mollie.com/v2/payments/${id}`, { headers: { authorization: `Bearer ${key}` } });
  return r.ok ? r.json() : null;
}

export async function onRequestPost({ request, env }) {
  let id = "";
  try {
    const type = request.headers.get("content-type") || "";
    id = type.includes("json") ? String((await request.json()).id || "") : String((await request.formData()).get("id") || "");
  } catch { /* fall through with an empty id */ }
  if (!/^tr_[A-Za-z0-9]+$/.test(id)) return new Response("ok");

  // A payment id belongs to either live or test mode; try both keys.
  const payment = (await fetchPayment(id, env.MOLLIE_LIVE_KEY)) || (await fetchPayment(id, env.MOLLIE_TEST_KEY));
  if (!payment || !FINAL.includes(payment.status)) return new Response("ok");

  const m = payment.metadata || {};
  const tag = payment.mode === "test" ? "[TEST] " : m.live_test ? "[LIVE TEST EUR 1] " : "";
  const text = [
    `Payment status: ${payment.status}`,
    `Amount paid: ${payment.amount?.value} ${payment.amount?.currency}`,
    `Method: ${payment.method || "-"}`,
    `Mollie payment: ${payment.id} (${payment.mode})`,
    ...orderLines(m),
  ].join("\n");
  try {
    await sendMail(env, {
      replyTo: m.email || env.CONTACT_TO || "info@strait14.com",
      subject: `${tag}[Payment ${payment.status}] ${m.offer || payment.id}`,
      text,
    });
  } catch (err) {
    console.error(err);
    return new Response("mail failed", { status: 500 }); // Mollie will call again later
  }
  return new Response("ok");
}
