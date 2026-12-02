/* Preview only: shows every page inside one file. Not part of the deployed site. */
window.S14_PREVIEW = true;
(function () {
  var mount = document.getElementById("mount");
  var current = "";
  function toHash(path) { var p = path.split("/").filter(Boolean); return p[0] + "-" + (p.slice(1).join("-") || "home"); }
  function fromHash(hash) {
    var m = /^#([a-z]{2})-([a-z-]+)$/.exec(hash || "");
    return m ? "/" + m[1] + "/" + (m[2] === "home" ? "" : m[2].replace("-", "/") + "/") : null;
  }
  function show(path, search) {
    var tpl = document.querySelector('template[data-route="' + path + '"]') || document.querySelector('template[data-route="/en/"]');
    current = tpl.dataset.route;
    document.documentElement.lang = current.slice(1, 3);
    mount.replaceChildren(tpl.content.cloneNode(true));
    S14.search = search || "";
    S14.init(mount);
    window.scrollTo(0, 0);
    try { if (fromHash(location.hash) !== current) location.hash = toHash(current); } catch (e) {}
  }
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="/"]');
    if (!a) return;
    ev.preventDefault();
    var parts = a.getAttribute("href").split("?");
    show(parts[0], parts[1] ? "?" + parts[1] : "");
  });
  window.addEventListener("hashchange", function () {
    var path = fromHash(location.hash);
    if (path && path !== current) show(path, "");
  });
  show(fromHash(location.hash) || "/en/", "");
})();
