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
| `functions/api/contact.js` | Cloudflare Pages Function that emails the contact and order forms. |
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

## Later

- Card payment: replace the order request with a hosted checkout (for example Stripe Checkout or Mollie), so card details never touch this site.
