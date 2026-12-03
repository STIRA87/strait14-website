// Offer numbers that prove themselves, so the website needs no database.
//
// A number looks like S14-I-7VA-PZH-K7Q2-9F3AB2CD and holds:
//   product letter - price in euro - last valid day - random part - signature
// The signature is made with OFFER_SECRET over those parts plus the customer's email address.
// A number that was mistyped, invented, altered, expired, or used with another email address fails the check.

export const PRODUCTS = {
  isaac: { code: "I", name: "Isaac", price: 5250 },
  marie: { code: "M", name: "Marie", price: 8500 },
};
// Added to the first payment, in euro, VAT included, as shown on the Services page.
export const MAINTENANCE = { none: 0, monthly: 80, annual: 800 };
export const VALID_DAYS = 7;

const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // no 0/O, 1/I/L or U, to avoid misreadings
const encode = (n) => { let s = ""; do { s = ALPHABET[n % 30] + s; n = Math.floor(n / 30); } while (n > 0); return s; };
const decode = (s) => { let n = 0; for (const c of s) { const i = ALPHABET.indexOf(c); if (i < 0) return NaN; n = n * 30 + i; } return s ? n : NaN; };
const today = () => Math.floor(Date.now() / 86400000);
const isoDay = (day) => new Date(day * 86400000).toISOString().slice(0, 10);

export const normEmail = (v) => String(v ?? "").trim().toLowerCase();

async function sign(secret, text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return Array.from(sig.slice(0, 8), (b) => ALPHABET[b % 30]).join("");
}

export async function createOffer(secret, productId, email) {
  const p = PRODUCTS[productId];
  const lastDay = today() + VALID_DAYS;
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => ALPHABET[b % 30]).join("");
  const body = `${p.code}-${encode(p.price)}-${encode(lastDay)}-${nonce}`;
  return { id: `S14-${body}-${await sign(secret, `${body}|${normEmail(email)}`)}`, product: p.name, price: p.price, expires: isoDay(lastDay) };
}

export async function verifyOffer(secret, id, email) {
  const parts = String(id ?? "").toUpperCase().replace(/\s+/g, "").split("-");
  if (parts.length !== 6 || parts[0] !== "S14") return { ok: false, error: "offer_invalid" };
  const [, code, price36, day36, nonce, sig] = parts;
  const body = `${code}-${price36}-${day36}-${nonce}`;
  const product = Object.values(PRODUCTS).find((p) => p.code === code);
  const price = decode(price36), lastDay = decode(day36);
  if (!product || !Number.isFinite(price) || !Number.isFinite(lastDay)) return { ok: false, error: "offer_invalid" };
  if ((await sign(secret, `${body}|${normEmail(email)}`)) !== sig) return { ok: false, error: "offer_invalid" };
  if (today() > lastDay) return { ok: false, error: "offer_expired" };
  return { ok: true, id: `S14-${body}-${sig}`, product: product.name, price, expires: isoDay(lastDay) };
}

// One "Field: value" per line, so the email can be read by software. Used by the order emails.
export function orderLines(m) {
  return [
    `Offer number: ${m.offer || "-"}`,
    `Product: ${m.product || "-"}`,
    `Product price: ${m.price || "-"} EUR incl. VAT`,
    `Maintenance: ${m.maintenance || "-"}`,
    `Maintenance amount: ${m.maintenance_amount || "-"} EUR incl. VAT`,
    `Total: ${m.total || "-"} EUR incl. VAT`,
    `Email: ${m.email || "-"}`,
    "Terms accepted: yes",
    "Offer accepted: yes",
    `Accepted at: ${m.accepted_at || "-"}`,
    `Language: ${m.lang || "-"}`,
  ];
}
