/* STRAIT 14 site behaviour: quote band, interactive logo, stories slider, forms. */
(function () {
  var timers = [];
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

  function hero(el) {
    function set(key) {
      el.querySelectorAll("[data-key]").forEach(function (n) {
        n.classList.toggle("is-active", n.dataset.key === key);
      });
      el.classList.toggle("has-active", !!key);
    }
    el.querySelectorAll(".hit").forEach(function (hit) {
      var key = hit.dataset.key;
      hit.addEventListener("mouseenter", function () { set(key); });
      hit.addEventListener("mouseleave", function () { set(null); });
      hit.addEventListener("focus", function () { set(key); });
      hit.addEventListener("blur", function () { set(null); });
      hit.addEventListener("click", function () { set(key); });
    });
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
