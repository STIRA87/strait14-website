// Cloudflare Pages Function for the bare address (strait14.com/): picks a language from the
// visitor's location and redirects to /nl/, /fr/ or /en/. Only "/" is affected, so the language
// links in the header always win once the visitor is on the site.
//
//   Flanders, Netherlands -> nl
//   Wallonia, France      -> fr
//   Brussels              -> the browser's language if it is nl or fr, otherwise en
//   everywhere else       -> en

// Cloudflare reports Belgian locations by region or by province code (ISO 3166-2:BE); both are listed.
const FLANDERS = ["VLG", "VAN", "VBR", "VLI", "VOV", "VWV"];
const WALLONIA = ["WAL", "WBR", "WHT", "WLG", "WLX", "WNA"];

function browserLanguage(request) {
  const first = (request.headers.get("accept-language") || "").slice(0, 2).toLowerCase();
  return first === "nl" || first === "fr" ? first : "en";
}

export function onRequestGet({ request }) {
  const cf = request.cf || {};
  let lang = "en";
  if (cf.country === "NL") lang = "nl";
  else if (cf.country === "FR") lang = "fr";
  else if (cf.country === "BE") {
    if (FLANDERS.includes(cf.regionCode)) lang = "nl";
    else if (WALLONIA.includes(cf.regionCode)) lang = "fr";
    else lang = browserLanguage(request);
  }
  return new Response(null, {
    status: 302,
    headers: { location: new URL(`/${lang}/`, request.url).toString(), "cache-control": "no-store" },
  });
}
