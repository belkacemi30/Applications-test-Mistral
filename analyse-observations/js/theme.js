"use strict";
/* =========================================================================
 * Thème d'affichage : clair, gris (intermédiaire, moins éblouissant) ou sombre.
 * Chargé dans <head> pour appliquer le choix avant le premier affichage.
 * Sans choix enregistré, l'application suit le réglage du système.
 * ========================================================================= */
(function () {
  const CLE = "iales.theme";
  const THEMES = [
    { id: "clair", icone: "☀", libelle: "Clair" },
    { id: "gris", icone: "◐", libelle: "Gris" },
    { id: "sombre", icone: "☾", libelle: "Sombre" }
  ];
  const racine = document.documentElement;
  const lire = () => {
    try {
      return localStorage.getItem(CLE);
    } catch (e) {
      return null;
    }
  };
  const systeme = () => (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair");
  const actuel = () => racine.getAttribute("data-theme") || systeme();
  const enregistre = lire();
  if (THEMES.some((t) => t.id === enregistre)) racine.setAttribute("data-theme", enregistre);
  // Grand bandeau photo sur l’Accueil seulement (évite un affichage intermédiaire au chargement).
  if (!location.hash || location.hash === "#accueil") racine.classList.add("page-accueil");

  function majBouton() {
    const b = document.getElementById("btn-theme");
    if (!b) return;
    const t = THEMES.find((x) => x.id === actuel()) || THEMES[0];
    const suivant = THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];
    b.textContent = t.icone + " " + t.libelle;
    b.title = "Affichage " + t.libelle.toLowerCase() + " — cliquer pour passer à l’affichage " + suivant.libelle.toLowerCase();
    b.setAttribute("aria-label", "Thème d’affichage : " + t.libelle + ". Passer au thème " + suivant.libelle);
  }
  function choisir(id) {
    racine.setAttribute("data-theme", id);
    try {
      localStorage.setItem(CLE, id);
    } catch (e) {
      /* stockage indisponible : le choix vaut pour cette session */
    }
    majBouton();
  }
  document.addEventListener("DOMContentLoaded", () => {
    const b = document.getElementById("btn-theme");
    if (!b) return;
    b.addEventListener("click", () => {
      const i = THEMES.findIndex((x) => x.id === actuel());
      choisir(THEMES[(i + 1) % THEMES.length].id);
    });
    if (window.matchMedia) matchMedia("(prefers-color-scheme: dark)").addEventListener("change", majBouton);
    majBouton();
  });
  window.ThemeAffichage = { choisir, actuel, THEMES };
})();
