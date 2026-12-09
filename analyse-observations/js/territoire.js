"use strict";
/* =========================================================================
 * Territoire du projet : liens préparés vers les sites publics (cartes,
 * cadastre, urbanisme, risques, autorité environnementale, données publiques).
 * Le kit n'interroge aucun de ces sites : seul le clic du commissaire
 * enquêteur les ouvre, avec la commune ou les coordonnées qu'il a saisies.
 * Adresses vérifiées le 09/12/2026 (le Géoportail est devenu cartes.gouv.fr).
 * ========================================================================= */
(function () {
  const $ = (id) => document.getElementById(id);
  const CLE = "iales.territoire";
  let pret = false;

  /** « 43.1565, 2.0412 » ou « 43,1565 2,0412 » → { lat, lon } (France métropolitaine et outre-mer). */
  function lireCoordonnees(t) {
    const n = String(t || "")
      .replace(/(\d),(\d)/g, "$1.$2")
      .match(/-?\d+(?:\.\d+)?/g);
    if (!n || n.length < 2) return null;
    const lat = Number(n[0]);
    const lon = Number(n[1]);
    if (!(lat >= -60 && lat <= 60 && lon >= -180 && lon <= 180)) return null;
    return { lat, lon };
  }

  const SITES = [
    {
      titre: "Carte et parcelles cadastrales",
      site: "cartes.gouv.fr (IGN)",
      texte: "Photographie aérienne et parcelles, centrées sur le site si vous avez saisi ses coordonnées.",
      url: (c, p) =>
        "https://cartes.gouv.fr/explorer-les-cartes/?" +
        (p ? "c=" + p.lon + "%2C" + p.lat + "&z=16&" : "") +
        "l=ORTHOIMAGERY.ORTHOPHOTOS%24GEOPORTAIL%3AOGC%3AWMTS%281%3B1%3B1%3B0%29%2CCADASTRALPARCELS.PARCELLAIRE_EXPRESS%24GEOPORTAIL%3AOGC%3AWMTS%282%3B1%3B1%3B0%29&permalink=yes"
    },
    {
      titre: "Urbanisme : PLU, PLUi, servitudes",
      site: "Géoportail de l’urbanisme",
      texte: "Zonage et règlement applicables, servitudes d’utilité publique, centrés sur le site si possible.",
      url: (c, p) => "https://www.geoportail-urbanisme.gouv.fr/map/" + (p ? "#tile=1&lon=" + p.lon + "&lat=" + p.lat + "&zoom=15" : "")
    },
    {
      titre: "Projets soumis à étude d’impact",
      site: "projets-environnement.gouv.fr",
      texte: "Études d’impact et avis de l’autorité environnementale des projets de la commune (et des projets voisins, pour les effets cumulés).",
      besoinCommune: true,
      url: (c) => "https://www.projets-environnement.gouv.fr/explore/dataset/projets-environnement-diffusion/table/?q=" + encodeURIComponent(c)
    },
    {
      titre: "Avis de l’autorité environnementale",
      site: "MRAe",
      texte: "Avis rendus par la mission régionale d’autorité environnementale : choisissez votre région, puis cherchez le projet.",
      url: () => "https://www.mrae.developpement-durable.gouv.fr/"
    },
    {
      titre: "Risques naturels et technologiques",
      site: "Géorisques",
      texte: "Inondation, retrait-gonflement des argiles, installations classées, sites et sols pollués : saisissez la commune sur le site.",
      url: () => "https://www.georisques.gouv.fr/"
    },
    {
      titre: "Plan cadastral officiel",
      site: "cadastre.gouv.fr",
      texte: "Consultation et impression des feuilles cadastrales (recherche par commune, section, numéro).",
      url: () => "https://www.cadastre.gouv.fr/scpc/accueil.do"
    },
    {
      titre: "Données publiques",
      site: "data.gouv.fr",
      texte: "Jeux de données publiés sur la commune (environnement, eau, agriculture, énergie…).",
      besoinCommune: true,
      url: (c) => "https://www.data.gouv.fr/datasets/search?q=" + encodeURIComponent(c)
    }
  ];

  function lireReglage() {
    try {
      return JSON.parse(localStorage.getItem(CLE) || "{}");
    } catch (e) {
      return {};
    }
  }
  function rendre() {
    const commune = $("ter-commune").value.trim();
    const brut = $("ter-coordonnees").value.trim();
    const pos = lireCoordonnees(brut);
    try {
      localStorage.setItem(CLE, JSON.stringify({ commune, coordonnees: brut }));
    } catch (e) {
      /* réglage non conservé */
    }
    $("ter-etat").textContent = brut && !pos ? "Coordonnées non reconnues : saisissez « latitude, longitude » en degrés décimaux (ex. 43.1565, 2.0412)." : "";
    $("ter-etat").className = "retour " + (brut && !pos ? "retour-erreur" : "");
    const zone = $("ter-liens");
    zone.textContent = "";
    for (const s of SITES) {
      const carte = document.createElement("section");
      carte.className = "carte ter-carte";
      const h = document.createElement("h3");
      h.textContent = s.titre;
      const site = document.createElement("p");
      site.className = "ter-site";
      site.textContent = s.site;
      const p = document.createElement("p");
      p.textContent = s.texte;
      const a = document.createElement("a");
      a.className = "bouton-lien";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      const manque = s.besoinCommune && !commune;
      a.href = manque ? s.url("") : s.url(commune, pos);
      a.textContent = manque ? "Ouvrir (saisissez la commune pour chercher) ↗" : "Ouvrir ↗";
      carte.append(h, site, p, a);
      zone.appendChild(carte);
    }
  }

  function afficher() {
    if (!pret) {
      pret = true;
      const r = lireReglage();
      let commune = r.commune || "";
      // Commune proposée d’après l’objet de l’enquête (« … (Aude) » ne suffit pas : on laisse vide sinon).
      if (!commune) {
        const st = document.querySelector(".entete .sous-titre");
        const m = st && st.textContent.match(/,\s*([A-ZÉÈ][\wÀ-ÿ'’-]+(?:-[\wÀ-ÿ'’]+)*)\s*\(/);
        if (m) commune = m[1];
      }
      $("ter-commune").value = commune;
      $("ter-coordonnees").value = r.coordonnees || "";
      $("ter-commune").addEventListener("input", rendre);
      $("ter-coordonnees").addEventListener("input", rendre);
    }
    rendre();
  }

  window.Territoire = { afficher, _test: { lireCoordonnees } };
})();
