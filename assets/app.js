/* Matthis Photography site.
   Reads site.json (your words) and photos/manifest.json (written by the
   darktable "Publish to website" export) and renders everything client side.
   Routes: #/  #/g/<gallery-slug>  #/about */
(function () {
  "use strict";

  var main = document.getElementById("main");
  var state = { site: {}, data: { galleries: [], featured: [] }, view: [], idx: 0 };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function num(n) { return n < 100 ? ("00" + n).slice(-3) : String(n); }
  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.json();
    });
  }
  function exifLine(p) {
    return [p.focal, p.aperture, p.shutter, p.iso ? "ISO " + p.iso : ""].filter(Boolean).join(" · ");
  }
  function alt(p, g) {
    return p.title || p.caption || (g ? g.name + " photograph" : "Photograph");
  }
  function setNav(name) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }
  function title(t) {
    var base = state.site.title || "Matthis Photography";
    document.title = t ? t + " / " + base : base;
  }

  /* ---------- views ---------- */

  function emptyState() {
    return '<section class="empty"><h2>No photos published yet<span class="hero-dot"></span></h2>' +
      "<p>In darktable, tag photos <code>website|gallery name</code>, select them, " +
      "and export with the <b>publish to website</b> target.</p></section>";
  }

  function viewHome() {
    setNav("home"); title("");
    var s = state.site, gs = state.data.galleries;
    if (!gs.length) { main.innerHTML = emptyState(); return; }

    var feat = state.data.featured && state.data.featured.length ? state.data.featured : [gs[0].cover || gs[0].photos[0]];
    var hIdx = Math.floor(Math.random() * feat.length), hero = feat[hIdx];
    var total = gs.reduce(function (a, g) { return a + g.photos.length; }, 0);
    var tl = (s.headline || "Wild things,| closely| watched").split("|");

    var html = '<section class="hero">' +
      '<figure class="hero-figure"><div class="frame"><img src="' + esc(hero.src) + '" alt="' + esc(alt(hero)) +
      '" data-hero="1"></div><figcaption class="tag">' + esc([hero.title, hero.place].filter(Boolean).join(" / ") || "Featured") + "</figcaption></figure>" +
      '<div class="hero-copy"><p class="hero-kicker">' + esc(s.kicker || "Wildlife / Landscape / Field notes") + "</p>" +
      '<h1 class="hero-title">' + esc(tl[0]) + (tl[1] ? '<span class="serif">' + esc(tl[1]) + "</span>" : "") +
      (tl[2] ? esc(tl[2]) : "") + '<span class="hero-dot"></span></h1>' +
      '<p class="hero-lede">' + esc(s.tagline || "") + "</p></div></section>" +
      '<div class="stripe" aria-hidden="true"></div>' +
      '<div class="index-head"><h2>Index of galleries</h2><span>' + gs.length + " sets / " + total + " frames</span></div>" +
      '<ol class="galleries">';

    gs.forEach(function (g, i) {
      var cover = g.cover || g.photos[0];
      html += '<li class="g-row"><a class="g-link" href="#/g/' + encodeURIComponent(g.slug) + '">' +
        '<span class="g-num">No. ' + pad(i + 1) + "</span>" +
        '<span class="g-name">' + esc(g.name) + "</span>" +
        '<span class="g-count">' + g.photos.length + " frames</span>" +
        '<img class="g-peek" loading="lazy" src="' + esc(cover.src) + '" alt=""></a></li>';
    });
    main.innerHTML = html + "</ol>";

    var hi = main.querySelector("[data-hero]");
    hi.addEventListener("click", function () { openLB(feat, hIdx); });
  }

  function spanFor(p, i) {
    var r = p.w && p.h ? p.w / p.h : 1.5;
    if (r >= 2.1) return "s-pano";
    if (r > 1.2) return ["s-wide-a", "s-land-a", "s-wide-b", "s-land-b"][i % 4];
    if (r < 0.85) return i % 2 ? "s-tall-b" : "s-tall-a";
    return "s-sq";
  }

  function viewGallery(slug) {
    setNav("");
    var g = state.data.galleries.filter(function (x) { return x.slug === slug; })[0];
    if (!g) { location.hash = "#/"; return; }
    title(g.name);

    var dates = g.photos.map(function (p) { return p.date; }).filter(Boolean).sort();
    var span = dates.length ? dates[0].slice(0, 4) + (dates[dates.length - 1].slice(0, 4) !== dates[0].slice(0, 4) ? " to " + dates[dates.length - 1].slice(0, 4) : "") : "";
    var places = g.photos.map(function (p) { return p.place; }).filter(Boolean);
    places = places.filter(function (x, i) { return places.indexOf(x) === i; }).slice(0, 3);

    var html = '<header class="g-header"><a class="back" href="#/">&larr; Index</a>' +
      '<h1 class="g-title">' + esc(g.name) + '<span class="hero-dot"></span></h1>' +
      '<div class="g-meta"><div><b>Frames</b>' + g.photos.length + "</div>" +
      (span ? "<div><b>Years</b>" + esc(span) + "</div>" : "") +
      (places.length ? "<div><b>Where</b>" + esc(places.join(", ")) + "</div>" : "") +
      "</div></header><section class=\"grid\">";

    g.photos.forEach(function (p, i) {
      var w = p.w || "", h = p.h || "";
      html += '<figure class="shot ' + spanFor(p, i) + '"><button data-i="' + i + '" aria-label="Open ' + esc(alt(p, g)) + '">' +
        '<div class="frame"><img loading="lazy" decoding="async" src="' + esc(p.src) + '" alt="' + esc(alt(p, g)) + '"' +
        (w && h ? ' width="' + w + '" height="' + h + '"' : "") + "></div></button>" +
        '<figcaption class="label"><span class="no">' + num(i + 1) + '</span><span class="t">' + esc(p.title || "") +
        '</span><span class="x">' + esc(exifLine(p)) + "</span></figcaption></figure>";
    });
    main.innerHTML = html + "</section>";
    main.querySelectorAll("[data-i]").forEach(function (b) {
      b.addEventListener("click", function () { openLB(g.photos, +b.getAttribute("data-i")); });
    });
    window.scrollTo(0, 0);
  }

  function viewAbout() {
    setNav("about"); title("About");
    var s = state.site;
    var paras = (s.about || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");
    var links = "";
    if (s.email) links += '<a href="mailto:' + esc(s.email) + '">Email</a>';
    (s.links || []).forEach(function (l) { links += '<a href="' + esc(l.url) + '" rel="me noopener" target="_blank">' + esc(l.label) + "</a>"; });
    main.innerHTML = '<section class="about"><h1>About<span class="serif"> the</span> work</h1>' +
      '<div class="about-body">' + paras + (links ? '<div class="contact">' + links + "</div>" : "") + "</div></section>";
    window.scrollTo(0, 0);
  }

  /* ---------- lightbox ---------- */

  var lb = document.getElementById("lightbox");
  var lbImg = lb.querySelector(".lb-img");
  var lbCap = lb.querySelector(".lb-cap");
  var lastFocus = null;

  function showLB() {
    var p = state.view[state.idx];
    lbImg.src = p.src; lbImg.alt = alt(p);
    var meta = [p.place, p.date, p.camera, p.lens, exifLine(p)].filter(Boolean).join(" / ");
    lbCap.innerHTML = (p.title ? '<span class="t">' + esc(p.title) + "</span>" : "") +
      (p.caption ? '<span class="c">' + esc(p.caption) + "</span>" : "") +
      '<span class="no">' + num(state.idx + 1) + " / " + num(state.view.length) + "</span>" + (meta ? "  " + esc(meta) : "");
    var nx = state.view[(state.idx + 1) % state.view.length];
    if (nx) { var pre = new Image(); pre.src = nx.src; }
  }
  function openLB(list, i) {
    state.view = list; state.idx = i; lastFocus = document.activeElement;
    lb.hidden = false; document.body.style.overflow = "hidden"; showLB();
    lb.querySelector(".lb-close").focus();
  }
  function closeLB() {
    lb.hidden = true; document.body.style.overflow = ""; lbImg.removeAttribute("src");
    if (lastFocus) lastFocus.focus();
  }
  function step(d) { state.idx = (state.idx + d + state.view.length) % state.view.length; showLB(); }

  lb.addEventListener("click", function (e) {
    var a = e.target.closest("[data-lb]");
    if (a) { var k = a.getAttribute("data-lb"); if (k === "close") closeLB(); else step(k === "next" ? 1 : -1); }
    else if (e.target === lb || e.target.classList.contains("lb-figure")) closeLB();
  });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLB();
    else if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
  });
  var tx = null;
  lb.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (tx == null) return;
    var dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  });

  /* ---------- router ---------- */

  function route() {
    if (!lb.hidden) closeLB();
    var h = location.hash.replace(/^#\/?/, "");
    if (h.indexOf("g/") === 0) viewGallery(decodeURIComponent(h.slice(2)));
    else if (h === "about") viewAbout();
    else viewHome();
    main.focus({ preventScroll: true });
  }

  document.getElementById("year").textContent = new Date().getFullYear();
  Promise.all([
    getJSON("site.json").catch(function () { return {}; }),
    getJSON("photos/manifest.json").catch(function () { return { galleries: [], featured: [] }; })
  ]).then(function (r) {
    state.site = r[0] || {};
    state.data = r[1] || { galleries: [] };
    state.data.galleries = (state.data.galleries || []).filter(function (g) { return g.photos && g.photos.length; });
    if (state.site.title) document.getElementById("foot-name").textContent = state.site.title;
    if (state.data.generated) document.getElementById("foot-meta").textContent = "Updated " + state.data.generated.slice(0, 10);
    window.addEventListener("hashchange", route);
    route();
  });
})();
