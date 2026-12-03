#!/usr/bin/env python3
"""Builds the STRAIT 14 website into dist/ (no dependencies).

  python3 build.py            -> dist/  (the real site, one folder per language)
  python3 build.py --preview  -> also writes preview/index.html (single-file click-through)

Text lives in content/*.json. Each entry in text.json is [English, French, Dutch].
"""
import hashlib
import json
import os
import shutil
import sys
from html import escape as e
from pathlib import Path

ROOT = Path(__file__).parent
DIST = ROOT / "dist"
SITE = "https://strait14.com"
LANGS = ["en", "fr", "nl"]
NAV = ["products", "services", "news", "stories", "order", "contact"]
PAGES = ["", "products", "services", "news", "stories", "contact", "offer", "order", "order/thanks", "terms", "privacy"]
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap">')


def load(name):
    return json.loads((ROOT / "content" / name).read_text("utf-8"))


TEXT, QUOTES, NEWS, STORIES, LEGAL = (load(n + ".json") for n in ("text", "quotes", "news", "stories", "legal"))
# Header logo: static/assets/logo.svg, inlined so it inherits the text colour.
BRAND = (ROOT / "static/assets/logo.svg").read_text("utf-8").strip().replace("<svg ", '<svg class="brand-logo" aria-hidden="true" ', 1)
TOPICS = ["albert", "consulting", "maintenance", "hardware"]
# Public key of the human check on the offer form; set as a variable in Cloudflare. Without it the check is left out.
TURNSTILE_SITE_KEY = os.environ.get("TURNSTILE_SITE_KEY", "")
MONTHS = {
    "en": "January February March April May June July August September October November December".split(),
    "fr": "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(),
    "nl": "januari februari maart april mei juni juli augustus september oktober november december".split(),
}


def month_year(date, lang):
    """'2026-11' -> 'November 2026' in the page language."""
    if not date:
        return ""
    year, month = date.split("-")[:2]
    return f"{MONTHS[lang][int(month) - 1]} {year}"

# id, name, coloured brains, rack units in the drawing, (VRAM GB, RAM GB, SSD TB, HD TB)
PRODUCTS = [
    ("isaac", "Isaac", 3, 2, (24, 32, 1, 4)),
    ("marie", "Marie", 4, 3, (48, 64, 2, 8)),
    ("albert", "Albert", 5, 5, None),
]

SPRITE = """<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="i-brain" viewBox="0 0 24 24"><g fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
<path id="lobe" d="M12 5.2C11.2 3.9 9.6 3.4 8.3 4 7.2 4.5 6.6 5.5 6.6 6.6 5.2 7 4.3 8.3 4.5 9.8 3.4 10.8 3.2 12.6 4.2 13.9 3.9 15.5 4.9 17 6.5 17.4 7 19.1 8.7 20.2 10.4 19.8 11.1 19.6 11.7 19.2 12 18.6M8.2 9.4c1.1.1 1.9.9 2 2M9.8 15.2c-1.2.1-2.2-.6-2.5-1.7"/>
<use href="#lobe" transform="translate(24 0) scale(-1 1)"/><path d="M12 5.2v13.4"/></g></symbol>
<symbol id="i-star" viewBox="0 0 24 24"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"/></symbol>
<symbol id="i-gears" viewBox="0 0 24 24"><g fill="none">
<circle cx="8.5" cy="9" r="4.4" stroke-width="2.4" stroke-dasharray="1.728 1.728"/><circle cx="8.5" cy="9" r="3.2" stroke-width="1.6"/><circle cx="8.5" cy="9" r=".6" stroke-width="1.2"/>
<circle cx="16.6" cy="15.6" r="3.5" stroke-width="2.2" stroke-dasharray="1.833 1.833" stroke-dashoffset=".9"/><circle cx="16.6" cy="15.6" r="2.4" stroke-width="1.6"/><circle cx="16.6" cy="15.6" r=".5" stroke-width="1"/></g></symbol>
<symbol id="i-server" viewBox="0 0 24 24"><g fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
<rect x="3.5" y="4" width="17" height="6.5" rx="1"/><rect x="3.5" y="13.5" width="17" height="6.5" rx="1"/><path d="M7 7.25h.01M7 16.75h.01M11 7.25h6M11 16.75h6"/></g></symbol>
</defs></svg>"""


def translator(lang):
    i = LANGS.index(lang)
    return lambda key: TEXT[key][i]


def icon(name, cls="icon"):
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-{name}"/></svg>'


def brains(n, t):
    icons = "".join(icon("brain", "brain on" if i < n else "brain") for i in range(5))
    return f'<div class="rating" role="img" aria-label="{e(t("rating").format(n=n))}">{icons}</div>'


def server_svg(units):
    uh, gap, w, x0 = 24, 5, 150, 25
    total = units * uh + (units - 1) * gap
    y0 = (170 - total) / 2
    p = []
    for i in range(units):
        y = y0 + i * (uh + gap)
        p.append(f'<rect x="{x0}" y="{y:.1f}" width="{w}" height="{uh}" rx="2"/>')
        vents = "".join(f"M{x0 + 12 + k * 6},{y + 7:.1f}v{uh - 14}" for k in range(6))
        p.append(f'<path class="thin" d="{vents}"/>')
        p.append(f'<rect class="thin" x="{x0 + 58}" y="{y + 7:.1f}" width="48" height="{uh - 14}"/>')
        p.append(f'<circle class="led" cx="{x0 + w - 14}" cy="{y + uh / 2:.1f}" r="2.6"/>')
        p.append(f'<circle class="led off" cx="{x0 + w - 25}" cy="{y + uh / 2:.1f}" r="2.6"/>')
    p.append(f'<path class="thin" d="M8,{y0 + total + 9:.1f}H192"/>')
    return f'<svg class="server" viewBox="0 0 200 180" aria-hidden="true">{"".join(p)}</svg>'


# ---------------------------------------------------------------- logo
# Letters are drawn on a 140-unit-high band with 14-unit strokes.
CALLOUTS = [("s", 50, False), ("t", 190, False), ("r", 330, False), ("t2", 680, True), ("si", 860, True)]
HITS = {"s": (-8, 116), "t": (132, 116), "r": (272, 116), "ai": (428, 176), "t2": (622, 116), "si": (785, 150)}
LETTER = {"s": "S", "t": "T", "r": "R", "ai": "AI", "t2": "T", "si": "14"}


def traces():
    """Circuit traces that leave the logo on both sides and run to the page edge, with a moving pulse on each."""
    out = []
    for side, x0 in ((-1, -80), (1, 1010)):
        for k, (y, dy) in enumerate([(20, -60), (45, -30), (70, 0), (95, 30), (120, 60)]):
            bend = 30 + (2 - abs(k - 2)) * 18
            d = f"M{x0 + side * 900},{y + dy}H{x0 + side * (bend + abs(dy))}L{x0 + side * bend},{y}H{x0}"
            out.append(f'<path d="{d}"/><path class="pulse" pathLength="100" d="{d}" style="animation-duration:{5 + (k * 3 + (side > 0)) % 4}s;animation-delay:-{k * 1.3 + (side > 0) * 2.1:.1f}s"/>'
                       f'<circle cx="{x0}" cy="{y}" r="4"/>')
    # Corner brackets, as in the header logo. A blue segment scans along each one.
    brackets = "".join(f'<g class="{c}"><path d="{d}"/><path class="scan" pathLength="100" d="{d}"/></g>'
                       for c, d in (("tl", "M20,-40H-40V20"), ("br", "M910,180H970V120")))
    return '<g class="traces" aria-hidden="true">' + "".join(out) + f'</g><g class="brackets" aria-hidden="true">{brackets}</g>'


def logo(t):
    hits = "".join(
        f'<g class="hit" data-key="{k}" tabindex="0" role="button" aria-label="{LETTER[k]}: {e(t("c_" + k + "_title"))}">'
        f'<rect x="{x}" y="-8" width="{w}" height="156"/></g>' for k, (x, w) in HITS.items())
    return f"""<svg class="logo" viewBox="-21.5 -90 970 285" role="group" aria-label="STRAIT 14">
<defs><clipPath id="band"><rect x="-22" y="0" width="970" height="140"/></clipPath></defs>
{traces()}
<g class="pins"><path d="M490,0V-34M441,140V172M539,140V158L551,170M582,0V-20L594,-32M582,140V176M589,45H614M466,62H432"/>
<circle cx="490" cy="-38" r="4"/><circle cx="441" cy="176" r="4"/><circle cx="553.5" cy="172.5" r="4"/><circle cx="596.5" cy="-34.5" r="4"/><circle cx="582" cy="180" r="4"/><circle cx="618" cy="45" r="4"/><circle cx="428" cy="62" r="4"/></g>
<g class="glyphs" clip-path="url(#band)">
<path data-key="s" d="M100,7H7V70H93V133H0"/>
<path data-key="t" d="M140,7H240M190,7V140"/>
<path data-key="r" d="M287,140V7H373V70H287M325,70L375,150"/>
<path class="ai" data-key="ai" d="M437,150L490,6L543,150M457,95H582M582,0V140"/>
<path data-key="t2" d="M630,7H730M680,7V140"/>
</g>
<g class="tile" data-key="si"><rect x="793" y="3" width="134" height="134"/>
<path d="M822,62L838,46V114M886,114V46L852,94H900"/>
<text x="804" y="27">Si</text><text x="916" y="128" text-anchor="end">28.085</text></g>
{hits}</svg>"""


# ---------------------------------------------------------------- pages
def home(lang, t):
    outs = []
    for k, x, right in CALLOUTS:
        pos = f"--x:{(x + 21.5) / 970 * 100:.3f}%"
        src = f'<cite>{e(t("c_t2_source"))}</cite>' if k == "t2" else ""
        outs.append(f'<div class="callout{" from-right" if right else ""}" data-key="{k}" style="{pos}">'
                    f'<h2>{e(t("c_" + k + "_title"))}</h2><p>{e(t("c_" + k + "_text"))}</p>{src}</div>')
    return f"""<section class="hero" data-hero>
<div class="callouts"><p class="hint">{e(t("hint"))}</p>{"".join(outs)}</div>
{logo(t)}
<div class="subs"><div class="sub" data-key="ai" style="--x:{(510 + 21.5) / 970 * 100:.3f}%"><p>{e(t("c_ai_title"))}</p></div></div>
</section>"""


def products(lang, t):
    cards = []
    for pid, name, n, units, specs in PRODUCTS:
        if specs:
            gb, tb = t("unit_gb"), t("unit_tb")
            rows = [("VRAM", f"{specs[0]} {gb}"), ("RAM", f"{specs[1]} {gb}"), ("SSD", f"{specs[2]} {tb}"), ("HD", f"{specs[3]} {tb}")]
            spec = '<dl class="specs">' + "".join(f"<div><dt>{a}</dt><dd>{e(b)}</dd></div>" for a, b in rows) + "</dl>"
            price = f'<p class="price">{e(t("price_" + pid))}</p>'
            cta = f'<a class="btn" href="/{lang}/offer/?product={pid}">{e(t("request_offer"))}</a>'
        else:
            spec = f'<p class="specs-note">{e(t("p_albert_hw"))}</p>'
            price = ""
            cta = f'<a class="btn ghost" href="/{lang}/contact/?topic=albert">{e(t("contact_pricing"))}</a>'
        cards.append(f"""<article class="card"><h2>{name}</h2>{brains(n, t)}{server_svg(units)}
<p class="team">{e(t("p_" + pid + "_team"))}</p>{spec}{price}{cta}</article>""")
    return f'<header class="page-head center"><h1>{e(t("nav_products"))}</h1><p>{e(t("products_lead"))}</p></header><section class="cards">{"".join(cards)}</section>'


def services(lang, t):
    c = f"/{lang}/contact/"
    items = [
        ("brain", "s_consulting", "s_consulting_text", "", "s_consulting_cta", "consulting"),
        ("gears", "s_maint", "s_maint_text", "s_maint_price", "contact_us", "maintenance"),
        ("server", "s_hw", "s_hw_text", "", "contact_us", "hardware"),
    ]
    cards = "".join(
        f'<article class="card">{icon(ic, "icon big")}<h2>{e(t(name))}</h2><p class="desc">{e(t(text))}</p>'
        + (f'<p class="price">{e(t(price))}</p>' if price else "")
        + f'<a class="btn ghost" href="{c}?topic={topic}">{e(t(cta))}</a></article>'
        for ic, name, text, price, cta, topic in items)
    return f'<header class="page-head center"><h1>{e(t("nav_services"))}</h1><p>{e(t("services_lead"))}</p></header><section class="cards">{cards}</section>'


def news(lang, t):
    items = "".join(
        f'<article class="news-item"><p class="meta">{e(n["source"])}{" · " + e(month_year(n["date"], lang)) if n["date"] else ""}</p>'
        f'<h2><a href="{e(n["url"])}" target="_blank" rel="noopener">{e(n["title"])}</a></h2>'
        f'<p>{e(n["excerpt"][lang])}</p></article>' for n in NEWS)
    return f'<header class="page-head"><h1>{e(t("nav_news"))}</h1><p>{e(t("news_lead"))}</p></header><section class="news">{items}</section>'


def stories(lang, t):
    slides = []
    for i, s in enumerate(STORIES):
        q = s["quote"][lang] if isinstance(s["quote"], dict) else s["quote"]
        tag = f'<span class="tag">{e(t("sample"))}</span>' if s.get("sample") else ""
        slides.append(f'<figure class="slide{" is-current" if i == 0 else ""}">{tag}<blockquote>{e(q)}</blockquote>'
                      f'<figcaption>{e(s["name"])}<span class="stars" role="img" aria-label="{e(t("rating").format(n=s["rating"]))}">'
                      + "".join(icon("star", "star on" if k < s["rating"] else "star") for k in range(5)) + "</span></figcaption></figure>")
    return f"""<header class="page-head center"><h1>{e(t("nav_stories"))}</h1><p>{e(t("stories_lead"))}</p></header>
<section class="slider" data-slider><div class="slides">{"".join(slides)}</div>
<div class="slider-nav"><button type="button" data-prev aria-label="{e(t("prev"))}">←</button><button type="button" data-next aria-label="{e(t("next"))}">→</button></div></section>"""


def field(name, label, kind="text", required=True, value="", auto=""):
    req = " required" if required else ""
    val = f' value="{e(value)}"' if value else ""
    ac = f' autocomplete="{auto}"' if auto else ""
    control = (f'<textarea id="f-{name}" name="{name}" rows="7"{req}></textarea>' if kind == "textarea"
               else f'<input id="f-{name}" name="{name}" type="{kind}"{req}{val}{ac}>')
    return f'<div class="field f-{name}"><label for="f-{name}">{e(label)}</label>{control}</div>'


def form_open(kind, t, ok, endpoint="/api/contact"):
    topics = e(json.dumps({k: t("topic_" + k) for k in TOPICS}, ensure_ascii=False))
    return (f'<form class="form" data-form data-endpoint="{endpoint}" data-topics="{topics}" data-msg-sending="{e(t("m_sending"))}" data-msg-ok="{e(t(ok))}" '
            f'data-msg-error="{e(t("m_error"))}" data-msg-preview="{e(t("m_preview"))}" data-msg-redirect="{e(t("m_redirect"))}" '
            f'data-msg-offer-invalid="{e(t("m_offer_invalid"))}" data-msg-offer-expired="{e(t("m_offer_expired"))}" data-msg-human="{e(t("m_human"))}">'
            f'<input type="hidden" name="kind" value="{kind}">'
            '<div class="hp" aria-hidden="true"><label for="f-website">Website</label><input id="f-website" name="website" tabindex="-1" autocomplete="off"></div>')


def contact(lang, t):
    return f"""<header class="page-head banner"><h1>{e(t("contact_banner"))}</h1></header>
{form_open("contact", t, "m_ok")}<div class="grid2">{field("name", t("f_name"), auto="name")}{field("email", t("f_email"), "email", auto="email")}</div>
{field("topic", t("f_topic"))}{field("message", t("f_message"), "textarea")}
<div class="form-end"><button class="btn" type="submit">{e(t("f_send"))}</button><p class="form-status" role="status"></p></div></form>"""


def offer(lang, t):
    """Offer request form: who the offer is for."""
    opts = "".join(f'<option value="{pid}">{name} · {e(t("price_" + pid))}</option>' for pid, name, *_ in PRODUCTS[:2])
    human = f'<div class="cf-turnstile" data-sitekey="{e(TURNSTILE_SITE_KEY)}" data-language="{lang}"></div>' if TURNSTILE_SITE_KEY else ""
    return f"""<header class="page-head"><h1>{e(t("offer_title"))}</h1><p>{e(t("offer_lead"))}</p></header>
{form_open("offer", t, "m_offer_ok", "/api/offer")}
<div class="field"><label for="f-product">{e(t("f_product"))}</label><select id="f-product" name="product" data-product>{opts}</select></div>
<div class="grid2">{field("first_name", t("f_first"), auto="given-name")}{field("last_name", t("f_last"), auto="family-name")}</div>
{field("email", t("f_email"), "email", auto="email")}
<div class="grid2">{field("company", t("f_company"), auto="organization")}{field("vat", t("f_vat"), required=False)}</div>
{field("street", t("f_street"), auto="street-address")}
<div class="grid3">{field("postal_code", t("f_postal"), auto="postal-code")}{field("city", t("f_city"), auto="address-level2")}{field("country", t("f_country"), value=t("f_country_default"), auto="country-name")}</div>
{human}
<div class="form-end"><button class="btn" type="submit">{e(t("offer_submit"))}</button><p class="form-status" role="status"></p></div></form>"""


def order(lang, t):
    """Order form: offer number, maintenance choice, two acceptances, then payment."""
    choices = "".join(
        f'<label class="check"><input id="f-maint-{k}" name="maintenance" type="radio" value="{k}"{" checked" if k == "none" else ""}> <span>{e(t("maint_" + k))}</span></label>'
        for k in ("none", "monthly", "annual"))
    rows = "".join(f'<div><dt>{e(t(label))}</dt><dd data-sum="{k}"></dd></div>' for k, label in
                   (("product", "f_product"), ("price", "sum_price"), ("valid", "sum_valid"), ("maint", "sum_maint"), ("total", "sum_total")))
    return f"""<header class="page-head"><h1>{e(t("order_title"))}</h1><p>{e(t("order_lead"))}</p></header>
{form_open("order", t, "m_order_ok", "/api/order")}
<div class="grid2">{field("offer", t("f_offer"))}{field("email", t("f_offer_email"), "email", auto="email")}</div>
<fieldset class="choice"><legend>{e(t("f_maint"))}</legend>{choices}<p>{e(t("maint_hint"))}</p></fieldset>
<aside class="note" data-offer-summary hidden><dl class="sum">{rows}</dl></aside>
<label class="check"><input id="f-accept" name="accept" type="checkbox" value="yes" required> <span>{e(t("f_accept"))} <a href="/{lang}/terms/">{e(t("terms"))}</a></span></label>
<label class="check"><input id="f-accept-offer" name="accept_offer" type="checkbox" value="yes" required> <span>{e(t("f_accept_offer"))}</span></label>
<aside class="note"><h2>{e(t("order_pay_title"))}</h2><p>{e(t("order_pay_text"))}</p></aside>
<div class="form-end"><button class="btn" type="submit">{e(t("order_submit"))}</button><p class="form-status" role="status"></p></div></form>"""


def thanks(lang, t):
    msgs = " ".join(f'data-msg-{k}="{e(t("pay_" + k))}"' for k in ("paid", "open", "failed"))
    return f"""<header class="page-head"><h1>{e(t("thanks_title"))}</h1>
<p class="pay-status" data-pay-status {msgs} role="status">{e(t("pay_checking"))}</p></header>
<p><a class="btn ghost" href="/{lang}/order/" data-pay-retry hidden>{e(t("pay_retry"))}</a></p>"""


def legal(key):
    def render(lang, t):
        doc = LEGAL[key][lang]
        secs = "".join(f"<section><h2>{e(h)}</h2>" + "".join(f"<p>{e(p)}</p>" for p in ps) + "</section>" for h, *ps in doc["sections"])
        return f'<header class="page-head"><h1>{e(t(key))}</h1><p>{e(doc["updated"])}</p></header><div class="legal">{secs}</div>'
    return render


RENDER = {"": home, "products": products, "services": services, "news": news, "stories": stories,
          "contact": contact, "offer": offer, "order": order, "order/thanks": thanks, "terms": legal("terms"), "privacy": legal("privacy")}


def page_title(slug, t):
    if slug == "":
        return f'STRAIT 14 · {t("tagline")}'
    key = {"offer": "offer_title", "order": "order_title", "order/thanks": "thanks_title", "terms": "terms", "privacy": "privacy"}.get(slug, "nav_" + slug)
    return f"{t(key)} · STRAIT 14"


def url(lang, slug):
    return f"/{lang}/{slug}/" if slug else f"/{lang}/"


def body(lang, slug):
    t = translator(lang)
    nav = "".join(f'<a href="{url(lang, s)}"{" aria-current=page" if s == slug else ""}>{e(t("nav_" + s))}</a>' for s in NAV)
    langs = "".join(f'<a href="{url(l, slug)}" hreflang="{l}"{" aria-current=true" if l == lang else ""}>{l.upper()}</a>' for l in LANGS)
    q = QUOTES[lang]
    return f"""<header class="site-head"><a class="brand" href="/{lang}/" aria-label="STRAIT 14">{BRAND}</a>
<nav class="nav" aria-label="{e(t("nav_label"))}">{nav}</nav><nav class="langs" aria-label="{e(t("lang_label"))}">{langs}</nav></header>
<div class="ticker" data-ticker data-quotes="{e(json.dumps(q, ensure_ascii=False))}"><span class="ticker-count">01 / {len(q):02d}</span><p class="ticker-text">{e(q[0])}</p></div>
<main class="main page-{slug.replace("/", "-") or "home"}">{RENDER[slug](lang, t)}</main>
<footer class="site-foot"><span>© 2026 STRAIT 14 BV · BE 0656.840.844</span>
<span><a href="/{lang}/terms/">{e(t("terms"))}</a><a href="/{lang}/privacy/">{e(t("privacy"))}</a></span></footer>"""


def full_page(lang, slug):
    t = translator(lang)
    alts = "".join(f'<link rel="alternate" hreflang="{l}" href="{SITE}{url(l, slug)}">' for l in LANGS)
    return f"""<!DOCTYPE html>
<html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(page_title(slug, t))}</title><meta name="description" content="{e(t("meta_desc"))}">
<link rel="canonical" href="{SITE}{url(lang, slug)}">{alts}<link rel="alternate" hreflang="x-default" href="{SITE}{url("en", slug)}">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">{FONTS}<link rel="stylesheet" href="{asset("style.css")}">{TURNSTILE_SCRIPT if slug == "offer" and TURNSTILE_SITE_KEY else ""}
</head><body>{SPRITE}{body(lang, slug)}<script src="{asset("site.js")}" defer></script></body></html>"""


def asset(name):
    """Address of a file in static/assets, with a short fingerprint of its content.
    The address changes whenever the file changes, so browsers never keep using an old copy."""
    digest = hashlib.md5((ROOT / "static/assets" / name).read_bytes()).hexdigest()[:8]
    return f"/assets/{name}?v={digest}"


TURNSTILE_SCRIPT = '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>'

ROOT_INDEX = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>STRAIT 14</title>
<script>var l=(navigator.language||"en").slice(0,2).toLowerCase();location.replace("/"+(l==="fr"||l==="nl"?l:"en")+"/");</script>
<noscript><meta http-equiv="refresh" content="0; url=/en/"></noscript></head>
<body><a href="/en/">English</a> · <a href="/fr/">Français</a> · <a href="/nl/">Nederlands</a></body></html>"""


def build():
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "static", DIST)
    urls = []
    for lang in LANGS:
        for slug in PAGES:
            out = DIST / lang / slug / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(full_page(lang, slug), "utf-8")
            if slug != "order/thanks":
                urls.append(f"<url><loc>{SITE}{url(lang, slug)}</loc></url>")
    (DIST / "index.html").write_text(ROOT_INDEX, "utf-8")
    (DIST / "404.html").write_text(full_page("en", "").replace("<title>", "<title>404 · "), "utf-8")
    (DIST / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(urls) + "</urlset>", "utf-8")
    (DIST / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n", "utf-8")
    print(f"Built {len(LANGS) * len(PAGES)} pages in {DIST}")


def preview():
    """One self-contained HTML file with every page, for review before deployment."""
    css = (ROOT / "static/assets/style.css").read_text("utf-8")
    js = (ROOT / "static/assets/site.js").read_text("utf-8")
    router = (ROOT / "preview.js").read_text("utf-8")
    tpls = "".join(f'<template data-route="{url(l, s)}">{body(l, s)}</template>' for l in LANGS for s in PAGES)
    out = ROOT / "preview" / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>STRAIT 14 website draft</title>{FONTS}<style>{css}</style></head>
<body>{SPRITE}<div id="mount" class="mount"></div>{tpls}<script>{js}</script><script>{router}</script></body></html>""", "utf-8")
    print(f"Wrote {out}")


if __name__ == "__main__":
    build()
    if "--preview" in sys.argv:
        preview()
