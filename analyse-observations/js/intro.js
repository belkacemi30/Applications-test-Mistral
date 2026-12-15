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
