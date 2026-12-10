/* Matthis: photographs & poems.
   Reads site.json (your words) and photos/manifest.json (written by the
   darktable "publish to website" export) and renders the site.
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
  function roman(n) {
    var r = "", m = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
    if (n >= 40) return String(n);
    m.forEach(function (p) { while (n >= p[0]) { r += p[1]; n -= p[0]; } });
    return r;
  }
  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.json();
    });
  }
  function poemOf(p) { return p.poem || p.caption || ""; }
  function niceDate(d) {
    if (!d) return "";
    var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var x = d.split("-");
    return months[+x[1] - 1] ? months[+x[1] - 1] + " " + x[0] : x[0];
  }
  function stamp(p) { return [p.place, niceDate(p.date)].filter(Boolean).join(", "); }
  function exifLine(p) {
    return [p.camera, p.lens, p.focal, p.aperture, p.shutter, p.iso ? "ISO " + p.iso : ""].filter(Boolean).join(" · ");
  }
  function alt(p, g) { return p.title || (g ? "Photograph from " + g.name : "Photograph"); }
  function setNav(name) {
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      if (a.getAttribute("data-nav") === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }
  function title(t) {
    var base = state.site.title || "Matthis: photographs and poems";
    document.title = t ? t + " / " + base : base;
  }
  function printHTML(p, g, eager) {
    var size = p.w && p.h ? ' width="' + p.w + '" height="' + p.h + '"' : "";
    return '<div class="print"><span class="c1"></span><span class="c2"></span><img ' + (eager ? "" : 'loading="lazy" ') +
      'decoding="async" src="' + esc(p.src) + '" alt="' + esc(alt(p, g)) + '"' + size + ">" +
      (stamp(p) ? '<span class="stamp">' + esc(stamp(p)) + "</span>" : "") + "</div>";
  }
  function poemHTML(p, withMeta) {
    var body = poemOf(p);
    if (!p.title && !body && !withMeta) return "";
    return '<div class="poem">' + (p.title ? "<h3>" + esc(p.title) + "</h3>" : "") +
      (body ? '<p class="lines">' + esc(body) + "</p>" : "") +
      (withMeta && (stamp(p) || exifLine(p)) ? '<div class="meta">' + esc(stamp(p)) + (stamp(p) && exifLine(p) ? "<br>" : "") + esc(exifLine(p)) + "</div>" : "") +
      "</div>";
  }

  /* ---------- views ---------- */

  function emptyState() {
    return '<section class="empty"><h2>The album is still empty</h2>' +
      "<p>In darktable, tag photos <code>website|gallery name</code>, write a poem in the description, " +
      "then export with <b>publish to website</b>.</p></section>";
  }

  function viewHome() {
    setNav("home"); title("");
    var s = state.site, gs = state.data.galleries;
    if (!gs.length) { main.innerHTML = emptyState(); return; }

    var feat = state.data.featured && state.data.featured.length ? state.data.featured : [gs[0].cover || gs[0].photos[0]];
    var hIdx = Math.floor(Math.random() * feat.length), hero = feat[hIdx];
    var hl = (s.headline || "The beauty of |images and words").split("|");

    var html = '<section class="hero"><button class="open" data-hero aria-label="Open ' + esc(alt(hero)) + '">' +
      printHTML(hero, null, true) + "</button>" +
      '<div class="hero-copy"><p class="kick">' + esc(s.kicker || "photographs & poems") + "</p>" +
      "<h1>" + esc(hl[0]) + (hl[1] ? "<em>" + esc(hl[1]) + "</em>" : "") + "</h1>" +
      (poemOf(hero) || hero.title ? poemHTML(hero, false) : '<p class="poem">' + esc(s.tagline || "") + "</p>") +
      '</div></section><p class="orn" aria-hidden="true">&#10086; &#10086; &#10086;</p>' +
      '<section class="contents"><h2>Contents</h2><ol class="toc">';

    gs.forEach(function (g, i) {
      var cover = g.cover || g.photos[0];
      html += '<li><a href="#/g/' + encodeURIComponent(g.slug) + '">' +
        '<span class="num">' + roman(i + 1) + ".</span>" +
        '<span class="name">' + esc(g.name) + '</span><span class="dots"></span>' +
        '<span class="count">' + g.photos.length + (g.photos.length === 1 ? " plate" : " plates") + "</span>" +
        '<span class="peek"><img loading="lazy" src="' + esc(cover.src) + '" alt=""></span></a></li>';
    });
    main.innerHTML = html + "</ol></section>";
    main.querySelector("[data-hero]").addEventListener("click", function () { openLB(feat, hIdx); });
  }

  function viewGallery(slug) {
    setNav("");
    var gi = -1;
    state.data.galleries.forEach(function (x, i) { if (x.slug === slug) gi = i; });
    var g = state.data.galleries[gi];
    if (!g) { location.hash = "#/"; return; }
    title(g.name);

    var intro = (state.site.intros || {})[g.slug] || g.intro || "";
    var years = g.photos.map(function (p) { return (p.date || "").slice(0, 4); }).filter(Boolean).sort();
    var span = years.length ? (years[0] === years[years.length - 1] ? years[0] : years[0] + " to " + years[years.length - 1]) : "";

    var html = '<header class="chapter"><a class="back" href="#/">&larr; contents</a>' +
      '<p class="no">Chapter ' + roman(gi + 1) + "</p><h1>" + esc(g.name) + "</h1>" +
      (intro ? '<p class="intro">' + esc(intro) + "</p>" : "") +
      '<p class="orn" aria-hidden="true">&#10086;</p>' +
      '<p class="facts">' + g.photos.length + (g.photos.length === 1 ? " plate" : " plates") + (span ? ", " + esc(span) : "") + "</p>" +
      '</header><section class="spreads">';

    g.photos.forEach(function (p, i) {
      var r = p.w && p.h ? p.w / p.h : 1.5;
      var hasPoem = !!poemOf(p);
      var cls = "spread" + (r < 0.9 ? " tall" : "") + (hasPoem ? "" : " solo");
      html += '<article class="' + cls + '"><button class="open pic" data-i="' + i + '" aria-label="Open ' + esc(alt(p, g)) + '">' +
        printHTML(p, g, i < 2) + "</button>" + poemHTML(p, hasPoem) + "</article>";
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
    if (s.email) links += '<a href="mailto:' + esc(s.email) + '">' + esc(s.email) + "</a>";
    (s.links || []).forEach(function (l) { links += '<a href="' + esc(l.url) + '" rel="me noopener" target="_blank">' + esc(l.label) + "</a>"; });
    main.innerHTML = '<section class="about"><h1>About</h1>' + paras +
      (links ? '<div class="contact">' + links + "</div>" : "") + "</section>";
    window.scrollTo(0, 0);
  }

  /* ---------- lightbox ---------- */

  var lb = document.getElementById("lightbox");
  var lbImg = lb.querySelector(".lb-img");
  var lbText = lb.querySelector(".lb-text");
  var lastFocus = null;

  function showLB() {
    var p = state.view[state.idx];
    lbImg.src = p.src; lbImg.alt = alt(p);
    lbText.innerHTML = poemHTML(p, true);
    lbText.scrollTop = 0;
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
    else if (e.target === lb || e.target.classList.contains("lb-stage")) closeLB();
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
    if (state.site.name) document.getElementById("foot-name").textContent = state.site.name;
    if (state.data.generated) document.getElementById("foot-meta").textContent = ". Album last updated " + niceDate(state.data.generated.slice(0, 10)) + ".";
    window.addEventListener("hashchange", route);
    route();
  });
})();
