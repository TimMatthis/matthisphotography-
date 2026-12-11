/* MatthisPhotography site.
   Reads site.json (your words) and photos/manifest.json (written by the
   darktable "publish to website" export) and renders the gallery.
   Routes: #/  #/g/<gallery-slug>  #/about */
(function () {
  "use strict";

  var main = document.getElementById("main");
  var state = { site: {}, data: { galleries: [], featured: [] }, view: [], idx: 0, gallery: null };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.json();
    });
  }
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function niceDate(d) {
    if (!d) return "";
    var x = d.split("-");
    return MONTHS[+x[1] - 1] ? MONTHS[+x[1] - 1] + " " + x[0] : x[0];
  }
  function desc(p) { return p.poem || p.description || p.caption || ""; }
  function camera(p) {
    var c = p.camera || "";
    // "NIKON CORPORATION NIKON D7200" -> "NIKON D7200"
    var w = c.split(" ");
    if (w.length > 2) { var i = w.indexOf(w[0], 1); if (i > 0) c = w.slice(i).join(" "); }
    return c;
  }
  function exifLine(p) {
    return [camera(p), p.lens, p.focal, p.aperture, p.shutter, p.iso ? "ISO " + p.iso : ""].filter(Boolean).join("  ·  ");
  }
  function alt(p, g) { return p.title || (g ? g.name + " photograph" : "Wildlife photograph"); }
  function setNav(name) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }
  function title(t) {
    var base = state.site.title || "MatthisPhotography";
    document.title = t ? t + " | " + base : base;
  }

  /* ---------- views ---------- */

  function viewHome() {
    setNav("home"); title(""); state.gallery = null;
    var s = state.site, gs = state.data.galleries;
    if (!gs.length) {
      main.innerHTML = '<section class="empty"><h2>Galleries coming soon</h2>' +
        "<p>In darktable, tag photos <code>website|Gallery name</code> and export with <b>publish to website</b>.</p></section>";
      return;
    }
    var feat = state.data.featured && state.data.featured.length ? state.data.featured : [gs[0].cover || gs[0].photos[0]];
    var hIdx = Math.floor(Math.random() * feat.length), hero = feat[hIdx];
    var total = gs.reduce(function (a, g) { return a + g.photos.length; }, 0);

    var html = '<section class="hero"><img src="' + esc(hero.src) + '" alt="' + esc(alt(hero)) + '" data-hero>' +
      '<div class="hero-text"><h1>' + esc(s.headline || "Wildlife photography") + "</h1>" +
      (s.tagline ? "<p>" + esc(s.tagline) + "</p>" : "") +
      (hero.title ? '<p class="credit">' + esc(hero.title) + (hero.place ? ", " + esc(hero.place) : "") + "</p>" : "") +
      '</div></section><section class="section"><div class="section-head"><h2>Galleries</h2><span>' +
      gs.length + (gs.length === 1 ? " gallery" : " galleries") + ", " + total + " photographs</span></div><div class=\"cards\">";
    gs.forEach(function (g) {
      var c = g.cover || g.photos[0];
      html += '<a class="card" href="#/g/' + encodeURIComponent(g.slug) + '"><div class="ph"><img loading="lazy" src="' +
        esc(c.src) + '" alt=""></div><div class="meta"><h3>' + esc(g.name) + '</h3><span class="n">' +
        g.photos.length + (g.photos.length === 1 ? " photo" : " photos") + "</span></div></a>";
    });
    main.innerHTML = html + "</div></section>";
    main.querySelector("[data-hero]").addEventListener("click", function () { openLB(feat, hIdx); });
  }

  function viewGallery(slug) {
    setNav("");
    var g = state.data.galleries.filter(function (x) { return x.slug === slug; })[0];
    if (!g) { location.hash = "#/"; return; }
    title(g.name); state.gallery = g;
    var intro = (state.site.intros || {})[g.slug] || g.intro || "";
    var years = g.photos.map(function (p) { return (p.date || "").slice(0, 4); }).filter(Boolean).sort();
    var span = years.length ? (years[0] === years[years.length - 1] ? years[0] : years[0] + " to " + years[years.length - 1]) : "";

    var html = '<header class="g-head"><a class="back" href="#/">&larr; All galleries</a><h1>' + esc(g.name) + "</h1>" +
      '<p class="sub">' + g.photos.length + (g.photos.length === 1 ? " photograph" : " photographs") + (span ? ", " + esc(span) : "") + "</p>" +
      (intro ? '<p class="intro">' + esc(intro) + "</p>" : "") + '</header><section class="just" id="just">';
    g.photos.forEach(function (p, i) {
      var cap = p.title || p.place ? '<span class="cap">' + (p.title ? "<b>" + esc(p.title) + "</b>" : "") + esc([p.place, niceDate(p.date)].filter(Boolean).join(", ")) + "</span>" : "";
      html += '<button class="tile" data-i="' + i + '" aria-label="Open ' + esc(alt(p, g)) + '"><img loading="lazy" decoding="async" src="' +
        esc(p.src) + '" alt="' + esc(alt(p, g)) + '">' + cap + "</button>";
    });
    main.innerHTML = html + "</section>";
    main.querySelectorAll("[data-i]").forEach(function (b) {
      b.addEventListener("click", function () { openLB(g.photos, +b.getAttribute("data-i")); });
    });
    layout();
    window.scrollTo(0, 0);
  }

  // justified rows: every row fills the width at roughly the target height
  function layout() {
    var box = document.getElementById("just");
    if (!box || !state.gallery) return;
    var tiles = box.querySelectorAll(".tile");
    var cs = getComputedStyle(box);
    var W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var gap = 8, target = W < 600 ? 220 : W < 1000 ? 280 : 340;
    var ps = state.gallery.photos, row = [], sum = 0;
    function place(items, h) {
      items.forEach(function (it) { it.el.style.width = Math.floor(it.r * h) + "px"; it.el.style.height = Math.floor(h) + "px"; });
    }
    for (var i = 0; i < tiles.length; i++) {
      var p = ps[i], r = p.w && p.h ? p.w / p.h : 1.5;
      row.push({ el: tiles[i], r: r }); sum += r;
      var h = (W - gap * (row.length - 1)) / sum;
      if (h < target) { place(row, h); row = []; sum = 0; }
    }
    if (row.length) place(row, Math.min(target, (W - gap * (row.length - 1)) / sum));
  }
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(layout, 120); });

  function viewAbout() {
    setNav("about"); title("About"); state.gallery = null;
    var s = state.site;
    var paras = (s.about || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");
    var links = "";
    if (s.email) links += '<a href="mailto:' + esc(s.email) + '">' + esc(s.email) + "</a>";
    (s.links || []).forEach(function (l) { links += '<a href="' + esc(l.url) + '" rel="me noopener" target="_blank">' + esc(l.label) + "</a>"; });
    main.innerHTML = '<section class="about"><h1>About</h1>' + paras + (links ? '<div class="contact">' + links + "</div>" : "") + "</section>";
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
    var where = [p.place, niceDate(p.date)].filter(Boolean).join(", ");
    lbCap.innerHTML = (p.title ? '<span class="t">' + esc(p.title) + "</span>" : "") +
      (desc(p) ? '<span class="d">' + esc(desc(p)) + "</span>" : "") +
      (where ? "<span>" + esc(where) + "</span><br>" : "") + esc(exifLine(p)) +
      '<br><span>' + (state.idx + 1) + " / " + state.view.length + "</span>";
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
    else if (e.target === lb || e.target.classList.contains("lb-fig")) closeLB();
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
    if (Math.abs(dx) > 60) step(dx < 0 ? 1 : -1);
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
    if (state.data.generated) document.getElementById("foot-meta").textContent = "Updated " + niceDate(state.data.generated.slice(0, 10));
    window.addEventListener("hashchange", route);
    route();
  });
})();
