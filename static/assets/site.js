/* STRAIT 14 site behaviour: quote band, interactive logo, stories slider, forms. */
(function () {
  var timers = [];
  var cleanups = [];
  var S14 = (window.S14 = window.S14 || {});
  var pad = function (n) { return String(n).padStart(2, "0"); };

  // The quote on show depends only on the time since the visit began, so it
  // stays the same when the visitor changes page or language.
  function visitStart() {
    try {
      var v = Number(sessionStorage.getItem("s14t0"));
      if (!v) { v = Date.now(); sessionStorage.setItem("s14t0", String(v)); }
      return v;
    } catch (e) { return S14.t0 || (S14.t0 = Date.now()); }
  }

  function ticker(el) {
    var quotes = JSON.parse(el.dataset.quotes);
    var text = el.querySelector(".ticker-text");
    var count = el.querySelector(".ticker-count");
    var every = 10000, t0 = visitStart();
    function paint() {
      var i = Math.floor((Date.now() - t0) / every) % quotes.length;
      text.textContent = quotes[i];
      count.textContent = pad(i + 1) + " / " + pad(quotes.length);
    }
    function change() {
      text.classList.add("is-out");
      setTimeout(function () { paint(); text.classList.remove("is-out"); }, 600);
    }
    paint();
    timers.push(setTimeout(function () {
      change();
      timers.push(setInterval(change, every));
    }, every - ((Date.now() - t0) % every)));
  }

  // Landing page: walks through the letters by itself. For each one a line runs out from the
  // letter, then the text is typed. Hovering, focusing or tapping a letter jumps to it; the tour
  // waits while the pointer rests on a letter and carries on afterwards.
  function hero(el) {
    var order = ["s", "t", "r", "ai", "t2", "si"];
    var LINE = 480, TITLE = 28, TEXT = 16, HOLD = 3500;      // milliseconds
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var index = -1, timer = null, hovering = false, waiting = false;
    cleanups.push(function () { clearTimeout(timer); });

    // Splits an element into typed text, a caret and the not-yet-typed rest. The rest stays in
    // place (transparent), so the box has its final size from the start and nothing jumps.
    function prepare(node) {
      if (!node.dataset.full) node.dataset.full = node.textContent;
      var typed = document.createElement("span"), caret = document.createElement("span"), rest = document.createElement("span");
      caret.className = "caret";
      rest.className = "rest";
      rest.textContent = node.dataset.full;
      node.replaceChildren(typed, caret, rest);
      return { node: node, full: node.dataset.full, typed: typed, rest: rest };
    }

    function show(key, done) {
      clearTimeout(timer);
      el.querySelectorAll("[data-key]").forEach(function (n) { n.classList.toggle("is-active", n.dataset.key === key); });
      var box = el.querySelector('.callout[data-key="' + key + '"], .sub[data-key="' + key + '"]');
      if (!box) { done(); return; }
      var parts = Array.prototype.map.call(box.querySelectorAll("h2, p, cite"), prepare);
      var part = 0, chars = 0;
      function caretOn(i) { parts.forEach(function (p, n) { p.node.classList.toggle("is-typing", n === i); }); }
      function finish() { timer = setTimeout(done, HOLD); }
      if (reduce) {                                            // no motion: show the text at once
        parts.forEach(function (p) { p.typed.textContent = p.full; p.rest.textContent = ""; });
        finish();
        return;
      }
      function step() {
        var p = parts[part];
        caretOn(part);
        chars += 1;
        p.typed.textContent = p.full.slice(0, chars);
        p.rest.textContent = p.full.slice(chars);
        if (chars < p.full.length) { timer = setTimeout(step, p.node.tagName === "H2" ? TITLE : TEXT); return; }
        part += 1;
        chars = 0;
        if (parts[part]) timer = setTimeout(step, 140);
        else finish();                                         // the caret keeps blinking after the last character
      }
      caretOn(-1);
      timer = setTimeout(step, LINE);
    }

    function next() { index = (index + 1) % order.length; show(order[index], advance); }
    function advance() { if (hovering) waiting = true; else next(); }
    function pick(key) {
      if (order[index] === key) return;                        // already showing: let it finish
      index = order.indexOf(key);
      waiting = false;
      show(key, advance);
    }

    el.querySelectorAll(".hit").forEach(function (hit) {
      var key = hit.dataset.key;
      hit.addEventListener("pointerenter", function (ev) { if (ev.pointerType === "mouse") { hovering = true; el.classList.add("has-active"); pick(key); } });
      hit.addEventListener("pointerleave", function (ev) {
        if (ev.pointerType !== "mouse") return;
        hovering = false;
        el.classList.remove("has-active");            // the brackets close in only while a letter is hovered
        if (waiting) { waiting = false; timer = setTimeout(next, 1200); }
      });
      hit.addEventListener("focus", function () { pick(key); });
      hit.addEventListener("click", function () { pick(key); });
    });
    next();
  }

  function slider(el) {
    var slides = Array.prototype.slice.call(el.querySelectorAll(".slide"));
    if (slides.length < 2) { el.querySelector(".slider-nav").hidden = true; return; }
    var i = 0, paused = false;
    function go(to) {
      var from = slides[i], next = slides[(to + slides.length) % slides.length];
      if (from === next) return;
      from.classList.remove("is-current");
      from.classList.add("is-leaving");
      next.classList.add("is-current");
      i = slides.indexOf(next);
      setTimeout(function () {           // park the old slide back on the right, without animating
        from.style.transition = "none";
        from.classList.remove("is-leaving");
        void from.offsetWidth;
        from.style.transition = "";
      }, 750);
    }
    el.querySelector("[data-next]").addEventListener("click", function () { go(i + 1); });
    el.querySelector("[data-prev]").addEventListener("click", function () { go(i - 1); });
    ["mouseenter", "focusin"].forEach(function (e) { el.addEventListener(e, function () { paused = true; }); });
    ["mouseleave", "focusout"].forEach(function (e) { el.addEventListener(e, function () { paused = false; }); });
    timers.push(setInterval(function () { if (!paused) go(i + 1); }, 6000));
  }

  // Order page: fills in the offer number from the link and shows what the offer covers.
  function offerSummary(el, status) {
    var box = el.querySelector("[data-offer-summary]");
    if (!box) return;
    var offer = el.querySelector("#f-offer"), email = el.querySelector("#f-email"), info = null;
    var lang = document.documentElement.lang || "en";
    var linked = new URLSearchParams(S14.search != null ? S14.search : location.search).get("offer");
    if (linked) offer.value = linked;
    function money(n) {
      try { return new Intl.NumberFormat(lang, { style: "currency", currency: "EUR" }).format(n); } catch (e) { return "€" + n; }
    }
    function day(iso) {
      try { return new Date(iso + "T00:00:00Z").toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); } catch (e) { return iso; }
    }
    function set(key, value) { box.querySelector('[data-sum="' + key + '"]').textContent = value; }
    function paint() {
      box.hidden = !info;
      if (!info) return;
      var choice = el.querySelector('input[name="maintenance"]:checked');
      var extra = info.maintenance[choice ? choice.value : "none"] || 0;
      set("product", info.product);
      set("price", money(info.price));
      set("valid", day(info.expires));
      set("maint", money(extra));
      set("total", money(info.price + extra));
    }
    function load() {
      if (window.S14_PREVIEW || !offer.value.trim() || !email.value.trim() || !email.validity.valid) { info = null; paint(); return; }
      fetch("/api/offer-check?offer=" + encodeURIComponent(offer.value.trim()) + "&email=" + encodeURIComponent(email.value.trim()))
        .then(function (r) { return r.json(); })
        .then(function (res) {
          info = res.ok ? res : null;
          status.textContent = res.ok ? "" : (res.error === "offer_expired" ? el.dataset.msgOfferExpired : res.error === "offer_invalid" ? el.dataset.msgOfferInvalid : "");
          paint();
        })
        .catch(function () {});
    }
    offer.addEventListener("change", load);
    email.addEventListener("change", load);
    el.querySelectorAll('input[name="maintenance"]').forEach(function (r) { r.addEventListener("change", paint); });
    load();
  }

  function form(el) {
    var status = el.querySelector(".form-status");
    var button = el.querySelector("button[type=submit]");
    var product = el.querySelector("[data-product]");
    if (product) {
      var wanted = new URLSearchParams(S14.search != null ? S14.search : location.search).get("product");
      if (wanted && product.querySelector('option[value="' + wanted + '"]')) product.value = wanted;
    }
    offerSummary(el, status);
    var topic = el.querySelector("#f-topic");
    if (topic) {
      var key = new URLSearchParams(S14.search != null ? S14.search : location.search).get("topic");
      var topics = JSON.parse(el.dataset.topics || "{}");
      if (key && topics[key]) topic.value = topics[key];
    }
    el.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (window.S14_PREVIEW) { status.textContent = el.dataset.msgPreview; return; }
      var data = Object.fromEntries(new FormData(el));
      data.lang = document.documentElement.lang;
      status.textContent = el.dataset.msgSending;
      button.disabled = true;
      var test = new URLSearchParams(location.search).get("test");
      if (test) data.test = test;
      fetch(el.dataset.endpoint || "/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (res) {
            if (!r.ok) { var err = new Error(res.error || r.status); err.code = res.error; throw err; }
            return res;
          });
        })
        .then(function (res) {
          if (res.checkout) {               // online payment: remember the payment and go to the checkout page
            try { sessionStorage.setItem("s14pay", res.id); } catch (e) {}
            status.textContent = el.dataset.msgRedirect;
            location.href = res.checkout;
            return;
          }
          el.reset();
          status.textContent = el.dataset.msgOk;
        })
        .catch(function (err) {      // a specific message where the form has one (e.g. data-msg-offer-expired), else the general one
          var key = err && err.code ? "msg" + String(err.code).replace(/(^|_)([a-z])/g, function (m, a, b) { return b.toUpperCase(); }) : "";
          status.textContent = (key && el.dataset[key]) || el.dataset.msgError;
          try { if (window.turnstile) window.turnstile.reset(); } catch (e) {}
        })
        .then(function () { button.disabled = false; });
    });
  }

  // Order confirmation page: asks our server for the status of the payment just made.
  function payStatus(el) {
    var id = null, tries = 0;
    try { id = sessionStorage.getItem("s14pay"); } catch (e) {}
    var retry = el.closest("main").querySelector("[data-pay-retry]");
    function show(kind) {
      el.textContent = el.dataset["msg" + kind];
      if (retry) retry.hidden = kind !== "Failed";
    }
    if (window.S14_PREVIEW || !id) { show("Open"); return; }
    (function check() {
      fetch("/api/order-status?id=" + encodeURIComponent(id))
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res.status === "paid") show("Paid");
          else if (["failed", "canceled", "expired"].indexOf(res.status) >= 0) show("Failed");
          else if (++tries < 6) timers.push(setTimeout(check, 2500));
          else show("Open");
        })
        .catch(function () { show("Open"); });
    })();
  }

  S14.init = function (root) {
    timers.forEach(clearInterval);
    timers = [];
    cleanups.forEach(function (fn) { fn(); });
    cleanups = [];
    root.querySelectorAll("[data-ticker]").forEach(ticker);
    root.querySelectorAll("[data-hero]").forEach(hero);
    root.querySelectorAll("[data-slider]").forEach(slider);
    root.querySelectorAll("[data-form]").forEach(form);
    root.querySelectorAll("[data-pay-status]").forEach(payStatus);
  };

  if (!document.getElementById("mount")) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { S14.init(document); });
    else S14.init(document);
  }
})();
