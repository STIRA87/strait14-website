# STRAIT 14 website

Static site in English, French and Dutch, built by one Python script with no dependencies and hosted on Cloudflare Pages.

## Layout

| Path | What it is |
| --- | --- |
| `content/text.json` | All interface text. Each entry is `[English, French, Dutch]`. |
| `content/quotes.json` | The ten rotating banner quotes, per language. |
| `content/news.json` | News stories. Add a new one at the top of the list. |
| `content/stories.json` | Customer stories. |
| `content/legal.json` | Terms & Conditions and Privacy Policy, per language. |
| `static/assets/logo.svg` | Header logo. |
| `static/assets/` | Stylesheet, script, favicon. Copied as they are. |
| `functions/api/contact.js` | Cloudflare Pages Function that emails the contact form. |
| `functions/index.js` | Picks a language by visitor location for the bare address. |
| `lib/mail.js` | SMTP sender shared by the functions. |
| `build.py` | Page templates, logo drawing, product data. Writes the site to `dist/`. |
| `preview.js` | Only used for the single-file preview. |

## Build

```
python3 build.py             # writes dist/
python3 build.py --preview   # also writes preview/index.html
python3 -m http.server -d dist 8000
```

## Cloudflare Pages settings

- Build command: `python3 build.py`
- Build output directory: `dist`
- Variables for the forms: `SMTP_HOST`, `SMTP_PORT`, `SMTP_ENCRYPTION` as text; `SMTP_USER`, `SMTP_PASS` as secrets (see `.dev.vars.example`). Real values go in Cloudflare only, never in this repository.

## Before go-live

- [ ] Terms & Conditions and Privacy Policy (`content/legal.json`) reviewed by a legal adviser
- [ ] SMTP variables set in Cloudflare and a test message received from both forms
- [ ] Self-host the IBM Plex fonts instead of loading them from Google Fonts
- [ ] Native-speaker check of the French and Dutch text

## Offers, orders and payment

1. **Offer request** (`/offer/`, `functions/api/offer.js`): the visitor fills in their details. The site creates an offer number and emails `[Offer request] <number>` to the owner, one `Field: value` per line. The owner's software sends the offer to the customer, with the `Order link` from that email.
2. **Order** (`/order/`, `functions/api/order.js`): the customer enters the offer number and the email address the offer was sent to, chooses a maintenance contract (none, monthly +80, annual +800), accepts the terms and the offer, and goes to Mollie's checkout. The owner gets `[Order started] <number>`.
3. **Payment** (`functions/api/mollie-webhook.js`): Mollie reports the result and the owner gets `[Payment paid] <number>` (or `failed`, `canceled`, `expired`) with the same fields plus the amount paid.

- Offer numbers are signed, not stored (`lib/offer.js`): product, price and last valid day are inside the number, valid 7 days, tied to the customer's email address. Product prices, maintenance amounts and validity are set at the top of `lib/offer.js`; displayed prices are in `content/text.json`.
- Variables: `OFFER_SECRET` (secret), `MOLLIE_LIVE_KEY` (secret), `MOLLIE_TEST_KEY` (secret), `MOLLIE_TEST_CODE` (text), `TURNSTILE_SITE_KEY` (text), `TURNSTILE_SECRET_KEY` (secret).
- Test payments on the live site: open the order link with `&test=<MOLLIE_TEST_CODE>` added; `&test=<MOLLIE_TEST_CODE>-live` makes a real payment of 1 euro.
