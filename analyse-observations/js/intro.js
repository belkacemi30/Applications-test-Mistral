"use strict";
/* =========================================================================
 * Écran d’accueil animé (charte Campus IAlès, repris de GMAO Pilot 2) :
 * réseau de points sur la photo d’Alès, hexagone « IA » qui tourne.
 * Affiché une fois par session du navigateur, à l’ouverture sur l’Accueil ;
 * le logo de l’en-tête le rouvre. Sans animation si le système le demande.
 * ========================================================================= */
(function () {
  const intro = document.getElementById("intro");
  if (!intro) return;
  const CLE = "iales.intro-vue";
  const calme = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cv = document.getElementById("intro-reseau");
  const cx = cv.getContext("2d");
  let W = 0, H = 0, points = [], actif = false;

  function taille() {
    W = cv.width = innerWidth;
    H = cv.height = innerHeight;
    const n = Math.min(160, Math.round((W * H) / 15000));
    points = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4,
      c: Math.random() < 0.15 ? "#F2B705" : Math.random() < 0.3 ? "#B79CFF" : "#00E5FF"
    }));
  }
  function dessiner() {
    if (!actif) return;
    cx.clearRect(0, 0, W, H);
    if (!calme) for (const a of points) {
      a.x += a.vx; a.y += a.vy;
      if (a.x < 0 || a.x > W) a.vx *= -1;
      if (a.y < 0 || a.y > H) a.vy *= -1;
    }
    for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
      const a = points[i], b = points[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 140) {
        cx.strokeStyle = "rgba(127,233,255," + ((1 - d / 140) * 0.3).toFixed(3) + ")";
        cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke();
      }
    }
    for (const a of points) { cx.fillStyle = a.c; cx.beginPath(); cx.arc(a.x, a.y, 1.6, 0, 7); cx.fill(); }
    if (!calme) requestAnimationFrame(dessiner);
  }
  function montrer() {
    intro.hidden = false;
    intro.classList.remove("sortie");
    document.documentElement.classList.add("intro-visible");
    document.getElementById("intro-version").textContent = typeof VERSION_KIT !== "undefined" ? "version " + VERSION_KIT.numero : "";
    actif = true;
    taille();
    dessiner();
    setTimeout(() => document.getElementById("intro-entrer").focus(), 50);
  }
  function entrer(onglet) {
    try { sessionStorage.setItem(CLE, "1"); } catch (e) { /* navigation privée */ }
    intro.classList.add("sortie");
    document.documentElement.classList.remove("intro-visible");
    setTimeout(() => { intro.hidden = true; actif = false; }, calme ? 0 : 700);
    if (onglet && window.Kit && window.Kit.activerOnglet) window.Kit.activerOnglet(onglet);
  }
  addEventListener("resize", () => { if (actif) { taille(); if (calme) dessiner(); } });
  document.getElementById("intro-entrer").addEventListener("click", () => entrer(null));
  document.getElementById("intro-guide").addEventListener("click", () => entrer("guide"));
  intro.addEventListener("keydown", (e) => { if (e.key === "Escape") entrer(null); });
  const logo = document.querySelector(".entete .logo-iales");
  if (logo) {
    logo.style.cursor = "pointer";
    logo.title = "Revoir l’écran d’accueil";
    logo.addEventListener("click", montrer);
  }
  let vue = false;
  try { vue = sessionStorage.getItem(CLE) === "1"; } catch (e) { /* navigation privée */ }
  if (!vue && (!location.hash || location.hash === "#accueil")) montrer();
})();

/* Guides : sur grand écran, le sommaire (colonne de gauche) est déplié. */
(function () {
  const ouvrir = () => {
    if (innerWidth <= 1100) return;
    for (const d of document.querySelectorAll(".carte.document > .sommaire details:not([data-vu])")) {
      d.open = true;
      d.setAttribute("data-vu", "1");
    }
  };
  const obs = new MutationObserver(ouvrir);
  for (const n of document.querySelectorAll(".carte.document > .sommaire")) obs.observe(n, { childList: true, subtree: true });
  ouvrir();
})();

/* Pages de travail : sommaire des chapitres à gauche (comme dans le Guide d’usage).
   Chaque carte devient un chapitre numéroté ; un clic amène au titre, juste sous le bandeau. */
(function () {
  const PAGES = ["anonymiser", "analyse", "export", "reunions", "juridique", "territoire", "maj"];
  const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function chapitres(panneau) {
    return [...panneau.querySelectorAll(".carte")].filter(
      (c) => !c.parentElement.closest(".carte") && c.querySelector("h2") && !c.closest(".details-technique")
    );
  }

  function aller(h, toutEnHaut) {
    const entete = document.querySelector(".entete");
    const bas = entete ? entete.offsetHeight : 0;
    if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
    // Chapitre 1 : retour tout en haut de l’application (bandeau, onglets et début de la page).
    window.scrollTo({ top: toutEnHaut ? 0 : Math.max(0, h.getBoundingClientRect().top + window.scrollY - bas - 18), behavior: reduit() ? "auto" : "smooth" });
    h.focus({ preventScroll: true });
  }

  function construire(nom) {
    const panneau = document.getElementById("panneau-" + nom);
    if (!panneau) return;
    const cartes = chapitres(panneau);
    let nav = panneau.querySelector(":scope > nav.sommaire-page");
    if (cartes.filter((c) => !c.hidden).length < 2) {
      if (nav) nav.hidden = true;
      panneau.classList.remove("avec-sommaire");
      return;
    }
    if (!nav) {
      nav = document.createElement("nav");
      nav.className = "sommaire-page";
      nav.setAttribute("aria-label", "Chapitres de la page");
      const d = document.createElement("details");
      d.open = innerWidth > 1100;
      const s = document.createElement("summary");
      s.textContent = "Chapitres";
      d.append(s, document.createElement("ul"));
      nav.append(d);
      panneau.prepend(nav);
    }
    nav.hidden = false;
    if (innerWidth <= 1100 && !nav.dataset.vu) nav.querySelector("details").open = false;
    nav.dataset.vu = "1";
    panneau.classList.add("avec-sommaire");
    const ul = nav.querySelector("ul");
    ul.textContent = "";
    let n = 0;
    cartes.forEach((carte, i) => {
      const h = carte.querySelector("h2");
      if (!h.id) h.id = "chap-" + nom + "-" + i;
      // Titre de chapitre : pastille numérotée (le numéro écrit dans le titre est masqué).
      for (const x of h.querySelectorAll(":scope > .numero-etape")) x.classList.add("num-masque");
      const tn = [...h.childNodes].find((x) => x.nodeType === 3 && x.nodeValue.trim());
      if (tn && /^\s*\d+\.\s+/.test(tn.nodeValue)) tn.nodeValue = tn.nodeValue.replace(/^\s*\d+\.\s+/, "");
      if (carte.hidden) return;
      n += 1;
      h.classList.add("titre-chapitre");
      h.dataset.num = String(n);
      h.dataset.couleur = String((n - 1) % 6);
      const a = document.createElement("a");
      a.href = "#" + h.id;
      const p = document.createElement("span");
      p.className = "num";
      p.setAttribute("aria-hidden", "true");
      p.textContent = String(n);
      const t = document.createElement("span");
      t.textContent = [...h.childNodes].filter((x) => !(x.classList && x.classList.contains("num-masque"))).map((x) => x.textContent).join("").trim();
      a.append(p, t);
      a.cible = h; // référence directe (certains identifiants existent aussi sur l’Accueil)
      a.addEventListener("click", (e) => {
        e.preventDefault();
        aller(h, h.dataset.num === "1");
        ul.querySelectorAll("a").forEach((x) => x.classList.toggle("actif", x === a));
        if (innerWidth <= 1100) nav.querySelector("details").open = false;
      });
      const li = document.createElement("li");
      li.className = "partie";
      li.append(a);
      // Sous-chapitres : les titres h3 de la carte, numérotés 2.1, 2.2…
      // (cas vécus : leurs parties « 1. Les faits »… deviennent les sous-chapitres C1.1, C1.2…)
      const sous = [...carte.querySelectorAll("h3, h4.jur-cas-partie")].filter((x) => !x.closest("dialog, .tableau-conteneur") && !(x.tagName === "H3" && x.closest(".jur-cas")) && x.textContent.trim());
      if (sous.length) {
        const ul2 = document.createElement("ul");
        ul2.className = "sous-parties";
        sous.forEach((h3, j) => {
          if (!h3.id) h3.id = h.id + "-s" + (j + 1);
          const num = h3.dataset.numCas || n + "." + (j + 1);
          h3.classList.add("titre-sous-partie");
          h3.dataset.num = num;
          h3.dataset.couleur = String((n - 1) % 6);
          const a2 = document.createElement("a");
          a2.href = "#" + h3.id;
          a2.cible = h3;
          const p2 = document.createElement("span");
          p2.className = "num-sous";
          p2.setAttribute("aria-hidden", "true");
          p2.textContent = num;
          const t2 = document.createElement("span");
          t2.textContent = h3.textContent.trim();
          a2.append(p2, t2);
          a2.addEventListener("click", (e) => {
            e.preventDefault();
            const d = h3.closest("details");
            if (d && !d.open) d.open = true;
            aller(h3);
            if (innerWidth <= 1100) nav.querySelector("details").open = false;
          });
          const li2 = document.createElement("li");
          li2.append(a2);
          ul2.append(li2);
        });
        li.append(ul2);
      }
      ul.append(li);
    });
  }

  // Partie en cours de lecture : surlignée dans le sommaire.
  function suivre() {
    const nav = document.querySelector(".panneau:not([hidden]) > nav.sommaire-page:not([hidden])");
    if (!nav) return;
    const entete = document.querySelector(".entete");
    const bas = (entete ? Math.max(entete.getBoundingClientRect().bottom, entete.offsetHeight) : 0) + 40;
    let actif = null;
    for (const a of nav.querySelectorAll("a")) {
      const h = a.cible;
      if (h && h.offsetParent && h.getBoundingClientRect().top <= bas) actif = a;
    }
    actif = actif || nav.querySelector("a");
    nav.querySelectorAll("a").forEach((x) => x.classList.toggle("actif", x === actif));
    const partie = actif && actif.closest("li.partie");
    nav.querySelectorAll("li.partie").forEach((li) => li.classList.toggle("ouverte", li === partie));
  }
  let attente = false;
  window.addEventListener("scroll", () => {
    if (attente) return;
    attente = true;
    requestAnimationFrame(() => { attente = false; suivre(); });
  }, { passive: true });

  document.addEventListener("kit:chapitres-maj", (e) => {
    if (PAGES.includes(e.detail) && !document.getElementById("panneau-" + e.detail).hidden) { construire(e.detail); suivre(); }
  });
  document.addEventListener("kit:onglet", (e) => {
    if (PAGES.includes(e.detail)) setTimeout(() => { construire(e.detail); suivre(); }, 60);
  });
  const initial = (location.hash || "").slice(1);
  if (PAGES.includes(initial)) setTimeout(() => { construire(initial); suivre(); }, 300);
})();

/* Guides : un clic sur une infographie l’ouvre en grand dans un nouvel onglet (lecture sur petit écran). */
document.addEventListener("click", (e) => {
  const img = e.target.closest && e.target.closest(".contenu-guide figure.infographie img");
  if (img && img.src) window.open(img.src, "_blank", "noopener");
});

/* 3.16.0 — Sous-chapitres repliables dans tous les menus « Chapitres » (bouton ▾ / ▸ à droite du chapitre). */
(function () {
  "use strict";
  function ajouterBascules() {
    for (const li of document.querySelectorAll(".sommaire li.partie, nav.sommaire-page li.partie")) {
      const sous = li.querySelector(":scope > ul.sous-parties");
      if (!sous || li.querySelector(":scope > .bascule-sous")) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "bascule-sous";
      b.setAttribute("aria-expanded", "true");
      b.setAttribute("aria-label", "Replier les sous-chapitres");
      b.textContent = "▾";
      b.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        const replie = li.classList.toggle("replie");
        b.textContent = replie ? "▸" : "▾";
        b.setAttribute("aria-expanded", String(!replie));
        b.setAttribute("aria-label", replie ? "Déplier les sous-chapitres" : "Replier les sous-chapitres");
      });
      li.insertBefore(b, sous);
    }
  }
  let attente = 0;
  new MutationObserver(() => { if (!attente) attente = requestAnimationFrame(() => { attente = 0; ajouterBascules(); }); })
    .observe(document.body, { childList: true, subtree: true });
  ajouterBascules();
})();
