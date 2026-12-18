"use strict";
/* =========================================================================
 * Rapport de synthèse des observations du public
 *
 * Produit un document HTML autonome (aucune ressource externe, aucun script),
 * mis en page pour l'impression A4 et l'enregistrement en PDF : page de garde,
 * note méthodologique, statistiques de participation, graphiques (SVG),
 * analyse thématique, projet de procès-verbal de synthèse, annexes exhaustives
 * et traçabilité. Fonction pure : testable sous Node.js.
 *
 * Les textes utilisés sont exclusivement la version traitée (anonymisée ou
 * pseudonymisée) des contributions ; jamais l'original nominatif.
 * ========================================================================= */
(function (racine, fabrique) {
  const m = fabrique();
  if (typeof module !== "undefined" && module.exports) module.exports = m;
  else racine.RapportSynthese = m;
})(typeof self !== "undefined" ? self : this, function () {
  const POSITIONS = [
    { cle: "favorable", libelle: "Favorable", couleur: "#2F7D5A" },
    { cle: "défavorable", libelle: "Défavorable", couleur: "#B5413B" },
    { cle: "réservé", libelle: "Réservé / avec réserves", couleur: "#C58A1C" },
    { cle: "non exprimée", libelle: "Non exprimée", couleur: "#8792A2" },
    { cle: "non analysée", libelle: "Non encore analysée", couleur: "#D5DAE1" }
  ];
  const COULEUR_POSITION = Object.fromEntries(POSITIONS.map((p) => [p.cle, p.couleur]));
  const BLEU = "#1F3A5F";
  const BLEUS = ["#1F3A5F", "#3B6A9E", "#7FA3C9", "#B9CCE2", "#5B7C99", "#A3B5C7"];

  /* ------------------------------------------------------------------ utilitaires */
  const esc = (v) =>
    String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fr = (n) => Number(n).toLocaleString("fr-FR");
  const pct = (n, total) => (total ? (Math.round((1000 * n) / total) / 10).toLocaleString("fr-FR", { minimumFractionDigits: 1 }) + " %" : "—");
  const apos = (t) => String(t || "").replace(/[’ʼ`]/g, "'");
  const echapperRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const normaliserQuestion = (q) => apos(q).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  /** Clé stable d'une question (empreinte FNV-1a du texte normalisé) : sert à mémoriser le choix du
      commissaire enquêteur sans conserver le texte. Préfixe « P » pour les questions prioritaires. */
  function cleQuestion(texte, prioritaire) {
    let h = 0x811c9dc5;
    const s = normaliserQuestion(texte);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return (prioritaire ? "P" : "Q") + h.toString(36);
  }
  const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

  function dateISO(texte) {
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(texte || ""));
    if (!m) return "";
    return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  }
  function dateLongue(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    return m ? Number(m[3]) + (m[3] === "01" ? "er" : "") + " " + MOIS[Number(m[2]) - 1] + " " + m[1] : "";
  }
  const dateCourte = (iso) => (iso ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "—");
  /** Date saisie (AAAA-MM-JJ ou JJ/MM/AAAA) → AAAA-MM-JJ, ou "" si invalide. */
  /** « Tribunal administratif de Nîmes » ou « Nîmes » : on ne garde que le nom de la ville (le texte ajoute « Tribunal administratif de »). */
  function nomTA(v) {
    return String(v || "").replace(/^\s*(?:le\s+)?tribunal\s+administratif\s*(?:de\s+|d[’']\s*)?/i, "").trim();
  }
  /** « de Nîmes », « d’Orléans ». */
  function deTA(v) {
    const n = nomTA(v);
    return (/^[aeiouyàâéèêëîïôöûü]/i.test(n) ? "d’" : "de ") + n;
  }
  function dateSaisie(v) {
    const t = String(v || "").trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.test(t) ? t : dateISO(t);
    if (!iso) return "";
    const d = new Date(iso + "T12:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === iso ? iso : "";
  }
  const ajouterJours = (iso, n) => {
    const d = new Date(iso + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const ecartJours = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 86400000);
  function joursEntre(debut, fin) {
    const jours = [];
    const d = new Date(debut + "T12:00:00Z");
    const f = new Date(fin + "T12:00:00Z");
    for (let i = 0; d <= f && i < 400; i++) {
      jours.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return jours;
  }

  /** Canal de dépôt d'une contribution (libellé normalisé). */
  function canalDe(e) {
    if (e.type === "orale") return "Permanence (déposition orale)";
    const l = apos(e.lieu || "").toLowerCase();
    if (/mail|courriel/.test(l)) return "Courrier électronique";
    if (/électronique|electronique|dématérialis|dematerialis|en ligne|internet/.test(l)) return "Registre électronique";
    if (/papier|registre/.test(l)) return "Registre papier";
    if (/courrier|postal|lettre/.test(l)) return "Courrier postal";
    return "Contribution écrite (autre)";
  }

  /** Thèmes (grille de mots-clés reproductible) présents dans une contribution. */
  function preparerThemes(themes) {
    return (themes || []).map(([nom, mots]) => ({
      nom,
      mots,
      motifs: mots.map((m) => new RegExp("(?<![\\p{L}\\p{N}])" + echapperRegex(apos(m).toLowerCase()), "u"))
    }));
  }
  function themesDe(e, grille) {
    const t = apos((e.objet || "") + "\n" + (e.contexte || "") + "\n" + (e.texte || "")).toLowerCase();
    return grille.filter((g) => g.motifs.some((m) => m.test(t))).map((g) => g.nom);
  }

  /* ------------------------------------------------------------------ statistiques */
  function calculer(d) {
    const grille = preparerThemes(d.themes);
    const analyses = d.analyses || {};
    const lignes = (d.entrees || []).map((e, i) => {
      const a = analyses[e.id] || null;
      return {
        rang: i + 1,
        e,
        a,
        date: dateISO(e.date),
        canal: canalDe(e),
        position: a ? a.position || "non exprimée" : "non analysée",
        themes: themesDe(e, grille)
      };
    });
    const total = lignes.length;
    const analysees = lignes.filter((l) => l.a).length;
    const compter = (cle) => {
      const m = new Map();
      for (const l of lignes) m.set(cle(l), (m.get(cle(l)) || 0) + 1);
      return m;
    };
    const parCanal = [...compter((l) => l.canal).entries()].sort((a, b) => b[1] - a[1]);
    const parPosition = POSITIONS.map((p) => ({ ...p, n: lignes.filter((l) => l.position === p.cle).length })).filter(
      (p) => p.n > 0 || p.cle !== "non analysée"
    );
    const dates = lignes.map((l) => l.date).filter(Boolean).sort();
    const inf = d.infos || {};
    const periode = String(inf.periode || "").match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || [];
    const debut = dateSaisie(inf.dateDebut) || (periode[0] && dateISO(periode[0])) || dates[0] || "";
    const fin = dateSaisie(inf.dateFin) || (periode[1] && dateISO(periode[1])) || dates[dates.length - 1] || "";
    const parJour = compter((l) => l.date);
    // Permanences : dépositions orales regroupées par date.
    const permanences = new Map();
    for (const l of lignes.filter((x) => x.e.type === "orale")) {
      const cle = l.date || "date inconnue";
      const p = permanences.get(cle) || { date: l.date, libelle: String(l.e.permanence || "").replace(/^\s*\d+\)\s*/, "").replace(/\s*:\s*$/, ""), n: 0, refs: [] };
      p.n += 1;
      p.refs.push(l.e.id);
      permanences.set(cle, p);
    }
    const themes = grille
      .map((g) => {
        const concernees = lignes.filter((l) => l.themes.includes(g.nom));
        const positions = Object.fromEntries(POSITIONS.map((p) => [p.cle, concernees.filter((l) => l.position === p.cle).length]));
        return { nom: g.nom, mots: g.mots, n: concernees.length, lignes: concernees, positions };
      })
      .sort((a, b) => b.n - a.n);
    const sansTheme = lignes.filter((l) => !l.themes.length);
    const modeles = [...new Set(lignes.map((l) => l.a && l.a.modele).filter(Boolean))];
    const datesAnalyse = lignes
      .map((l) => (l.a ? dateISO(l.a.date) || (/^\d{4}-\d{2}-\d{2}/.test(String(l.a.date || "")) ? String(l.a.date).slice(0, 10) : "") : ""))
      .filter(Boolean)
      .sort();
    return { lignes, total, analysees, parCanal, parPosition, debut, fin, parJour, permanences: [...permanences.values()].sort((a, b) => (a.date > b.date ? 1 : -1)), themes, sansTheme, modeles, datesAnalyse };
  }

  /** Questions issues des analyses : dédoublonnées, regroupées par thème principal. */
  function regrouperQuestions(s) {
    const vues = new Map();
    for (const l of s.lignes) {
      if (!l.a) continue;
      for (const q of l.a.questions || []) {
        const cle = normaliserQuestion(q);
        if (!cle) continue;
        const v = vues.get(cle) || { texte: String(q).trim(), refs: [], theme: l.themes[0] || "Autres sujets" };
        if (!v.refs.includes(l.e.id)) v.refs.push(l.e.id);
        vues.set(cle, v);
      }
    }
    const ordre = s.themes.map((t) => t.nom).concat(["Autres sujets"]);
    return [...vues.values()].sort((a, b) => ordre.indexOf(a.theme) - ordre.indexOf(b.theme) || b.refs.length - a.refs.length);
  }
  function regrouperListe(s, champ) {
    const vues = new Map();
    for (const l of s.lignes) {
      if (!l.a) continue;
      for (const x of l.a[champ] || []) {
        const cle = normaliserQuestion(x);
        if (!cle) continue;
        const v = vues.get(cle) || { texte: String(x).trim(), refs: [] };
        if (!v.refs.includes(l.e.id)) v.refs.push(l.e.id);
        vues.set(cle, v);
      }
    }
    return [...vues.values()].sort((a, b) => b.refs.length - a.refs.length);
  }

  /* ------------------------------------------------------------------ références compactes */
  /**
   * Liste de références → plages lisibles, dans l'ordre du registre :
   * ["O1","O2","O3","O5","C1b","E7","E8"] → ["O1 à O3", "O5", "C1b", "E7", "E8"].
   * Seules les références « lettre(s) + nombre » consécutives sont regroupées (3 au moins).
   */
  function plages(ids, rangs) {
    const ordre = (id) => (rangs && rangs.has(id) ? rangs.get(id) : Infinity);
    const tries = [...new Set(ids)].sort((a, b) => ordre(a) - ordre(b));
    const res = [];
    let suite = [];
    const vider = () => {
      if (suite.length >= 3) res.push(suite[0].id + " à " + suite[suite.length - 1].id);
      else res.push(...suite.map((x) => x.id));
      suite = [];
    };
    for (const id of tries) {
      const m = /^([A-Za-z]+)(\d+)$/.exec(id);
      const x = m ? { id, p: m[1], n: Number(m[2]) } : null;
      const der = suite[suite.length - 1];
      if (x && der && der.p === x.p && x.n === der.n + 1) suite.push(x);
      else {
        vider();
        if (x) suite.push(x);
        else res.push(id);
      }
    }
    vider();
    return res;
  }

  /* ------------------------------------------------------------------ fiche de l'enquête */
  /** Champs de la fiche « Références de l'enquête » (formulaire, contrôles, rapport). */
  const CHAMPS = [
    { groupe: "L’enquête", cle: "objet", libelle: "Objet de l’enquête", type: "zone", requis: true },
    { groupe: "L’enquête", cle: "nature", libelle: "Nature de l’enquête", aide: "Ex. : enquête publique environnementale (art. L.123-2 du code de l’environnement)", recommande: true },
    { groupe: "L’enquête", cle: "evaluationEnv", libelle: "Projet soumis à évaluation environnementale", type: "choix", choix: ["", "oui", "non"], recommande: true },
    { groupe: "L’enquête", cle: "communes", libelle: "Commune(s) concernée(s)", recommande: true },
    { groupe: "L’enquête", cle: "siege", libelle: "Siège de l’enquête", aide: "Ex. : mairie de …", recommande: true },
    { groupe: "L’enquête", cle: "dateDebut", libelle: "Ouverture de l’enquête", type: "date", requis: true },
    { groupe: "L’enquête", cle: "dateFin", libelle: "Clôture de l’enquête", type: "date", requis: true },
    { groupe: "L’enquête", cle: "permanences", libelle: "Permanences (lieux, dates, horaires)", type: "zone", recommande: true },
    { groupe: "L’enquête", cle: "reunionsPubliques", libelle: "Réunion(s) publique(s)", type: "zone", aide: "Date, heure et lieu de chaque réunion publique d’information et d’échange (art. R.123-17) ; laisser vide s’il n’y en a pas" },
    { groupe: "L’enquête", cle: "modalites", libelle: "Autres modalités de dépôt des observations", type: "zone", aide: "Registre papier, registre électronique (adresse), courriel, courrier postal…" },
    { groupe: "Autorité organisatrice et responsable du projet", cle: "autorite", libelle: "Autorité organisatrice", aide: "Ex. : Préfecture de l’Aude", requis: true },
    { groupe: "Autorité organisatrice et responsable du projet", cle: "arreteNumero", libelle: "N° de l’arrêté d’ouverture", recommande: true },
    { groupe: "Autorité organisatrice et responsable du projet", cle: "arreteDate", libelle: "Date de l’arrêté d’ouverture", type: "date", requis: true },
    { groupe: "Autorité organisatrice et responsable du projet", cle: "maitreOuvrage", libelle: "Maître d’ouvrage / responsable du projet", requis: true },
    { groupe: "Désignation par le tribunal administratif", cle: "tribunal", libelle: "Tribunal administratif de", aide: "Ex. : Montpellier", requis: true },
    { groupe: "Désignation par le tribunal administratif", cle: "decisionNumero", libelle: "N° de la décision de désignation", aide: "Ex. : E24000123/34", requis: true },
    { groupe: "Désignation par le tribunal administratif", cle: "decisionDate", libelle: "Date de la décision", type: "date", requis: true },
    { groupe: "Déroulement de l’enquête", cle: "publicite", libelle: "Publicité de l’enquête", type: "zone", aide: "Avis dans la presse (journaux, dates), affichage en mairie et sur le site (certificat d’affichage), site internet…" },
    { groupe: "Déroulement de l’enquête", cle: "registres", libelle: "Registres d’enquête papier", type: "zone", aide: "Nombre de registres et lieux de consultation (ex. : 1 registre en mairie de …)" },
    { groupe: "Déroulement de l’enquête", cle: "registreElectronique", libelle: "Registre dématérialisé", aide: "Adresse du registre électronique ou adresse de courriel dédiée" },
    { groupe: "Déroulement de l’enquête", cle: "nbPermanences", libelle: "Nombre de permanences tenues", aide: "Ex. : 3" },
    { groupe: "Déroulement de l’enquête", cle: "frequentation", libelle: "Fréquentation", type: "zone", aide: "Personnes reçues aux permanences sans déposer d’observation, visites et téléchargements du dossier en ligne…" },
    { groupe: "Déroulement de l’enquête", cle: "clotureRegistres", libelle: "Clôture des registres", aide: "Ex. : registres clos et signés par le commissaire enquêteur le 11/12/2024 à 17 h" },
    { groupe: "Commissaire enquêteur", cle: "civilite", libelle: "Civilité", type: "choix", choix: ["", "Madame", "Monsieur"], recommande: true },
    { groupe: "Commissaire enquêteur", cle: "commissaire", libelle: "Prénom et nom", requis: true },
    { groupe: "Commissaire enquêteur", cle: "qualite", libelle: "Qualité / profession", aide: "Ex. : ingénieur territorial honoraire", recommande: true },
    { groupe: "Commissaire enquêteur", cle: "adresse", libelle: "Adresse postale", type: "zone" },
    { groupe: "Commissaire enquêteur", cle: "telephone", libelle: "Téléphone", type: "tel" },
    { groupe: "Commissaire enquêteur", cle: "courriel", libelle: "Courriel", type: "courriel" },
    { groupe: "Commissaire enquêteur", cle: "coordonneesCouverture", libelle: "Faire figurer ces coordonnées sur la page de garde", type: "case" },
    { groupe: "Rapport", cle: "cadreJuridique", libelle: "Cadre juridique" },
    { groupe: "Rapport", cle: "lieuRapport", libelle: "Fait à", requis: true },
    { groupe: "Rapport", cle: "dateRapport", libelle: "Date du rapport", type: "date", requis: true }
  ];
  const LIBELLE = Object.fromEntries(CHAMPS.map((c) => [c.cle, c.libelle]));
  const CADRE_DEFAUT = "Code de l’environnement, articles L.123-1 et suivants et R.123-1 et suivants";
  const vide = (v) => !(v && String(v).trim());

  /** Libellés composés à partir de la fiche (avec repli sur les anciens champs libres). */
  function textesInfos(inf) {
    const dd = dateSaisie(inf.dateDebut);
    const df = dateSaisie(inf.dateFin);
    const da = dateSaisie(inf.arreteDate);
    const ddec = dateSaisie(inf.decisionDate);
    const periode = dd && df ? "du " + dateLongue(dd) + " au " + dateLongue(df) + " inclus" : inf.periode || "";
    const arrete = !vide(inf.arreteNumero) || da ? "Arrêté" + (vide(inf.arreteNumero) ? "" : " n° " + inf.arreteNumero.trim()) + (da ? " du " + dateLongue(da) : "") : inf.arrete || "";
    const designation =
      !vide(inf.decisionNumero) || ddec || !vide(nomTA(inf.tribunal))
        ? "Décision" + (vide(inf.decisionNumero) ? "" : " n° " + inf.decisionNumero.trim()) + (ddec ? " du " + dateLongue(ddec) : "") + " du président du tribunal administratif" + (vide(nomTA(inf.tribunal)) ? "" : " " + deTA(inf.tribunal))
        : inf.designation || "";
    const ce = [inf.civilite, inf.commissaire].filter((x) => !vide(x)).join(" ").trim();
    const coordonnees = [inf.adresse, inf.telephone && "Tél. " + inf.telephone, inf.courriel].filter((x) => !vide(x)).map((x) => String(x).trim());
    return { periode, arrete, designation, ce, coordonnees, permanences: inf.permanences || inf.lieux || "", dateRapport: dateSaisie(inf.dateRapport) ? dateLongue(dateSaisie(inf.dateRapport)) : inf.dateRapport || "" };
  }

  /**
   * Contrôle de la fiche de l'enquête avant communication du rapport.
   * Renvoie [{ niveau: "erreur" | "alerte" | "info" | "ok", champ, message }].
   * Repères : code de l'environnement, art. L.123-9 (durée), L.123-10 et R.123-11 (avis d'enquête
   * 15 jours avant l'ouverture), R.123-18 (procès-verbal de synthèse sous 8 jours, réponse sous 15 jours),
   * L.123-15 (rapport et conclusions sous 30 jours).
   */
  function controler(inf, s) {
    inf = inf || {};
    const r = [];
    const add = (niveau, champ, message) => r.push({ niveau, champ, message });
    for (const c of CHAMPS) {
      if (c.type === "case") continue;
      const v = inf[c.cle];
      if (c.type === "date" && !vide(v) && !dateSaisie(v)) add("erreur", c.cle, c.libelle + " : date invalide.");
      else if (vide(v) && c.requis) add("erreur", c.cle, c.libelle + " : à renseigner.");
      else if (vide(v) && c.recommande) add("alerte", c.cle, c.libelle + " : non renseigné(e) (recommandé).");
    }
    const num = String(inf.decisionNumero || "").replace(/\s+/g, "");
    if (num && !/^E\d{8}\/\d{2,3}$/i.test(num)) add("alerte", "decisionNumero", "N° de décision « " + inf.decisionNumero.trim() + " » : format habituel E + 8 chiffres / n° de juridiction (ex. E24000123/34).");
    if (!vide(inf.courriel) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(inf.courriel.trim())) add("alerte", "courriel", "Courriel du commissaire enquêteur : format invalide.");
    if (!vide(inf.telephone) && !/^(\+33|0033|0)[1-9]\d{8}$/.test(inf.telephone.replace(/[\s.\-()]/g, ""))) add("alerte", "telephone", "Téléphone : format inattendu (10 chiffres ou +33…).");
    if (inf.coordonneesCouverture && vide(inf.adresse) && vide(inf.telephone) && vide(inf.courriel)) add("alerte", "adresse", "Coordonnées demandées sur la page de garde, mais aucune n’est renseignée.");

    const dd = dateSaisie(inf.dateDebut), df = dateSaisie(inf.dateFin), da = dateSaisie(inf.arreteDate), ddec = dateSaisie(inf.decisionDate), dr = dateSaisie(inf.dateRapport);
    if (ddec && da && ddec > da) add("alerte", "decisionDate", "La décision de désignation (" + dateCourte(ddec) + ") est postérieure à l’arrêté d’ouverture (" + dateCourte(da) + ") : l’arrêté est normalement pris après la désignation et la concertation avec le commissaire enquêteur (R.123-9).");
    if (da && dd) {
      if (da >= dd) add("erreur", "arreteDate", "L’arrêté d’ouverture (" + dateCourte(da) + ") doit précéder l’ouverture de l’enquête (" + dateCourte(dd) + ").");
      else if (ecartJours(da, dd) < 15) add("alerte", "arreteDate", "Seulement " + ecartJours(da, dd) + " jours entre l’arrêté et l’ouverture : l’avis d’enquête doit être publié et affiché 15 jours au moins avant l’ouverture (L.123-10, R.123-11).");
      else add("ok", "arreteDate", "Arrêté pris " + ecartJours(da, dd) + " jours avant l’ouverture.");
    }
    if (dd && df) {
      if (df <= dd) add("erreur", "dateFin", "La clôture (" + dateCourte(df) + ") doit être postérieure à l’ouverture (" + dateCourte(dd) + ").");
      else {
        const duree = ecartJours(dd, df) + 1;
        if (duree < 15) add("erreur", "dateFin", "Durée de " + duree + " jours : inférieure au minimum de 15 jours (L.123-9).");
        else if (duree < 30 && inf.evaluationEnv === "oui") add("erreur", "dateFin", "Durée de " + duree + " jours : un projet soumis à évaluation environnementale requiert 30 jours au moins (L.123-9).");
        else if (duree < 30 && inf.evaluationEnv !== "non") add("alerte", "evaluationEnv", "Durée de " + duree + " jours : admise seulement si le projet n’est pas soumis à évaluation environnementale (L.123-9) — précisez-le.");
        else if (duree > 61) add("alerte", "dateFin", "Durée de " + duree + " jours : supérieure à deux mois, vérifiez la prolongation éventuelle.");
        else add("ok", "dateFin", "Durée de l’enquête : " + duree + " jours consécutifs.");
        add("info", "dateFin", "Procès-verbal de synthèse à remettre au responsable du projet au plus tard le " + dateCourte(ajouterJours(df, 8)) + " (8 jours après la clôture), mémoire en réponse attendu sous 15 jours (R.123-18).");
      }
    }
    if (df && dr) {
      if (dr < df) add("erreur", "dateRapport", "La date du rapport (" + dateCourte(dr) + ") précède la clôture de l’enquête.");
      else if (ecartJours(df, dr) > 30) add("alerte", "dateRapport", "Rapport daté " + ecartJours(df, dr) + " jours après la clôture : le délai est de 30 jours (L.123-15), soit le " + dateCourte(ajouterJours(df, 30)) + " — un report doit avoir été accordé par l’autorité organisatrice.");
      else add("ok", "dateRapport", "Rapport dans le délai de 30 jours suivant la clôture (au plus tard le " + dateCourte(ajouterJours(df, 30)) + ").");
    }
    if (s && s.lignes) {
      const rangs = new Map(s.lignes.map((l) => [l.e.id, l.rang]));
      if (dd && df) {
        const hors = s.lignes.filter((l) => l.date && (l.date < dd || l.date > df)).map((l) => l.e.id);
        if (hors.length) add("alerte", "dateDebut", hors.length + " contribution(s) datée(s) hors de la période d’enquête : " + plages(hors, rangs).join(", ") + ". Vérifiez leur recevabilité ou les dates saisies.");
        else add("ok", "dateDebut", "Toutes les contributions datées s’inscrivent dans la période d’enquête.");
      }
      const sansDate = s.lignes.filter((l) => !l.date).map((l) => l.e.id);
      if (sansDate.length) add("info", "dateDebut", sansDate.length + " contribution(s) sans date exploitable : " + plages(sansDate, rangs).join(", ") + ".");
      if (s.analysees < s.total) add("alerte", null, "Dépouillement partiel : " + s.analysees + " contributions analysées sur " + s.total + " (onglet 2 « Dépouiller »).");
      else if (s.total) add("ok", null, "Dépouillement complet : " + s.total + " contributions analysées.");
    }
    return r;
  }

  /* ------------------------------------------------------------------ graphiques SVG */
  const POLICE = 'font-family="Arial, Helvetica, sans-serif"';

  function svgBarres(items, opts) {
    const o = Object.assign({ largeur: 680, hauteurBarre: 22, ecart: 9, gauche: 250, total: null, couleur: BLEU }, opts);
    const total = o.total || items.reduce((t, i) => t + i.valeur, 0);
    const max = Math.max(1, ...items.map((i) => i.valeur));
    const zone = o.largeur - o.gauche - 110;
    const h = items.length * (o.hauteurBarre + o.ecart) + 10;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${o.largeur} ${h}" width="100%" role="img" aria-label="${esc(o.titre || "")}" ${POLICE}>`;
    items.forEach((it, i) => {
      const y = 5 + i * (o.hauteurBarre + o.ecart);
      const w = Math.max(it.valeur ? 2 : 0, (zone * it.valeur) / max);
      const libelle = it.libelle.length > 40 ? it.libelle.slice(0, 39) + "…" : it.libelle;
      s += `<text x="${o.gauche - 10}" y="${y + o.hauteurBarre / 2 + 4}" font-size="12" fill="#1F2937" text-anchor="end">${esc(libelle)}</text>`;
      s += `<rect x="${o.gauche}" y="${y}" width="${zone}" height="${o.hauteurBarre}" fill="#F1F4F8"/>`;
      s += `<rect x="${o.gauche}" y="${y}" width="${w.toFixed(1)}" height="${o.hauteurBarre}" fill="${it.couleur || o.couleur}"/>`;
      s += `<text x="${o.gauche + zone + 8}" y="${y + o.hauteurBarre / 2 + 4}" font-size="12" fill="#1F2937"><tspan font-weight="700">${fr(it.valeur)}</tspan>  (${pct(it.valeur, total)})</text>`;
    });
    return s + "</svg>";
  }

  function svgAnneau(items, centre, sousCentre) {
    const total = items.reduce((t, i) => t + i.valeur, 0) || 1;
    const cx = 120, cy = 120, r = 95, ep = 38;
    let angle = -Math.PI / 2;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 240" width="100%" role="img" aria-label="Répartition" ${POLICE}>`;
    for (const it of items) {
      if (!it.valeur) continue;
      const a = (2 * Math.PI * it.valeur) / total;
      if (it.valeur === total) {
        s += `<circle cx="${cx}" cy="${cy}" r="${r - ep / 2}" fill="none" stroke="${it.couleur}" stroke-width="${ep}"/>`;
      } else {
        const p = (t, rr) => [cx + rr * Math.cos(t), cy + rr * Math.sin(t)].map((v) => v.toFixed(2)).join(" ");
        const grand = a > Math.PI ? 1 : 0;
        s += `<path d="M ${p(angle, r)} A ${r} ${r} 0 ${grand} 1 ${p(angle + a, r)} L ${p(angle + a, r - ep)} A ${r - ep} ${r - ep} 0 ${grand} 0 ${p(angle, r - ep)} Z" fill="${it.couleur}" stroke="#fff" stroke-width="1.5"/>`;
      }
      angle += a;
    }
    s += `<text x="${cx}" y="${cy + 2}" font-size="28" font-weight="700" fill="${BLEU}" text-anchor="middle">${esc(centre)}</text>`;
    s += `<text x="${cx}" y="${cy + 22}" font-size="11" fill="#4B5563" text-anchor="middle">${esc(sousCentre)}</text>`;
    items.forEach((it, i) => {
      const y = 40 + i * 34;
      s += `<rect x="270" y="${y}" width="16" height="16" fill="${it.couleur}"/>`;
      s += `<text x="294" y="${y + 13}" font-size="13" fill="#1F2937">${esc(it.libelle)}</text>`;
      s += `<text x="550" y="${y + 13}" font-size="13" fill="#1F2937" text-anchor="end"><tspan font-weight="700">${fr(it.valeur)}</tspan>  ${pct(it.valeur, total)}</text>`;
    });
    return s + "</svg>";
  }

  /** Anneau compact (tableau de bord, demi-largeur) : légende à droite, texte lisible une fois réduit. */
  function svgAnneauCompact(items, centre, sousCentre) {
    const total = items.reduce((t, i) => t + i.valeur, 0) || 1;
    const cx = 92, cy = 96, r = 80, ep = 30;
    let angle = -Math.PI / 2;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 192" width="100%" role="img" aria-label="Répartition" ${POLICE}>`;
    for (const it of items) {
      if (!it.valeur) continue;
      const a = (2 * Math.PI * it.valeur) / total;
      if (it.valeur === total) s += `<circle cx="${cx}" cy="${cy}" r="${r - ep / 2}" fill="none" stroke="${it.couleur}" stroke-width="${ep}"/>`;
      else {
        const p = (t, rr) => [cx + rr * Math.cos(t), cy + rr * Math.sin(t)].map((v) => v.toFixed(2)).join(" ");
        const grand = a > Math.PI ? 1 : 0;
        s += `<path d="M ${p(angle, r)} A ${r} ${r} 0 ${grand} 1 ${p(angle + a, r)} L ${p(angle + a, r - ep)} A ${r - ep} ${r - ep} 0 ${grand} 0 ${p(angle, r - ep)} Z" fill="${it.couleur}" stroke="#fff" stroke-width="2"/>`;
      }
      angle += a;
    }
    s += `<text x="${cx}" y="${cy + 6}" font-size="30" font-weight="700" fill="${BLEU}" text-anchor="middle">${esc(centre)}</text>`;
    s += `<text x="${cx}" y="${cy + 26}" font-size="13" fill="#4B5563" text-anchor="middle">${esc(sousCentre)}</text>`;
    const visibles = items.filter((it) => it.valeur);
    const pasL = Math.min(34, 170 / Math.max(1, visibles.length));
    visibles.forEach((it, i) => {
      const y = 96 - (visibles.length * pasL) / 2 + i * pasL + 6;
      s += `<rect x="200" y="${y.toFixed(1)}" width="14" height="14" rx="3" fill="${it.couleur}"/>`;
      s += `<text x="222" y="${(y + 12).toFixed(1)}" font-size="14" fill="#1F2937">${esc(it.libelle.length > 17 ? it.libelle.slice(0, 16) + "…" : it.libelle)}</text>`;
      s += `<text x="398" y="${(y + 12).toFixed(1)}" font-size="14" fill="#1F2937" text-anchor="end"><tspan font-weight="700">${fr(it.valeur)}</tspan> · ${pct(it.valeur, total)}</text>`;
    });
    return s + "</svg>";
  }
  /** Barres horizontales compactes (tableau de bord, demi-largeur). */
  function svgBarresCompact(items, couleur) {
    const L = 400, hb = 17, ec = 8, g = 150, zone = L - g - 52;
    const max = Math.max(1, ...items.map((i) => i.valeur));
    const H = items.length * (hb + ec) + 6;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" width="100%" role="img" aria-label="Classement" ${POLICE}>`;
    items.forEach((it, i) => {
      const y = 3 + i * (hb + ec);
      const w = Math.max(it.valeur ? 3 : 0, (zone * it.valeur) / max);
      const lib = it.libelle.length > 21 ? it.libelle.slice(0, 20) + "…" : it.libelle;
      s += `<text x="${g - 8}" y="${y + hb / 2 + 5}" font-size="13" fill="#1F2937" text-anchor="end">${esc(lib)}</text>`;
      s += `<rect x="${g}" y="${y}" width="${zone}" height="${hb}" rx="3" fill="#EEF2F7"/>`;
      s += `<rect x="${g}" y="${y}" width="${w.toFixed(1)}" height="${hb}" rx="3" fill="${it.couleur || couleur || BLEU}"/>`;
      s += `<text x="${g + zone + 6}" y="${y + hb / 2 + 5}" font-size="13" font-weight="700" fill="#1F2937">${fr(it.valeur)}</text>`;
    });
    return s + "</svg>";
  }

  function svgChronologie(s) {
    if (!s.debut || !s.fin) return "";
    const jours = joursEntre(s.debut, s.fin);
    if (!jours.length) return "";
    const datesPerm = new Set(s.permanences.map((p) => p.date));
    const L = 680, H = 230, g = 40, b = 46, haut = 20;
    const max = Math.max(1, ...jours.map((j) => s.parJour.get(j) || 0));
    const pas = (L - g - 10) / jours.length;
    const echelle = (H - b - haut) / max;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" width="100%" role="img" aria-label="Contributions par jour" ${POLICE}>`;
    const graduation = max <= 5 ? 1 : max <= 12 ? 2 : max <= 30 ? 5 : 10;
    for (let v = 0; v <= max; v += graduation) {
      const y = H - b - v * echelle;
      svg += `<line x1="${g}" x2="${L - 10}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#E5E9F0"/>`;
      svg += `<text x="${g - 6}" y="${(y + 4).toFixed(1)}" font-size="10" fill="#6B7280" text-anchor="end">${v}</text>`;
    }
    jours.forEach((j, i) => {
      const n = s.parJour.get(j) || 0;
      const x = g + i * pas;
      const perm = datesPerm.has(j);
      if (n) svg += `<rect x="${(x + pas * 0.12).toFixed(1)}" y="${(H - b - n * echelle).toFixed(1)}" width="${(pas * 0.76).toFixed(1)}" height="${(n * echelle).toFixed(1)}" fill="${perm ? "#C58A1C" : "#3B6A9E"}"/>`;
      if (n && (perm || n === max)) svg += `<text x="${(x + pas / 2).toFixed(1)}" y="${(H - b - n * echelle - 4).toFixed(1)}" font-size="10" fill="#1F2937" text-anchor="middle">${n}</text>`;
      const jourSemaine = new Date(j + "T12:00:00Z").getUTCDay();
      if (i === 0 || i === jours.length - 1 || jourSemaine === 1) {
        svg += `<line x1="${(x + pas / 2).toFixed(1)}" x2="${(x + pas / 2).toFixed(1)}" y1="${H - b}" y2="${H - b + 4}" stroke="#6B7280"/>`;
        svg += `<text x="${(x + pas / 2).toFixed(1)}" y="${H - b + 16}" font-size="10" fill="#374151" text-anchor="middle">${j.slice(8, 10)}/${j.slice(5, 7)}</text>`;
      }
    });
    svg += `<line x1="${g}" x2="${L - 10}" y1="${H - b}" y2="${H - b}" stroke="#374151"/>`;
    svg += `<rect x="${g}" y="${H - 14}" width="12" height="10" fill="#3B6A9E"/><text x="${g + 18}" y="${H - 5}" font-size="11" fill="#374151">Contributions écrites</text>`;
    svg += `<rect x="${g + 170}" y="${H - 14}" width="12" height="10" fill="#C58A1C"/><text x="${g + 188}" y="${H - 5}" font-size="11" fill="#374151">Jour de permanence (dépositions orales et écrites)</text>`;
    return svg + "</svg>";
  }

  function svgEmpile(categories) {
    const L = 680, hb = 24, ec = 12, gauche = 250;
    const zone = L - gauche - 60;
    const H = categories.length * (hb + ec) + 44;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${H}" width="100%" role="img" aria-label="Positions par catégorie" ${POLICE}>`;
    categories.forEach((c, i) => {
      const y = 6 + i * (hb + ec);
      const tot = POSITIONS.reduce((t, p) => t + (c.parts[p.cle] || 0), 0) || 1;
      const libelle = c.libelle.length > 40 ? c.libelle.slice(0, 39) + "…" : c.libelle;
      s += `<text x="${gauche - 10}" y="${y + hb / 2 + 4}" font-size="12" fill="#1F2937" text-anchor="end">${esc(libelle)}</text>`;
      let x = gauche;
      for (const p of POSITIONS) {
        const n = c.parts[p.cle] || 0;
        if (!n) continue;
        const w = (zone * n) / tot;
        s += `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${hb}" fill="${p.couleur}" stroke="#fff" stroke-width="1"/>`;
        if (w > 26) s += `<text x="${(x + w / 2).toFixed(1)}" y="${y + hb / 2 + 4}" font-size="11" fill="${p.cle === "non analysée" ? "#374151" : "#fff"}" text-anchor="middle" font-weight="700">${n}</text>`;
        x += w;
      }
      s += `<text x="${gauche + zone + 8}" y="${y + hb / 2 + 4}" font-size="12" fill="#1F2937">${fr(tot)}</text>`;
    });
    let lx = gauche;
    const ly = H - 18;
    for (const p of POSITIONS) {
      s += `<rect x="${lx}" y="${ly}" width="11" height="11" fill="${p.couleur}"/><text x="${lx + 15}" y="${ly + 10}" font-size="10.5" fill="#374151">${esc(p.libelle)}</text>`;
      lx += 15 + p.libelle.length * 5.6 + 14;
    }
    return s + "</svg>";
  }

  /* ------------------------------------------------------------------ fragments HTML */
  let compteurFigure = 0;
  let compteurTableau = 0;
  const figure = (svg, legende, source) =>
    svg
      ? `<figure class="figure">${svg}<figcaption><strong>Figure ${++compteurFigure}.</strong> ${esc(legende)}${source ? `<span class="source">Source : ${esc(source)}</span>` : ""}</figcaption></figure>`
      : "";
  const legendeTableau = (texte) => `<p class="legende-tableau"><strong>Tableau ${++compteurTableau}.</strong> ${esc(texte)}</p>`;
  const liste = (items) => (items && items.length ? "<ul>" + items.map((x) => `<li>${esc(x)}</li>`).join("") + "</ul>" : "<p class=\"vide\">—</p>");
  let rangsCourants = null;
  /** Cible des liens vers les fiches : "" (même document), nom du document annexe, ou null (pas de lien). */
  let lienCourant = null;
  const ancre = (id) => "c_" + String(id).replace(/\W/g, "_").slice(0, 36);
  const lierPlage = (x) => {
    if (lienCourant == null) return esc(x);
    const premier = x.split(" à ")[0];
    return `<a class="lien-fiche" href="${esc(lienCourant)}#${ancre(premier)}">${esc(x)}</a>`;
  };
  /** Références en plages compactes (« O1 à O13 »), limitées à `max` éléments affichés. */
  const refs = (r, max) => {
    const p = plages(r, rangsCourants);
    if (!max || p.length <= max) return p.map(lierPlage).join(", ");
    const montres = p.slice(0, max);
    const nMontres = r.filter((id) => montres.some((x) => x === id || (x.includes(" à ") && enPlage(id, x)))).length;
    return montres.map(lierPlage).join(", ") + ` <em>… et ${fr(r.length - nMontres)} autre${r.length - nMontres > 1 ? "s" : ""}</em>`;
  };
  function enPlage(id, plage) {
    const [a, b] = plage.split(" à ");
    const m = /^([A-Za-z]+)(\d+)$/.exec(id), ma = /^([A-Za-z]+)(\d+)$/.exec(a), mb = /^([A-Za-z]+)(\d+)$/.exec(b);
    return !!(m && ma && mb && m[1] === ma[1] && +m[2] >= +ma[2] && +m[2] <= +mb[2]);
  }
  function pastille(position) {
    const p = POSITIONS.find((x) => x.cle === position) || POSITIONS[3];
    return `<span class="pastille" style="background:${p.couleur};${p.cle === "non analysée" ? "color:#374151" : ""}">${esc(p.libelle)}</span>`;
  }
  function cellulesIntensite(n, max) {
    if (!n) return '<td class="num zero">0</td>';
    const a = 0.12 + 0.78 * (n / Math.max(1, max));
    return `<td class="num" style="background:rgba(31,58,95,${a.toFixed(2)});color:${a > 0.5 ? "#fff" : "#111"}">${n}</td>`;
  }

  /* ------------------------------------------------------------------ sommaire et numéros de page */
  /**
   * Titres du document pour le sommaire à 3 niveaux : h2 (chapitres), h3 et h4 numérotés (« 5.1 », « 6.2.1 »).
   * Ajoute un identifiant aux titres qui n'en ont pas. → { html, entrees: [{ id, niveau, texte }] }
   */
  function titresNumerotes(html) {
    const entrees = [];
    let n = 0;
    let chap = null; // numéro du chapitre courant (« 5 »), null hors chapitre numéroté
    let annexe = false;
    let k = 0;
    let j = 0;
    const res = String(html).replace(/<(h[234])((?:\s[^>]*)?)>([\s\S]*?)<\/\1>/g, (m, h, attrs, contenu) => {
      let texte = decoderEntites(contenu.replace(/<span class="compte">[\s\S]*?<\/span>/g, "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
      if (!texte) return m;
      const niveau = h === "h2" ? 1 : h === "h3" ? 2 : 3;
      if (niveau === 1) {
        const c = /^(\d+)\.\s/.exec(texte);
        chap = c ? c[1] : null;
        annexe = /^Annexe/.test(texte);
        k = 0;
        j = 0;
      } else {
        if (annexe || /\bfiche\b/.test(attrs || "")) return m;
        const num = /^(\d+(?:\.\d+)+)\.?\s/.exec(texte);
        if (num) {
          const parts = num[1].split(".").map(Number);
          if (niveau === 2) (k = parts[1] || k), (j = 0);
          else j = parts[2] || j;
        } else if (chap) {
          // Numérotation automatique des sous-parties d'un chapitre numéroté : 3 niveaux partout.
          const prefixe = niveau === 2 ? `${chap}.${++k}` : `${chap}.${k || 1}.${++j}`;
          if (niveau === 2) j = 0;
          texte = prefixe + " " + texte;
          contenu = prefixe + " " + contenu;
        }
      }
      let id = (/\sid="([^"]+)"/.exec(attrs) || [])[1];
      if (!id) {
        id = "t" + ++n;
        attrs = (attrs || "") + ` id="${id}"`;
      }
      entrees.push({ id, niveau, texte });
      return `<${h}${attrs}>${contenu}</${h}>`;
    });
    return { html: res, entrees };
  }
  /**
   * Ne pas scinder : les blocs courts (tableau, thème, groupe de questions) restent sur une page ;
   * les blocs longs (plus de 14 lignes de tableau) sont marqués « long » et peuvent continuer page suivante.
   */
  function marquerLongs(html) {
    const lignes = (s) => (s.match(/<tr[\s>]/g) || []).length;
    let res = String(html).replace(/<table class="tableau([^"]*)">([\s\S]*?)<\/table>/g, (m, cl, corps) => (lignes(corps) > 14 ? `<table class="tableau${cl} long">${corps}</table>` : m));
    res = res.replace(/<div class="(theme|groupe-questions)">([\s\S]*?)<\/div>(?=\s*(?:<div class="(?:theme|groupe-questions)">|<h[1-4]|<\/section>|$))/g, (m, cl, corps) => (lignes(corps) > 14 ? `<div class="${cl} long">${corps}</div>` : m));
    return res;
  }
  function decoderEntites(s) {
    return String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
  }
  const normaliserTitre = (s) => String(s).normalize("NFC").replace(/[\u00a0\s]+/g, " ").trim().toLowerCase();

  /**
   * Signets d'un PDF produit par Edge / Chrome (option --generate-pdf-document-outline) :
   * [{ titre, page }] dans l'ordre du document (page comptée à partir de 1, page de garde comprise).
   */
  function pagesDepuisPDF(octets) {
    const b = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    let s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    const objets = new Map();
    const re = /(\d+) 0 obj\b([\s\S]*?)endobj/g;
    let m;
    while ((m = re.exec(s))) objets.set(+m[1], m[2]);
    const ref = (corps, cle) => {
      const r = new RegExp("/" + cle + "\\s+(\\d+) 0 R").exec(corps);
      return r ? +r[1] : null;
    };
    // Ordre des pages : arbre /Pages depuis la racine.
    const pages = new Map();
    let racine = null;
    for (const [num, corps] of objets) if (/\/Type\s*\/Pages\b/.test(corps) && !/\/Parent\s/.test(corps)) racine = num;
    const parcourir = (num, prof) => {
      if (prof > 50) return;
      const corps = objets.get(num) || "";
      if (/\/Type\s*\/Pages\b/.test(corps)) {
        const kids = /\/Kids\s*\[([^\]]*)\]/.exec(corps);
        for (const k of kids ? kids[1].match(/\d+ 0 R/g) || [] : []) parcourir(parseInt(k, 10), prof + 1);
      } else pages.set(num, pages.size + 1);
    };
    if (racine != null) parcourir(racine, 0);
    // Signets : arbre /Outlines (/First, /Next), parcours en profondeur = ordre du document.
    let plan = null;
    for (const [num, corps] of objets) if (/\/Type\s*\/Outlines\b/.test(corps)) plan = num;
    const res = [];
    const vus = new Set();
    const visiter = (num) => {
      while (num != null && !vus.has(num)) {
        vus.add(num);
        const corps = objets.get(num) || "";
        const titre = lireChainePDF(corps);
        const dest = /\/Dest\s*\[\s*(\d+) 0 R/.exec(corps);
        if (titre != null && dest && pages.has(+dest[1])) res.push({ titre, page: pages.get(+dest[1]) });
        const premier = ref(corps, "First");
        if (premier != null) visiter(premier);
        num = ref(corps, "Next");
      }
    };
    if (plan != null) visiter(ref(objets.get(plan), "First"));
    return res;
  }
  /** Chaîne /Title d'un objet PDF : littérale (avec échappements) ou hexadécimale ; UTF-16BE ou PDFDocEncoding. */
  function lireChainePDF(corps) {
    const i = corps.indexOf("/Title");
    if (i < 0) return null;
    let j = i + 6;
    while (/\s/.test(corps[j])) j++;
    const octets = [];
    if (corps[j] === "<") {
      const fin = corps.indexOf(">", j);
      const hex = corps.slice(j + 1, fin).replace(/\s+/g, "");
      for (let k = 0; k + 1 < hex.length; k += 2) octets.push(parseInt(hex.substr(k, 2), 16));
    } else if (corps[j] === "(") {
      let prof = 0;
      for (j = j + 1; j < corps.length; j++) {
        const c = corps[j];
        if (c === "\\") {
          const n = corps[++j];
          const echap = { n: 10, r: 13, t: 9, b: 8, f: 12, "(": 40, ")": 41, "\\": 92 };
          if (n in echap) octets.push(echap[n]);
          else if (/[0-7]/.test(n)) {
            let o = n;
            while (o.length < 3 && /[0-7]/.test(corps[j + 1])) o += corps[++j];
            octets.push(parseInt(o, 8) & 255);
          } else if (n === "\r" || n === "\n") {
            if (n === "\r" && corps[j + 1] === "\n") j++;
          } else octets.push(n.charCodeAt(0));
        } else if (c === "(") {
          prof++;
          octets.push(40);
        } else if (c === ")") {
          if (!prof) break;
          prof--;
          octets.push(41);
        } else octets.push(c.charCodeAt(0) & 255);
      }
    } else return null;
    if (octets[0] === 0xfe && octets[1] === 0xff) {
      let r = "";
      for (let k = 2; k + 1 < octets.length; k += 2) r += String.fromCharCode((octets[k] << 8) | octets[k + 1]);
      return r;
    }
    const PDFDOC = { 0x80: "•", 0x81: "†", 0x82: "‡", 0x83: "…", 0x84: "—", 0x85: "–", 0x86: "ƒ", 0x87: "⁄", 0x88: "‹", 0x89: "›", 0x8a: "−", 0x8b: "‰", 0x8c: "„", 0x8d: "“", 0x8e: "”", 0x8f: "‘", 0x90: "’", 0x91: "‚", 0x92: "™", 0x93: "ﬁ", 0x94: "ﬂ", 0x95: "Ł", 0x96: "Œ", 0x97: "Š", 0x98: "Ÿ", 0x99: "Ž", 0x9a: "ı", 0x9b: "ł", 0x9c: "œ", 0x9d: "š", 0x9e: "ž", 0xa0: "€" };
    return octets.map((o) => PDFDOC[o] || String.fromCharCode(o)).join("");
  }
  /**
   * Inscrit les numéros de page dans le sommaire (<span class="toc-pg" data-page-de="id">) d'après les
   * signets du PDF. Les titres sont appariés dans l'ordre du document. Renvoie { html, trouves }.
   */
  function insererPages(html, signets) {
    const titres = new Map();
    const reT = /<h[1-6]\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/h[1-6]>/g;
    let m;
    while ((m = reT.exec(html))) titres.set(m[1], normaliserTitre(decoderEntites(m[2].replace(/<[^>]+>/g, ""))));
    const liste = (signets || []).map((x) => ({ t: normaliserTitre(x.titre), page: x.page }));
    let k = 0;
    let trouves = 0;
    const res = html.replace(/<span class="toc-pg" data-page-de="([^"]+)"><\/span>/g, (tout, id) => {
      const cible = titres.get(id);
      if (!cible) return tout;
      let j = k;
      while (j < liste.length && liste[j].t !== cible) j++;
      if (j >= liste.length) return tout;
      k = j + 1;
      trouves++;
      return `<span class="toc-pg" data-page-de="${id}">${liste[j].page}</span>`;
    });
    return { html: res, trouves };
  }

  /* ------------------------------------------------------------------ document */
  /**
   * Questions du procès-verbal de synthèse, dans l'ordre et avec la numérotation du document :
   * prioritaires (P1, P2…), puis questions retenues par thème et questions du commissaire enquêteur (1, 2…).
   * Chaque question a une clé stable (cleQuestion) qui relie le PV remis au maître d'ouvrage et le PV finalisé.
   */
  function questionsPV(s, synthese, selection) {
    const sel = selection || {};
    const exclues = new Set(sel.exclues || []);
    const relevees = regrouperQuestions(s);
    const ajoutees = (sel.ajoutees || [])
      .filter((q) => q && String(q.texte || "").trim())
      .map((q) => ({ texte: String(q.texte).trim(), refs: [], theme: q.theme || "Questions du commissaire enquêteur", ajoutee: true }));
    const prioRelevees = synthese ? synthese.questions_prioritaires || [] : [];
    const prioritaires = prioRelevees
      .filter((q) => !exclues.has(cleQuestion(q, true)))
      .map((q, i) => ({ cle: cleQuestion(q, true), num: "P" + (i + 1), texte: q, theme: "Questions prioritaires", refs: [], prioritaire: true }));
    const questions = relevees
      .filter((q) => !exclues.has(cleQuestion(q.texte)))
      .concat(ajoutees)
      .map((q, i) => Object.assign({}, q, { cle: cleQuestion(q.texte), num: String(i + 1) }));
    return { prioritaires, questions, relevees, prioRelevees, ajoutees, nbEcartees: relevees.length - (questions.length - ajoutees.length) };
  }

  /** Texte d'un fragment WordprocessingML : paragraphes séparés par des retours à la ligne. */
  function texteWord(xml) {
    const ent = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
    return (xml.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) || [])
      .map((p) => ent((p.match(/<w:t(?: [^>]*)?>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br\/>/g) || []).map((r) => (r === "<w:tab/>" ? " " : r === "<w:br/>" ? "\n" : r.replace(/<[^>]+>/g, ""))).join("")))
      .join("\n")
      .replace(/[ \t]+\n/g, "\n")
      .trim();
  }
  /**
   * Réponses lues dans le Word du procès-verbal renvoyé par le maître d'ouvrage (word/document.xml) :
   * tableaux dont une colonne d'en-tête contient « Réponse ». [{ num, question, reponse, appreciation }].
   */
  function reponsesDepuisDocumentXML(xml) {
    const res = [];
    for (const tbl of String(xml).match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []) {
      const lignes = (tbl.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((tr) => (tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map(texteWord));
      if (!lignes.length) continue;
      const entete = lignes[0].map((c) => c.toLowerCase());
      const iRep = entete.findIndex((c) => /r[ée]ponse/.test(c));
      if (iRep < 0) continue;
      const iApp = entete.findIndex((c) => /appr[ée]ciation/.test(c));
      const iQ = entete.findIndex((c) => /^question/.test(c));
      for (const l of lignes.slice(1)) {
        if (l.length <= iRep) continue; // ligne de regroupement (thème)
        const num = String(l[0] || "").trim();
        if (!/^(P|CE)?\d+$/i.test(num)) continue;
        res.push({ num: num.toUpperCase(), question: iQ >= 0 ? l[iQ] : l[1] || "", reponse: l[iRep] || "", appreciation: iApp >= 0 ? l[iApp] || "" : "" });
      }
    }
    return res;
  }

  /**
   * d.partie : "complet" (défaut, un seul document), "rapport" (synthèse thématique, sans les contributions)
   * ou "annexes" (tableau récapitulatif, fiches et textes intégraux, index). d.lienAnnexes / d.lienRapport :
   * nom du fichier de l'autre document, pour les liens croisés (null : références sans lien, ex. PDF).
   * d.selectionQuestions : { exclues: [clés], ajoutees: [{ texte, theme }] } — choix du commissaire enquêteur.
   */
  function construire(d) {
    compteurFigure = 0;
    compteurTableau = 0;
    const partie = d.partie === "rapport" || d.partie === "annexes" ? d.partie : "complet";
    const separe = partie !== "complet";
    lienCourant = partie === "rapport" ? (d.lienAnnexes ? d.lienAnnexes : null) : "";
    const nomAnnexes = d.lienAnnexes || d.nomAnnexes || "document annexe";
    const ANX = separe
      ? { recap: "annexe 1", fiches: "annexe 2", index: "annexe 3", grille: "annexe A", trace: "annexe B", doc: " du document « Annexes — Contributions du public »" }
      : { recap: "annexe A", fiches: "annexe B", index: "annexe D", grille: "annexe C", trace: "annexe E", doc: "" };
    const infos = Object.assign({ cadreJuridique: CADRE_DEFAUT }, d.infos || {});
    if (vide(infos.cadreJuridique)) infos.cadreJuridique = CADRE_DEFAUT;
    const tx = textesInfos(infos);
    const options = Object.assign({ textesIntegraux: true }, d.options || {});
    const s = calculer(d);
    rangsCourants = new Map(s.lignes.map((l) => [l.e.id, l.rang]));
    const controles = controler(infos, s);
    const provisoire = controles.some((c) => c.niveau === "erreur");
    // (le PV finalisé non encore validé porte sa propre mention, plus bas)
    const outil = d.outil || {};
    const genere = outil.genereLe ? new Date(outil.genereLe) : new Date();
    const dateGeneration = genere.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const couverture = s.total ? Math.round((100 * s.analysees) / s.total) : 0;
    const partiel = s.analysees < s.total;
    const ecrites = s.lignes.filter((l) => l.e.type !== "orale").length;
    const orales = s.total - ecrites;
    const synthese = d.synthese && (d.synthese.bilan || (d.synthese.themes || []).length) ? d.synthese : null;
    // Questions : celles que le commissaire enquêteur a retenues, plus celles qu'il a ajoutées.
    const qpv = questionsPV(s, synthese, d.selectionQuestions);
    const { questions, ajoutees, nbEcartees, prioritaires } = qpv;
    const questionsRelevees = qpv.relevees;
    // Étape du procès-verbal : « remise » au maître d'ouvrage (colonne réponse vide) ou « finalise »
    // (mémoire en réponse intégré, appréciations et validation du commissaire enquêteur).
    const finalise = d.etape === "finalise";
    const reponses = d.reponses || {};
    const fin = d.finalisation || {};
    const repDe = (q) => reponses[q.cle] || {};
    const nbRepondues = prioritaires.concat(questions).filter((q) => String(repDe(q).reponse || "").trim()).length;
    const valide = finalise && !!fin.valide;
    const demandes = regrouperListe(s, "demandes");
    const points = regrouperListe(s, "points");
    const nonVide = (v) => (v && String(v).trim() ? esc(v) : '<span class="a-completer">à compléter</span>');
    const positionsAnalysees = s.parPosition.filter((p) => p.cle !== "non analysée");
    const totalAnalyse = positionsAnalysees.reduce((t, p) => t + p.n, 0);

    const sections = [];
    const sommaire = [];
    // doc : "r" (rapport) ou "a" (annexes) ; le document complet reprend tout.
    // Étape « fin » : procès-verbal de fin d'enquête au modèle de la compagnie (sections « f- », puis annexes).
    const modeleFin = d.etape === "fin";
    // Enquête sans aucune observation du public : procès-verbal de synthèse « néant » (constat, questions éventuelles du commissaire enquêteur).
    const neant = !!d.sansObservation || !s.total;
    const section = (id, titre, corps, doc) => {
      if (separe && (doc || "r") !== partie[0]) return;
      if (neant) {
        if (!/^(n-|s-cadre$|s-annexe-trace$)/.test(id)) return;
      } else if (modeleFin && !/^(f-|s-annexe)/.test(id)) return;
      sommaire.push([id, titre]);
      sections.push(`<section class="section" id="${id}"><h2>${esc(titre)}</h2>${corps}</section>`);
    };

    /* Tableau de bord (présentation de type « Power BI ») : indicateurs clés et visuels de synthèse. */
    {
      const exprimees = s.parPosition.filter((p) => p.cle !== "non analysée" && p.n);
      const defav = s.parPosition.find((p) => p.cle === "défavorable");
      const fav = s.parPosition.find((p) => p.cle === "favorable");
      const nbJours = s.debut && s.fin ? joursEntre(s.debut, s.fin).length : 0;
      const nbQ = questions.length + prioritaires.length;
      const kpi = (valeur, libelle, detail, accent) =>
        `<div class="kpi-carte" style="border-top-color:${accent}"><span class="valeur">${valeur}</span><span class="libelle">${esc(libelle)}</span>${detail ? `<span class="detail">${esc(detail)}</span>` : ""}</div>`;
      const visuel = (titre, contenu, large) => `<div class="visuel${large ? " large" : ""}"><p class="visuel-titre">${esc(titre)}</p>${contenu}</div>`;
      const topThemes = s.themes.filter((t) => t.n).slice(0, 8);
      const POS_EXPR = POSITIONS.filter((p) => p.cle !== "non analysée");
      const maxT = Math.max(1, ...topThemes.flatMap((t) => POS_EXPR.map((p) => t.positions[p.cle])));
      const carte = topThemes.length
        ? `<table class="tableau carte-chaleur"><thead><tr><th>Thème</th>${POS_EXPR.map((p) => `<th>${esc(p.libelle.replace(" / avec réserves", ""))}</th>`).join("")}</tr></thead><tbody>${topThemes
            .map((t) => `<tr><td>${esc(t.nom.length > 60 ? t.nom.slice(0, 59) + "…" : t.nom)}</td>${POS_EXPR.map((p) => cellulesIntensite(t.positions[p.cle], maxT)).join("")}</tr>`)
            .join("")}</tbody></table>`
        : '<p class="vide">—</p>';
      const sixieme = finalise
        ? visuel("Mémoire en réponse du maître d’ouvrage", svgAnneauCompact([{ libelle: "Avec réponse", valeur: nbRepondues, couleur: "#2F7D5A" }, { libelle: "Sans réponse", valeur: nbQ - nbRepondues, couleur: "#D5DAE1" }], pct(nbRepondues, nbQ).replace(",0", ""), "questions"))
        : visuel("Questions au maître d’ouvrage, par thème", (() => {
            const m = new Map();
            for (const q of questions) m.set(q.theme, (m.get(q.theme) || 0) + 1);
            const it = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, n]) => ({ libelle: l, valeur: n }));
            if (prioritaires.length) it.unshift({ libelle: "Prioritaires", valeur: prioritaires.length, couleur: "#C58A1C" });
            return it.length ? svgBarresCompact(it, "#B5413B") : '<p class="vide">Aucune question retenue.</p>';
          })());
      section(
        "s-tableau-de-bord",
        "Tableau de bord de l’enquête",
        `<div class="kpi-grille">
          ${kpi(fr(s.total), "contributions", ecrites + " écrites · " + orales + " orales", "#1F3A5F")}
          ${kpi(nbJours ? fr(nbJours) : "—", "jours d’enquête", s.debut && s.fin ? dateCourte(s.debut) + " → " + dateCourte(s.fin) : "", "#3B6A9E")}
          ${kpi(fr(s.permanences.length), "permanences", s.permanences.reduce((t, p) => t + p.n, 0) + " dépositions orales", "#5B7C99")}
          ${kpi(defav && totalAnalyse ? pct(defav.n, totalAnalyse) : "—", "d’avis défavorables", fav && totalAnalyse ? pct(fav.n, totalAnalyse) + " favorables" : "", "#B5413B")}
          ${kpi(fr(s.themes.filter((t) => t.n).length), "thèmes abordés", topThemes[0] ? "1er : " + topThemes[0].nom : "", "#C58A1C")}
          ${kpi(fr(nbQ), "questions au maître d’ouvrage", finalise ? fr(nbRepondues) + " avec réponse" : ajoutees.length ? "dont " + ajoutees.length + " du commissaire enquêteur" : "", "#2F7D5A")}
        </div>
        <div class="tdb-grille">
          ${visuel("Positions exprimées", exprimees.length ? svgAnneauCompact(exprimees.map((p) => ({ libelle: p.libelle.replace(" / avec réserves", ""), valeur: p.n, couleur: p.couleur })), fr(totalAnalyse), "analysées") : '<p class="vide">Analyse non encore réalisée.</p>')}
          ${visuel("Thèmes les plus abordés", topThemes.length ? svgBarresCompact(topThemes.map((t) => ({ libelle: t.nom, valeur: t.n }))) : '<p class="vide">—</p>')}
          ${visuel("Chronologie des dépôts", svgChronologie(s) || '<p class="vide">Dates non renseignées.</p>', true)}
          ${visuel("Canaux de dépôt", svgBarresCompact(s.parCanal.map(([l, n], i) => ({ libelle: l, valeur: n, couleur: BLEUS[i % BLEUS.length] }))))}
          ${sixieme}
          ${visuel("Thèmes × positions (nombre de contributions)", carte, true)}
        </div>
        <p class="note tdb-note">Indicateurs calculés sur les ${fr(s.total)} contributions${partiel ? ` ; positions établies sur les ${fr(s.analysees)} contributions analysées (${couverture} %)` : ""}. Le détail figure dans les chapitres suivants.</p>`
      );
    }

    /* Note méthodologique */
    section(
      "s-avertissement",
      "Avertissement et note méthodologique",
      `<div class="encadre">
        <p>Le présent document rassemble, de manière exhaustive et ordonnée, les ${fr(s.total)} contributions du public recueillies pendant l’enquête, ainsi que leur dépouillement statistique et thématique. Il constitue un <strong>outil d’appui à l’examen des observations</strong> par le commissaire enquêteur ; il ne contient <strong>aucun avis ni aucune conclusion</strong> sur le projet, lesquels relèvent exclusivement des conclusions motivées du commissaire enquêteur.</p>
        <p><strong>Protection des données personnelles.</strong> Les textes reproduits sont ceux de la version ${d.source === "dossier" ? "traitée (pseudonymisée ou anonymisée) du dossier" : "anonymisée de façon irréversible du registre"} : les noms, adresses, coordonnées et autres éléments identifiants ont été remplacés par des balises (par exemple [PERSONNE], [ADRESSE]). Aucune donnée nominative ne figure dans ce document.</p>
        <p><strong>Recours à l’intelligence artificielle.</strong> Chaque contribution a fait l’objet d’une analyse individuelle (position exprimée, thèmes, résumé neutre, demandes, questions, points à vérifier) produite par un modèle de langage${s.modeles.length ? " (" + esc(s.modeles.join(", ")) + ")" : ""} exécuté localement sur le poste du commissaire enquêteur, sans transmission des textes à un service extérieur${d.externe ? " — à l’exception des contributions irréversiblement anonymisées le cas échéant" : ""}. Ces analyses sont des <strong>aides à la lecture</strong> : elles ont vocation à être vérifiées par le commissaire enquêteur, qui demeure seul responsable de leur contenu et de son appréciation.</p>
        <p><strong>Classement thématique reproductible.</strong> Les statistiques par thème reposent sur une grille de mots-clés fixe (${ANX.grille}), appliquée de manière identique à chaque contribution : elles sont vérifiables et reproductibles. Une contribution peut relever de plusieurs thèmes.</p>
        <p><strong>Portée des données chiffrées.</strong> L’enquête publique n’est pas un référendum : la répartition des positions est fournie à titre informatif. L’appréciation porte sur la teneur des arguments présentés, et non sur leur nombre.</p>
        ${partiel ? `<p class="alerte"><strong>Dépouillement partiel :</strong> ${fr(s.analysees)} contributions sur ${fr(s.total)} (${couverture} %) disposent d’une analyse individuelle. Les ${fr(s.total - s.analysees)} autres figurent néanmoins intégralement en annexe${ANX.doc} et dans les statistiques de participation et de thèmes ; leur position apparaît comme « non encore analysée ».</p>` : ""}
      </div>`
    );

    /* 1. Cadre */
    section(
      "s-cadre",
      "1. Cadre de l’enquête",
      `<h3>Références de l’enquête</h3>${legendeTableau("Références de l’enquête publique")}
      <table class="tableau fiche">
        <tbody>
          <tr><th>Objet de l’enquête</th><td>${nonVide(infos.objet)}</td></tr>
          ${vide(infos.nature) ? "" : `<tr><th>Nature de l’enquête</th><td>${esc(infos.nature)}</td></tr>`}
          ${vide(infos.evaluationEnv) ? "" : `<tr><th>Évaluation environnementale</th><td>${infos.evaluationEnv === "oui" ? "Projet soumis à évaluation environnementale" : "Projet non soumis à évaluation environnementale"}</td></tr>`}
          ${vide(infos.communes) ? "" : `<tr><th>Commune(s) concernée(s)</th><td>${esc(infos.communes)}</td></tr>`}
          <tr><th>Autorité organisatrice</th><td>${nonVide(infos.autorite)}</td></tr>
          <tr><th>Acte d’ouverture</th><td>${nonVide(tx.arrete)}</td></tr>
          <tr><th>Responsable du projet (maître d’ouvrage)</th><td>${nonVide(infos.maitreOuvrage)}</td></tr>
          <tr><th>Désignation du commissaire enquêteur</th><td>${nonVide(tx.designation)}</td></tr>
          <tr><th>Commissaire enquêteur</th><td>${nonVide(tx.ce)}${vide(infos.qualite) ? "" : ", " + esc(infos.qualite)}</td></tr>
          <tr><th>Durée de l’enquête</th><td>${nonVide(tx.periode)}${s.debut && s.fin ? ` — ${fr(joursEntre(s.debut, s.fin).length)} jours consécutifs` : ""}</td></tr>
          ${vide(infos.siege) ? "" : `<tr><th>Siège de l’enquête</th><td>${esc(infos.siege)}</td></tr>`}
          <tr><th>Permanences du commissaire enquêteur</th><td>${vide(tx.permanences) ? '<span class="a-completer">à compléter</span>' : esc(tx.permanences).replace(/\n/g, "<br>")}</td></tr>
          ${vide(infos.reunionsPubliques) ? "" : `<tr><th>Réunion(s) publique(s)</th><td>${esc(infos.reunionsPubliques).replace(/\n/g, "<br>")}</td></tr>`}
          ${vide(infos.modalites) ? "" : `<tr><th>Autres modalités de dépôt</th><td>${esc(infos.modalites).replace(/\n/g, "<br>")}</td></tr>`}
          <tr><th>Cadre juridique</th><td>${nonVide(infos.cadreJuridique)}</td></tr>
        </tbody>
      </table>`
    );

    /* 2. Participation */
    const tuiles = [
      [fr(s.total), "contributions recueillies"],
      [fr(orales), "dépositions orales en permanence"],
      [fr(ecrites), "contributions écrites"],
      [fr(s.permanences.length), "permanences tenues"]
    ];
    const lignesPerm = s.permanences
      .map((p, i) => `<tr><td class="num">${i + 1}</td><td>${esc(dateLongue(p.date) || p.libelle)}</td><td class="num">${fr(p.n)}</td><td class="num">${fr(s.parJour.get(p.date) || p.n)}</td><td class="refs">${refs(p.refs, 12)}</td></tr>`)
      .join("");
    section(
      "s-participation",
      "2. Participation du public",
      `<h3>Chiffres clés de la participation</h3><div class="tuiles">${tuiles.map(([v, l]) => `<div class="tuile"><span class="valeur">${v}</span><span class="libelle">${esc(l)}</span></div>`).join("")}</div>
      <p>Pendant ${s.debut && s.fin ? fr(joursEntre(s.debut, s.fin).length) + " jours, du " + esc(dateLongue(s.debut)) + " au " + esc(dateLongue(s.fin)) : "la durée de l’enquête"}, le public a déposé ${fr(s.total)} contributions : ${fr(orales)} dépositions orales recueillies lors des permanences et ${fr(ecrites)} contributions écrites.</p>
      <h3>Canaux de dépôt et chronologie</h3>
      ${figure(svgBarres(s.parCanal.map(([l, n], i) => ({ libelle: l, valeur: n, couleur: BLEUS[i % BLEUS.length] })), { titre: "Contributions par canal" }), "Répartition des contributions selon le canal de dépôt", "registre d’enquête, " + fr(s.total) + " contributions")}
      ${figure(svgChronologie(s), "Nombre de contributions déposées chaque jour de l’enquête", "dates de dépôt figurant au registre")}
      ${
        s.permanences.length
          ? `<h3>Permanences du commissaire enquêteur</h3>${legendeTableau("Permanences du commissaire enquêteur")}
      <table class="tableau"><thead><tr><th>N°</th><th>Date</th><th>Dépositions orales</th><th>Total des contributions du jour</th><th>Références</th></tr></thead><tbody>${lignesPerm}</tbody></table>`
          : ""
      }`
    );

    /* 3. Méthode */
    section(
      "s-methode",
      "3. Méthode de dépouillement",
      `<h3>Étapes du dépouillement</h3><ol class="etapes">
        <li><strong>Recueil et numérotation.</strong> Chaque contribution reçoit une référence unique (dépositions orales : « O », contributions écrites : « E ») reprise dans l’ensemble du document.</li>
        <li><strong>Protection des données.</strong> Les éléments identifiants sont retirés ou remplacés avant tout traitement automatisé ; seule cette version traitée est exploitée.</li>
        <li><strong>Analyse individuelle.</strong> ${fr(s.analysees)} contributions sur ${fr(s.total)} (${couverture} %) ont fait l’objet d’une fiche d’analyse : position exprimée, thèmes, résumé neutre, demandes explicites, questions au maître d’ouvrage et points à vérifier dans le dossier${s.datesAnalyse.length ? " (analyses réalisées entre le " + dateCourte(s.datesAnalyse[0]) + " et le " + dateCourte(s.datesAnalyse[s.datesAnalyse.length - 1]) + ")" : ""}.</li>
        <li><strong>Classement thématique.</strong> Application de la grille de ${fr(s.themes.length)} thèmes (${ANX.grille}) à l’objet et au texte de chaque contribution.</li>
        <li><strong>Consolidation.</strong> Regroupement et dédoublonnage des questions, demandes et points à vérifier ; ${synthese ? "synthèse générale établie à partir des fiches d’analyse" : "aucune synthèse générale automatisée n’a été établie"}.</li>
        <li><strong>Contrôle.</strong> Vérification des fiches par le commissaire enquêteur, par comparaison avec le texte intégral reproduit en ${ANX.fiches}${ANX.doc}.</li>
      </ol>`
    );

    /* 4. Positions */
    const parCanalPositions = s.parCanal.map(([canal]) => ({
      libelle: canal,
      parts: Object.fromEntries(POSITIONS.map((p) => [p.cle, s.lignes.filter((l) => l.canal === canal && l.position === p.cle).length]))
    }));
    section(
      "s-positions",
      "4. Positions exprimées sur le projet",
      `<p>La position de chaque auteur (favorable, défavorable, réservée ou non exprimée) est celle qui ressort du texte de sa contribution${partiel ? " ; elle n’est connue que pour les contributions analysées" : ""}.</p>
      <h3>Répartition des positions</h3>
      ${figure(svgAnneau(s.parPosition.map((p) => ({ libelle: p.libelle, valeur: p.n, couleur: p.couleur })), fr(s.total), "contributions"), "Répartition des contributions selon la position exprimée", "fiches d’analyse individuelles")}
      ${legendeTableau("Positions exprimées")}
      <table class="tableau"><thead><tr><th>Position</th><th>Nombre</th><th>Part du total</th>${partiel ? "<th>Part des contributions analysées</th>" : ""}</tr></thead><tbody>
        ${s.parPosition.map((p) => `<tr><td>${pastille(p.cle)}</td><td class="num">${fr(p.n)}</td><td class="num">${pct(p.n, s.total)}</td>${partiel ? `<td class="num">${p.cle === "non analysée" ? "—" : pct(p.n, totalAnalyse)}</td>` : ""}</tr>`).join("")}
        <tr class="total"><td>Total</td><td class="num">${fr(s.total)}</td><td class="num">100 %</td>${partiel ? `<td class="num">${fr(totalAnalyse)} analysées</td>` : ""}</tr>
      </tbody></table>
      <h3>Positions selon le canal de dépôt</h3>
      ${figure(svgEmpile(parCanalPositions), "Positions exprimées selon le canal de dépôt", "fiches d’analyse individuelles")}
      <p class="rappel">Rappel : l’enquête publique n’est pas une consultation référendaire ; ces données éclairent la diversité des expressions, sans préjuger de l’appréciation des arguments.</p>`
    );

    /* 5. Thèmes */
    const POSITIONS_EXPRIMEES = POSITIONS.filter((p) => p.cle !== "non analysée");
    const maxCroise = Math.max(1, ...s.themes.flatMap((t) => POSITIONS_EXPRIMEES.map((p) => t.positions[p.cle])));
    const blocsThemes = s.themes
      .filter((t) => t.n)
      .map((t, i) => {
        const dem = regrouperListe({ lignes: t.lignes }, "demandes").slice(0, 8);
        const repartition = POSITIONS.filter((p) => t.positions[p.cle]).map((p) => `${p.libelle.toLowerCase()} : ${t.positions[p.cle]}`).join(" ; ");
        return `<div class="theme"><h3>5.${i + 1} ${esc(t.nom)}</h3>
          <p><strong>${fr(t.n)} contributions</strong> (${pct(t.n, s.total)} du total). Positions — ${esc(repartition)}.</p>
          ${dem.length ? `<p class="sous-titre-liste">Demandes formulées dans ces contributions${t.lignes.filter((l) => l.a).length < t.n ? " (contributions analysées)" : ""} :</p><ul>${dem.map((x) => `<li>${esc(x.texte)} <span class="refs">[${refs(x.refs, 5)}]</span></li>`).join("")}</ul>` : ""}
          <p class="refs-bloc"><strong>Contributions concernées :</strong> ${plages(t.lignes.map((l) => l.e.id), rangsCourants).length <= 18 ? refs(t.lignes.map((l) => l.e.id)) : refs(t.lignes.map((l) => l.e.id), 10) + " — liste complète en " + ANX.index + ANX.doc}</p></div>`;
      })
      .join("");
    const syntheseIA = synthese
      ? `<h3>5.${s.themes.filter((t) => t.n).length + 1} Synthèse thématique générale (établie par l’IA à partir des fiches, à valider)</h3>
        ${synthese.bilan ? `<p class="citation">${esc(synthese.bilan)}</p>` : ""}
        ${(synthese.themes || []).length ? `${legendeTableau("Thèmes dégagés par la synthèse générale")}<table class="tableau"><thead><tr><th>Thème</th><th>Nombre estimé</th><th>Résumé</th><th>Exemples</th></tr></thead><tbody>${synthese.themes.map((t) => `<tr><td><strong>${esc(t.theme)}</strong></td><td class="num">${t.nombre != null ? "≈ " + fr(t.nombre) : "—"}</td><td>${esc(t.resume)}</td><td class="refs">${refs(t.references || [], 6)}</td></tr>`).join("")}</tbody></table>` : ""}`
      : "";
    section(
      "s-themes",
      "5. Analyse thématique des observations",
      `<p>Les ${fr(s.total)} contributions ont été rattachées à un ou plusieurs des ${fr(s.themes.length)} thèmes de la grille d’analyse ; ${fr(s.sansTheme.length)} n’en relèvent d’aucun (contributions brèves ou générales).</p>
      ${figure(svgBarres(s.themes.map((t) => ({ libelle: t.nom, valeur: t.n })), { titre: "Contributions par thème", total: s.total }), "Nombre de contributions abordant chaque thème (une contribution peut relever de plusieurs thèmes ; pourcentages rapportés au total des contributions)", "grille thématique, " + ANX.grille)}
      ${legendeTableau("Croisement des thèmes et des positions exprimées (nombre de contributions)")}
      <table class="tableau croise"><thead><tr><th>Thème</th>${POSITIONS.map((p) => `<th>${esc(p.libelle)}</th>`).join("")}<th>Total</th></tr></thead><tbody>
        ${s.themes.map((t) => `<tr><td>${esc(t.nom)}</td>${POSITIONS.map((p) => (p.cle === "non analysée" ? `<td class="num gris">${t.positions[p.cle]}</td>` : cellulesIntensite(t.positions[p.cle], maxCroise))).join("")}<td class="num"><strong>${fr(t.n)}</strong></td></tr>`).join("")}
      </tbody></table>
      ${blocsThemes}
      ${syntheseIA}`
    );

    /* 6. Procès-verbal de synthèse */
    const prioritairesRelevees = qpv.prioRelevees;
    const mentionChoix =
      nbEcartees + (prioritairesRelevees.length - prioritaires.length) + ajoutees.length
        ? `<p class="note">Questions retenues par le commissaire enquêteur : ${fr(questions.length + prioritaires.length)}${nbEcartees + prioritairesRelevees.length - prioritaires.length ? ` (${fr(nbEcartees + prioritairesRelevees.length - prioritaires.length)} question(s) relevée(s) dans les contributions n’ont pas été reprises)` : ""}${ajoutees.length ? ` ; dont ${fr(ajoutees.length)} formulée(s) par le commissaire enquêteur` : ""}. Toutes les questions du public restent consultables dans les fiches des contributions (${ANX.fiches}${ANX.doc}).</p>`
        : "";
    // Option « PV par thème » : pour chaque thème, au plus 5 idées principales (demandes et questions les plus
    // fréquentes) avec les numéros des contributions, avant le détail des questions.
    const blocParTheme = options.pvParTheme
      ? (() => {
          const blocs = s.themes
            .filter((t) => t.n)
            .map((t) => {
              const idees = regrouperListe({ lignes: t.lignes }, "demandes")
                .concat(regrouperQuestions({ lignes: t.lignes, themes: [] }))
                .sort((a, b) => b.refs.length - a.refs.length)
                .filter((x, i, tab) => tab.findIndex((y) => normaliserQuestion(y.texte) === normaliserQuestion(x.texte)) === i)
                .slice(0, 5);
              return `<tr class="groupe"><td colspan="2">${esc(t.nom)} — ${fr(t.n)} contribution${t.n > 1 ? "s" : ""}</td></tr>` +
                (idees.length
                  ? idees.map((x) => `<tr><td>${esc(x.texte)}</td><td class="refs">${refs(x.refs, 8)}</td></tr>`).join("")
                  : `<tr><td><em>Aucune demande ni question relevée</em></td><td class="refs">${refs(t.lignes.map((l) => l.e.id), 8)}</td></tr>`);
            });
          return blocs.length
            ? `<h3>6.1 Synthèse par thème : idées principales</h3>${legendeTableau("Idées principales par thème (5 au plus), avec les contributions qui les expriment")}<table class="tableau"><thead><tr><th>Idée principale</th><th>Contributions</th></tr></thead><tbody>${blocs.join("")}</tbody></table>`
            : "";
        })()
      : "";
    // Cellules « Réponse » et « Appréciation » : vides dans le PV remis, remplies dans le PV finalisé.
    const texteCellule = (v, defaut) => (String(v || "").trim() ? esc(String(v).trim()).replace(/\n/g, "<br>") : `<em class="vide">${defaut}</em>`);
    const cellulesReponse = (q) =>
      finalise
        ? `<td class="reponse-remplie">${texteCellule(repDe(q).reponse, "Pas de réponse du maître d’ouvrage")}</td><td class="reponse-remplie appreciation">${texteCellule(repDe(q).appreciation, "—")}</td>`
        : `<td class="reponse"></td>`;
    const entetesReponse = finalise ? "<th>Réponse du maître d’ouvrage</th><th>Appréciation du commissaire enquêteur</th>" : "<th>Réponse du maître d’ouvrage</th>";
    const nbCol = finalise ? 5 : 4;
    const ligneQuestion = (q) =>
      `<tr><td class="num">${q.num}</td><td>${esc(q.texte)}</td><td class="refs">${q.ajoutee ? "<em>commissaire enquêteur</em>" : refs(q.refs, 6)}</td>${cellulesReponse(q)}</tr>`;
    /** Questions regroupées par thème : un titre de 3e niveau (ex. 6.2.1) et un tableau par thème. */
    const tableauxParTheme = (prefixe, liste) => {
      const groupes = [];
      for (const q of liste) {
        const g = groupes.find((x) => x.theme === q.theme);
        if (g) g.q.push(q);
        else groupes.push({ theme: q.theme, q: [q] });
      }
      return groupes
        .map((g, k) => `<div class="groupe-questions"><h4>${prefixe}.${k + 1} ${esc(g.theme)} <span class="compte">(${fr(g.q.length)} question${g.q.length > 1 ? "s" : ""})</span></h4><table class="tableau questions"><thead><tr><th>N°</th><th>Question</th><th>Contributions</th>${entetesReponse}</tr></thead><tbody>${g.q.map(ligneQuestion).join("")}</tbody></table></div>`)
        .join("");
    };
    const decal = blocParTheme ? 1 : 0;
    const numP = 1 + decal;
    const numQ = (prioritaires.length ? 2 : 1) + decal;
    const introQuestions = finalise
      ? `<p>Le responsable du projet a produit ses observations en réponse${fin.dateMemoire ? " le " + esc(dateLongue(fin.dateMemoire)) : ""} (mémoire en réponse, code de l’environnement, art. R.123-18). Elles sont reproduites ci-dessous en regard de chaque question : ${fr(nbRepondues)} question${nbRepondues > 1 ? "s" : ""} sur ${fr(questions.length + prioritaires.length)} ${nbRepondues > 1 ? "ont" : "a"} reçu une réponse. L’appréciation du commissaire enquêteur accompagne chaque réponse.</p>`
      : `<p>Conformément à l’article R.123-18 du code de l’environnement, les observations écrites et orales du public sont communiquées au responsable du projet, qui dispose d’un délai de <strong>quinze jours</strong> pour produire ses observations en réponse. Les questions ci-dessous en sont issues ; s’y ajoutent, le cas échéant, celles du commissaire enquêteur.</p>
      <div class="encadre"><p><strong>Mode de réponse.</strong> Complétez la colonne « Réponse du maître d’ouvrage » directement dans la version Word de ce procès-verbal, puis retournez-la au commissaire enquêteur par courriel, <strong>datée et signée au format PDF, ainsi qu’au format Word</strong>. Vous pouvez répondre question par question ou de façon globale par thème. Le commissaire enquêteur intégrera vos réponses, accompagnées de son appréciation, dans le procès-verbal de synthèse finalisé.</p></div>`;
    section(
      "s-questions",
      finalise ? "6. Questions au maître d’ouvrage, réponses et appréciations" : "6. Questions au maître d’ouvrage",
      `${introQuestions}
      ${mentionChoix}
      ${blocParTheme}
      ${
        prioritaires.length
          ? `<h3>6.${numP} Questions prioritaires</h3>${legendeTableau("Questions prioritaires dégagées de l’ensemble des contributions")}
        <table class="tableau questions"><thead><tr><th>N°</th><th>Question</th>${entetesReponse}</tr></thead><tbody>
        ${prioritaires.map((q) => `<tr><td class="num">${q.num}</td><td>${esc(q.texte)}</td>${cellulesReponse(q)}</tr>`).join("")}</tbody></table>`
          : ""
      }
      <h3>6.${numQ} Questions ${ajoutees.length ? "retenues" : "issues des contributions"}, par thème (${fr(questions.length)} questions distinctes)</h3>
      ${
        questions.length
          ? `<p class="note">Questions du public, dédoublonnées et classées par thème${ajoutees.length ? " ; les questions du commissaire enquêteur figurent dans leur propre rubrique" : ""}.</p>${tableauxParTheme("6." + numQ, questions)}`
          : `<p class="vide">${questionsRelevees.length ? "Aucune question n’a été retenue." : "Aucune question n’a été relevée dans les fiches d’analyse."}</p>`
      }`
    );

    /* ------------------------------------------------------------------
     * Procès-verbal de fin d'enquête publique, au modèle de la compagnie (étape « fin ») :
     * statistiques, analyse et observations par thème, thèmes par contribution, synthèse,
     * questions au maître d'ouvrage (réponse attendue sous 15 jours), observations du commissaire enquêteur.
     * ------------------------------------------------------------------ */
    if (modeleFin) {
      const themesVus = s.themes.filter((t) => t.n);
      const nomCE = tx.ce || "le commissaire enquêteur";
      const mo = vide(infos.maitreOuvrage) ? "le responsable du projet" : esc(infos.maitreOuvrage);
      section(
        "f-preambule",
        "Procès-verbal de fin d’enquête publique",
        `<p>Conformément à l’article R.123-18 du code de l’environnement, ${esc(nomCE)}, commissaire enquêteur, communique au responsable du projet les observations écrites et orales du public consignées dans le présent procès-verbal de synthèse. Les questions ci-dessous reprennent les observations déposées par le public et celles du commissaire enquêteur.</p>
        <div class="encadre"><p><strong>Réponse attendue sous quinze jours.</strong> Une réponse de ${mo} est souhaitée dans le délai réglementaire de 15 jours à compter de la remise du présent procès-verbal. Elle sera adressée au commissaire enquêteur par courriel, <strong>datée et signée au format PDF, ainsi qu’au format Word</strong>. Les réponses peuvent être apportées question par question, ou globalement par thème, dans la colonne « Réponse du maître d’ouvrage » de la version Word.</p></div>
        <h3>Analyse rapide</h3>
        ${synthese && synthese.bilan ? `<p>${esc(synthese.bilan)}</p>` : `<p>L’enquête a recueilli <strong>${fr(s.total)} contributions</strong> (${fr(ecrites)} écrites, ${fr(orales)} dépositions orales) sur ${fr(themesVus.length)} thèmes. <span class="a-completer">Appréciation d’ensemble du commissaire enquêteur à compléter.</span></p>`}
        <p class="note">Méthode : chaque contribution a été dépouillée avec l’aide d’un outil d’analyse exécuté sur le poste du commissaire enquêteur, à partir de la version anonymisée du registre ; les analyses ont été vérifiées par le commissaire enquêteur, seul responsable de leur contenu.${partiel ? ` Dépouillement partiel : ${fr(s.analysees)} contributions sur ${fr(s.total)} (${couverture} %) disposent d’une analyse.` : ""}</p>`
      );
      const totalCanaux = s.parCanal.reduce((x, [, n]) => x + n, 0);
      section(
        "f-statistiques",
        "1. Statistiques de l’enquête publique",
        `<h3>1.1 Chiffres clés</h3>
        ${legendeTableau("Contributions recueillies, par canal de dépôt")}
        <table class="tableau"><thead><tr><th>Canal de dépôt</th><th>Contributions</th><th>Part</th></tr></thead><tbody>
        ${s.parCanal.map(([l, n]) => `<tr><td>${esc(l)}</td><td class="num">${fr(n)}</td><td class="num">${pct(n, totalCanaux)}</td></tr>`).join("")}
        <tr class="total"><td><strong>Total</strong></td><td class="num"><strong>${fr(totalCanaux)}</strong></td><td class="num">100 %</td></tr></tbody></table>
        <h3>1.2 Permanences du commissaire enquêteur</h3>
        ${s.permanences.length ? `${legendeTableau("Dépositions orales recueillies lors des permanences")}<table class="tableau"><thead><tr><th>Date</th><th>Permanence</th><th>Dépositions orales</th><th>Références</th></tr></thead><tbody>${s.permanences.map((pm) => `<tr><td>${esc(pm.date ? dateLongue(pm.date) : "date inconnue")}</td><td>${esc(pm.libelle || "—")}</td><td class="num">${fr(pm.n)}</td><td class="refs">${refs(pm.refs, 6)}</td></tr>`).join("")}</tbody></table>` : '<p class="vide">Aucune déposition orale enregistrée.</p>'}
        <h3>1.3 Dépositions journalières</h3>
        ${figure(svgChronologie(s), "Nombre de contributions déposées chaque jour de l’enquête", "dates de dépôt figurant au registre") || '<p class="vide">Dates de dépôt non renseignées.</p>'}`
      );
      section(
        "f-analyse",
        "2. Analyse des observations du public",
        `<h3>2.1 Thèmes évoqués</h3>
        ${figure(svgBarres(themesVus.map((t) => ({ libelle: t.nom, valeur: t.n })), { titre: "Contributions par thème", total: s.total }), "Nombre de contributions abordant chaque thème (une contribution peut relever de plusieurs thèmes)", fr(s.total) + " contributions")}
        <h3>2.2 Propositions du public</h3>
        ${demandes.length ? `${legendeTableau("Propositions et demandes du public, par fréquence")}<table class="tableau"><thead><tr><th>Proposition</th><th>Nombre</th><th>Contributions</th></tr></thead><tbody>${demandes.slice(0, 25).map((x) => `<tr><td>${esc(x.texte)}</td><td class="num">${fr(x.refs.length)}</td><td class="refs">${refs(x.refs, 8)}</td></tr>`).join("")}</tbody></table>${demandes.length > 25 ? `<p class="note">${fr(demandes.length - 25)} autres demandes figurent dans les fiches des contributions.</p>` : ""}` : '<p class="vide">Aucune proposition relevée dans les fiches d’analyse.</p>'}
        <h3>2.3 Orientation des avis</h3>
        ${positionsAnalysees.some((p) => p.n) ? figure(svgAnneau(positionsAnalysees.filter((p) => p.n).map((p) => ({ libelle: p.libelle, valeur: p.n, couleur: p.couleur })), fr(totalAnalyse), "contributions analysées"), "Orientation des avis exprimés", fr(totalAnalyse) + " contributions analysées") : '<p class="vide">Analyse non encore réalisée.</p>'}`
      );
      const POS_EXPR = POSITIONS.filter((p) => p.cle !== "non analysée");
      section(
        "f-observations",
        "3. Observations du public par thème",
        `<p>Les contributions sont désignées par leur référence au registre, attribuée dans l’ordre chronologique de dépôt. Pour chaque thème, le tableau indique l’orientation de l’avis exprimé et les contributions concernées.</p>
        ${legendeTableau("Orientation des avis par thème")}
        <table class="tableau"><thead><tr><th>Thème</th>${POS_EXPR.map((p) => `<th>${esc(p.libelle)}</th>`).join("")}<th>Total</th></tr></thead><tbody>
        ${themesVus.map((t) => `<tr><td>${esc(t.nom)}</td>${POS_EXPR.map((p) => `<td class="num">${fr(t.positions[p.cle] || 0)}</td>`).join("")}<td class="num"><strong>${fr(t.n)}</strong></td></tr>`).join("")}</tbody></table>
        ${themesVus
          .map((t, k) => {
            const lignesPos = POSITIONS.filter((p) => t.lignes.some((l) => l.position === p.cle)).map((p) => {
              const ids = t.lignes.filter((l) => l.position === p.cle).map((l) => l.e.id);
              return `<tr><td>${pastille(p.cle)}</td><td class="num">${fr(ids.length)}</td><td class="refs">${refs(ids, 14)}</td></tr>`;
            });
            return `<div class="theme"><h3>3.${k + 1} ${esc(t.nom)}</h3><p><strong>${fr(t.n)} contribution${t.n > 1 ? "s" : ""}</strong> (${pct(t.n, s.total)} du total).</p><table class="tableau"><thead><tr><th>Orientation de l’avis</th><th>Nombre</th><th>Contributions</th></tr></thead><tbody>${lignesPos.join("")}</tbody></table></div>`;
          })
          .join("")}`
      );
      section(
        "f-themes-contributions",
        "4. Thèmes par contribution",
        `${legendeTableau("Thèmes abordés par chaque contribution")}
        <table class="tableau"><thead><tr><th>Réf.</th><th>Date</th><th>Canal</th><th>Orientation</th><th>Thèmes</th></tr></thead><tbody>
        ${s.lignes.map((l) => `<tr><td class="num">${lierPlage(l.e.id)}</td><td>${esc(l.date ? dateCourte(l.date) : "—")}</td><td>${esc(l.canal)}</td><td>${pastille(l.position)}</td><td>${esc(l.themes.join(", ") || "—")}</td></tr>`).join("")}</tbody></table>`
      );
      section(
        "f-synthese",
        "5. Synthèse des observations du public",
        `${themesVus
          .map((t, k) => {
            const dem = regrouperListe({ lignes: t.lignes }, "demandes").slice(0, 6);
            const pts = regrouperListe({ lignes: t.lignes }, "points").slice(0, 6);
            const resume = synthese && (synthese.themes || []).find((x) => normaliserQuestion(x.theme || "") === normaliserQuestion(t.nom));
            return `<div class="theme"><h3>5.${k + 1} ${esc(t.nom)}</h3>
              ${resume && resume.resume ? `<p>${esc(resume.resume)}</p>` : `<p>${fr(t.n)} contribution${t.n > 1 ? "s abordent" : " aborde"} ce thème.</p>`}
              ${dem.length ? `<h4>5.${k + 1}.1 Demandes et propositions</h4><ul>${dem.map((x) => `<li>${esc(x.texte)} <span class="refs">[${refs(x.refs, 5)}]</span></li>`).join("")}</ul>` : ""}
              ${pts.length ? `<h4>5.${k + 1}.${dem.length ? 2 : 1} Points à vérifier dans le dossier</h4><ul>${pts.map((x) => `<li>${esc(x.texte)} <span class="refs">[${refs(x.refs, 5)}]</span></li>`).join("")}</ul>` : ""}</div>`;
          })
          .join("")}
        <h3>5.${themesVus.length + 1} Synthèse générale</h3>
        ${synthese && synthese.bilan ? `<p>${esc(synthese.bilan)}</p>` : '<p><span class="a-completer">Synthèse générale du commissaire enquêteur à compléter.</span></p>'}
        ${synthese && (synthese.points_vigilance || []).length ? `<ol>${synthese.points_vigilance.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}`
      );
      const duPublic = questions.filter((q) => !q.ajoutee);
      const duCE = questions.filter((q) => q.ajoutee).map((q, i) => Object.assign({}, q, { num: "CE" + (i + 1) }));
      let nSous = 0;
      section(
        "f-questions",
        "6. Questions au maître d’ouvrage",
        `<p>Les questions ci-dessous sont issues des observations du public, dédoublonnées et classées par thème. La colonne « Réponse du maître d’ouvrage » est à compléter dans la version Word du présent procès-verbal.</p>
        ${prioritaires.length ? `<h3>6.${++nSous} Questions prioritaires</h3><table class="tableau questions"><thead><tr><th>N°</th><th>Question</th>${entetesReponse}</tr></thead><tbody>${prioritaires.map((q) => `<tr><td class="num">${q.num}</td><td>${esc(q.texte)}</td>${cellulesReponse(q)}</tr>`).join("")}</tbody></table>` : ""}
        ${duPublic.length ? `<h3>6.${++nSous} Questions issues des observations du public</h3>${tableauxParTheme("6." + nSous, duPublic)}` : '<p>Le commissaire enquêteur n’adresse pas au maître d’ouvrage de question issue des observations du public.</p>'}`
      );
      section(
        "f-ce",
        "7. Observations du commissaire enquêteur",
        `${duCE.length ? `<table class="tableau questions"><thead><tr><th>N°</th><th>Question du commissaire enquêteur</th><th>Contributions</th>${entetesReponse}</tr></thead><tbody>${duCE.map(ligneQuestion).join("")}</tbody></table>` : '<p class="vide">Aucune question complémentaire du commissaire enquêteur (à ajouter dans la carte « Questions au maître d’ouvrage — votre sélection »).</p>'}
        <div class="signatures-remise">
        <div class="signature">
          <p>Procès-verbal fait à ${infos.lieuRapport ? esc(infos.lieuRapport) : "…………………………"}, le ${tx.dateRapport ? esc(tx.dateRapport) : "…………………………"}</p>
          <p class="qualite">${infos.civilite === "Madame" ? "La" : "Le"} commissaire enquêteur</p>
          <p class="nom">${esc(tx.ce)}</p>
          <div class="cadre-signature">Signature</div>
        </div>
        <div class="signature">
          <p>Procès-verbal reçu le …………………………</p>
          <p class="qualite">Pour le responsable du projet</p>
          <p class="nom">${vide(infos.maitreOuvrage) ? "" : esc(infos.maitreOuvrage)}</p>
          <div class="cadre-signature">Signature</div>
        </div>
        </div>
        ${partie === "rapport" ? `<p class="note">Le texte intégral des observations déposées figure dans le document annexe « ${esc(nomAnnexes)} ».</p>` : partie === "complet" ? `<p class="note">Le texte intégral des observations déposées figure dans les annexes ci-après.</p>` : ""}`
      );
    }

    /* ------------------------------------------------------------------
     * Procès-verbal de synthèse sans observation du public (« néant »)
     * ------------------------------------------------------------------ */
    if (neant) {
      const nomCE = tx.ce || "le commissaire enquêteur";
      const mo = vide(infos.maitreOuvrage) ? "le responsable du projet" : esc(infos.maitreOuvrage);
      const duCE = prioritaires.concat(questions).map((q, i) => Object.assign({}, q, { num: q.prioritaire ? q.num : q.ajoutee ? "CE" + (i + 1 - prioritaires.length) : q.num }));
      const ligne = (th, v) => (vide(v) ? "" : `<tr><th>${th}</th><td>${esc(v).replace(/\n/g, "<br>")}</td></tr>`);
      section(
        "n-preambule",
        "Préambule",
        `<p>Conformément à l’article R.123-18 du code de l’environnement, ${esc(nomCE)}, commissaire enquêteur, rencontre le responsable du projet dans les huit jours suivant la clôture de l’enquête et lui communique le présent procès-verbal de synthèse.</p>
        <div class="encadre"><p><strong>Aucune observation du public.</strong> Pendant toute la durée de l’enquête${tx.periode ? ", " + esc(tx.periode) : ""}, aucune observation écrite ou orale n’a été consignée dans les registres, déposée sur le registre dématérialisé, adressée par courriel ou par courrier, ni recueillie lors des permanences du commissaire enquêteur.</p></div>
        ${duCE.length
          ? `<p>Le commissaire enquêteur adresse néanmoins à ${mo} les questions figurant au chapitre 4. ${finalise ? "" : "Le responsable du projet dispose d’un délai de quinze jours pour produire ses observations éventuelles (art. R.123-18) ; sa réponse est souhaitée datée et signée, au format PDF ainsi qu’au format Word."}</p>`
          : `<p>Le commissaire enquêteur n’adresse pas de question au responsable du projet. Celui-ci dispose d’un délai de quinze jours pour produire ses observations éventuelles (art. R.123-18).</p>`}`
      );
      section(
        "n-deroulement",
        "2. Déroulement de l’enquête",
        `<h3>Information du public et modalités de participation</h3>${legendeTableau("Déroulement de l’enquête")}
        <table class="tableau fiche"><tbody>
          ${ligne("Publicité de l’enquête", infos.publicite)}
          ${ligne("Registres d’enquête papier", infos.registres)}
          ${ligne("Registre dématérialisé", infos.registreElectronique)}
          ${ligne("Autres modalités de dépôt", infos.modalites)}
          <tr><th>Permanences du commissaire enquêteur</th><td>${vide(tx.permanences) ? '<span class="a-completer">à compléter</span>' : esc(tx.permanences).replace(/\n/g, "<br>")}${vide(infos.nbPermanences) ? "" : `<br><strong>${esc(infos.nbPermanences)} permanence${/^1$/.test(String(infos.nbPermanences).trim()) ? "" : "s"} tenue${/^1$/.test(String(infos.nbPermanences).trim()) ? "" : "s"}</strong>`}</td></tr>
          ${vide(infos.reunionsPubliques) ? "" : ligne("Réunion(s) publique(s)", infos.reunionsPubliques)}
          ${ligne("Fréquentation", infos.frequentation)}
          ${ligne("Clôture des registres", infos.clotureRegistres)}
        </tbody></table>
        ${vide(infos.publicite) && vide(infos.registres) && vide(infos.registreElectronique) ? '<p class="note"><span class="a-completer">Complétez dans la fiche de l’enquête le groupe « Déroulement de l’enquête » (publicité, registres, registre dématérialisé, fréquentation, clôture).</span></p>' : ""}`
      );
      const canaux = ["Registre(s) d’enquête papier", "Registre dématérialisé", "Courriel", "Courrier postal", "Dépositions orales lors des permanences"];
      section(
        "n-constat",
        "3. Observations du public",
        `<h3>Bilan de la participation</h3>${legendeTableau("Observations recueillies, par canal de dépôt")}
        <table class="tableau"><thead><tr><th>Canal de dépôt</th><th>Observations</th></tr></thead><tbody>
        ${canaux.map((c) => `<tr><td>${esc(c)}</td><td class="num">0</td></tr>`).join("")}
        <tr class="total"><td><strong>Total</strong></td><td class="num"><strong>0</strong></td></tr></tbody></table>
        <p>Le commissaire enquêteur constate qu’<strong>aucune observation du public</strong> n’a été recueillie pendant l’enquête. Le présent procès-verbal ne comporte donc ni analyse thématique ni question issue des observations du public.</p>`
      );
      section(
        "n-questions",
        "4. Questions du commissaire enquêteur au responsable du projet",
        `<h3>Questions posées</h3>${duCE.length
          ? `<table class="tableau questions"><thead><tr><th>N°</th><th>Question</th>${entetesReponse}</tr></thead><tbody>${duCE.map((q) => `<tr><td class="num">${esc(q.num)}</td><td>${esc(q.texte)}</td>${cellulesReponse(q)}</tr>`).join("")}</tbody></table>`
          : '<p class="vide">Le commissaire enquêteur n’adresse pas de question au responsable du projet.</p>'}
        ${finalise ? `<p>${fin.dateMemoire ? "Réponse du responsable du projet reçue le " + esc(dateCourte(fin.dateMemoire)) + "." : duCE.length ? '<span class="a-completer">Date de réception du mémoire en réponse à compléter.</span>' : ""}</p>` : ""}
        <h3>Signatures</h3>
        <div class="signatures-remise">
        <div class="signature">
          <p>Procès-verbal fait à ${infos.lieuRapport ? esc(infos.lieuRapport) : "…………………………"}, le ${tx.dateRapport ? esc(tx.dateRapport) : "…………………………"}</p>
          <p class="qualite">${infos.civilite === "Madame" ? "La" : "Le"} commissaire enquêteur</p>
          <p class="nom">${esc(tx.ce)}</p>
          <div class="cadre-signature">Signature</div>
        </div>
        <div class="signature">
          <p>Procès-verbal reçu le …………………………</p>
          <p class="qualite">Pour le responsable du projet</p>
          <p class="nom">${vide(infos.maitreOuvrage) ? "" : esc(infos.maitreOuvrage)}</p>
          <div class="cadre-signature">Signature</div>
        </div>
        </div>`
      );
    }

    /* 7. Points de vigilance */
    const vigilance = synthese ? synthese.points_vigilance || [] : [];
    section(
      "s-vigilance",
      "7. Points du dossier à vérifier",
      `${vigilance.length ? `<h3>7.1 Points de vigilance (synthèse générale)</h3><ol>${vigilance.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}
      <h3>${vigilance.length ? "7.2 " : ""}Points à vérifier relevés dans les contributions (${fr(points.length)})</h3>
      ${points.length ? `${legendeTableau("Points du dossier à vérifier, par fréquence")}<table class="tableau"><thead><tr><th>N°</th><th>Point à vérifier</th><th>Contributions</th></tr></thead><tbody>${points.map((x, i) => `<tr><td class="num">${i + 1}</td><td>${esc(x.texte)}</td><td class="refs">${refs(x.refs, 8)}</td></tr>`).join("")}</tbody></table>` : '<p class="vide">—</p>'}
      <h3>${vigilance.length ? "7.3 " : ""}Demandes explicites du public (${fr(demandes.length)})</h3>
      ${demandes.length ? `${legendeTableau("Demandes explicites, par fréquence")}<table class="tableau"><thead><tr><th>N°</th><th>Demande</th><th>Contributions</th></tr></thead><tbody>${demandes.map((x, i) => `<tr><td class="num">${i + 1}</td><td>${esc(x.texte)}</td><td class="refs">${refs(x.refs, 8)}</td></tr>`).join("")}</tbody></table>` : '<p class="vide">—</p>'}
      ${
        finalise
          ? `<div class="encadre validation${valide ? "" : " attente"}"><p><strong>${valide ? "Procès-verbal de synthèse finalisé, validé par " + (infos.civilite === "Madame" ? "la" : "le") + " commissaire enquêteur" + (fin.dateValidation ? " le " + esc(dateLongue(fin.dateValidation)) : "") : "Procès-verbal finalisé en attente de validation par le commissaire enquêteur"}.</strong> ${fin.dateMemoire ? "Mémoire en réponse du responsable du projet reçu le " + esc(dateLongue(fin.dateMemoire)) + ". " : ""}Ce document est destiné à être joint au rapport d’enquête publique.</p></div>
      <div class="signature">
        <p>Fait à ${infos.lieuRapport ? esc(infos.lieuRapport) : "…………………………"}, le ${valide && fin.dateValidation ? esc(dateLongue(fin.dateValidation)) : "…………………………"}</p>
        <p class="qualite">${infos.civilite === "Madame" ? "La" : "Le"} commissaire enquêteur</p>
        <p class="nom">${esc(tx.ce)}</p>
        <div class="cadre-signature">Signature</div>
      </div>`
          : `<div class="signatures-remise">
        <div class="signature">
          <p>Procès-verbal fait à ${infos.lieuRapport ? esc(infos.lieuRapport) : "…………………………"}, le ${tx.dateRapport ? esc(tx.dateRapport) : "…………………………"}</p>
          <p class="qualite">${infos.civilite === "Madame" ? "La" : "Le"} commissaire enquêteur</p>
          <p class="nom">${esc(tx.ce)}</p>
          <div class="cadre-signature">Signature</div>
        </div>
        <div class="signature">
          <p>Procès-verbal reçu le …………………………</p>
          <p class="qualite">Pour le responsable du projet</p>
          <p class="nom">${vide(infos.maitreOuvrage) ? "" : esc(infos.maitreOuvrage)}</p>
          <div class="cadre-signature">Nom, qualité et signature</div>
        </div>
      </div>`
      }`
    );

    /* Annexe A */
    section(
      "s-annexe-a",
      (separe ? "Annexe 1" : "Annexe A") + " — Tableau récapitulatif de l’ensemble des contributions",
      `${legendeTableau("Liste exhaustive des " + fr(s.total) + " contributions")}
      <table class="tableau annexe"><thead><tr><th>Réf.</th><th>Date</th><th>Canal</th><th>Position</th><th>Thèmes</th><th>Résumé neutre</th></tr></thead><tbody>
      ${s.lignes.map((l) => `<tr><td><strong>${lierPlage(l.e.id)}</strong></td><td>${dateCourte(l.date)}</td><td>${esc(l.canal.replace(" (déposition orale)", ""))}</td><td>${pastille(l.position)}</td><td>${esc(l.themes.join(" ; ") || "—")}</td><td>${l.a && l.a.synthese ? esc(l.a.synthese) : esc(String(l.e.objet || l.e.texte || "").slice(0, 220)) + (l.a ? "" : ' <em class="non-analyse">(extrait, non analysée)</em>')}</td></tr>`).join("")}
      </tbody></table>`,
      "a"
    );

    /* Annexe B — rubriques vides omises (pas de « Demandes : — ») ; sans résumé neutre, un extrait du texte. */
    const plein = (x) => Array.isArray(x) && x.some((v) => String(v || "").trim());
    const ficheAnalyse = (l) => {
      const a = l.a;
      const extrait = String(l.e.texte || "").replace(/\s+/g, " ").trim();
      const resume = a.synthese
        ? `<p><strong>Résumé neutre :</strong> ${esc(a.synthese)}</p>`
        : extrait
          ? `<p><strong>Extrait :</strong> ${esc(extrait.slice(0, 400))}${extrait.length > 400 ? "…" : ""}</p>`
          : "";
      const cols = [
        plein(a.demandes) ? `<div><p class="sous-titre-liste">Demandes</p>${liste(a.demandes)}</div>` : "",
        plein(a.questions) ? `<div><p class="sous-titre-liste">Questions au maître d’ouvrage</p>${liste(a.questions)}</div>` : ""
      ].filter(Boolean);
      return resume + (cols.length ? `<div class="colonnes">${cols.join("")}</div>` : "") + (plein(a.points) ? `<p class="sous-titre-liste">Points à vérifier</p>${liste(a.points)}` : "");
    };
    const fiches = s.lignes
      .map(
        (l) => `<article class="fiche-contribution" id="${ancre(l.e.id)}">
        <header><span class="ref">${esc(l.e.id)}</span><span>${esc(l.canal)}</span><span>${l.date ? dateCourte(l.date) : esc(l.e.date || "")}</span>${pastille(l.position)}</header>
        ${l.e.objet ? `<p><strong>Objet :</strong> ${esc(l.e.objet)}</p>` : ""}
        ${l.a ? ficheAnalyse(l) : '<p class="non-analyse">Contribution non encore analysée.</p>'}
        <p><strong>Thèmes (grille) :</strong> ${esc(l.themes.join(" ; ") || "—")}${l.a && (l.a.themes || []).length ? ` — <strong>thèmes relevés par l’analyse :</strong> ${esc(l.a.themes.join(" ; "))}` : ""}</p>
        ${options.textesIntegraux ? `<details open><summary>Texte intégral (version ${d.source === "dossier" ? "traitée" : "anonymisée"})</summary><div class="texte-integral">${esc(l.e.texte || "").replace(/\n/g, "<br>")}</div></details>` : ""}
        ${l.e.pieces && !/pas de pi[eè]ce/i.test(l.e.pieces) ? `<p class="pieces"><strong>Pièces jointes :</strong> ${esc(l.e.pieces)}</p>` : ""}
      </article>`
      )
      .join("");
    section("s-annexe-b", (separe ? "Annexe 2" : "Annexe B") + " — Fiches détaillées des contributions" + (options.textesIntegraux ? " et textes intégraux" : ""), fiches, "a");

    /* Annexe C */
    section(
      "s-annexe-c",
      (separe ? "Annexe A" : "Annexe C") + " — Grille thématique (mots-clés)",
      `<p>Un thème est attribué à une contribution dès que l’un de ses mots-clés apparaît en début de mot dans l’objet ou le texte (sans tenir compte des majuscules). Cette règle, appliquée mécaniquement, rend le classement vérifiable.</p>
      ${legendeTableau("Thèmes et mots-clés")}
      <table class="tableau"><thead><tr><th>Thème</th><th>Mots-clés</th><th>Contributions</th></tr></thead><tbody>
      ${s.themes.map((t) => `<tr><td><strong>${esc(t.nom)}</strong></td><td>${esc(t.mots.join(", "))}</td><td class="num">${fr(t.n)}</td></tr>`).join("")}
      </tbody></table>`
    );

    /* Annexe D — index */
    const ligneIndex = (libelle, ids) => `<tr><td><strong>${esc(libelle)}</strong></td><td class="num">${fr(ids.length)}</td><td class="refs-index">${ids.length ? esc(plages(ids, rangsCourants).join(", ")) : "—"}</td></tr>`;
    section(
      "s-annexe-d",
      (separe ? "Annexe 3" : "Annexe D") + " — Index des contributions",
      `<p>Cet index donne, pour chaque thème et pour chaque position, la liste complète des contributions concernées. Les références consécutives sont regroupées (« O1 à O13 » désigne les contributions O1, O2, … O13).</p>
      ${legendeTableau("Index des contributions par thème")}
      <table class="tableau index"><thead><tr><th>Thème</th><th>Nombre</th><th>Contributions</th></tr></thead><tbody>
      ${s.themes.map((t) => ligneIndex(t.nom, t.lignes.map((l) => l.e.id))).join("")}
      ${ligneIndex("Sans thème identifié", s.sansTheme.map((l) => l.e.id))}
      </tbody></table>
      ${legendeTableau("Index des contributions par position exprimée")}
      <table class="tableau index"><thead><tr><th>Position</th><th>Nombre</th><th>Contributions</th></tr></thead><tbody>
      ${s.parPosition.map((p) => ligneIndex(p.libelle, s.lignes.filter((l) => l.position === p.cle).map((l) => l.e.id))).join("")}
      </tbody></table>
      ${legendeTableau("Index des contributions par canal de dépôt")}
      <table class="tableau index"><thead><tr><th>Canal</th><th>Nombre</th><th>Contributions</th></tr></thead><tbody>
      ${s.parCanal.map(([c]) => ligneIndex(c, s.lignes.filter((l) => l.canal === c).map((l) => l.e.id))).join("")}
      </tbody></table>`,
      "a"
    );

    /* Annexe E — traçabilité */
    section(
      "s-annexe-trace",
      (neant ? "Annexe" : separe ? "Annexe B" : "Annexe E") + " — Traçabilité du document",
      `${legendeTableau("Éléments de traçabilité")}
      <table class="tableau fiche"><tbody>
        <tr><th>Document généré le</th><td>${esc(genere.toLocaleString("fr-FR"))}</td></tr>
        <tr><th>Source des contributions</th><td>${esc(d.libelleSource || d.source || "")}</td></tr>
        <tr><th>Contributions / analysées</th><td>${fr(s.total)} / ${fr(s.analysees)} (${couverture} %)</td></tr>
        <tr><th>Modèle(s) d’IA utilisé(s)</th><td>${esc(s.modeles.join(", ") || "non renseigné")}</td></tr>
        <tr><th>Exécution de l’IA</th><td>${d.externe ? "locale ; service externe autorisé pour les seules contributions anonymisées irréversiblement" : "locale, sur le poste du commissaire enquêteur (aucune transmission à un service extérieur)"}</td></tr>
        <tr><th>Contrôle de la fiche de l’enquête</th><td>${(() => {
          const n = (niv) => controles.filter((c) => c.niveau === niv).length;
          return n("erreur") ? `<span class="a-completer">${n("erreur")} élément(s) obligatoire(s) manquant(s) ou incohérent(s) — document provisoire</span>` : "complet" + (n("alerte") ? ` (${n("alerte")} point(s) d’attention)` : "");
        })()}</td></tr>
        ${separe ? `<tr><th>Document annexe</th><td>« Annexes — Contributions du public » (${esc(nomAnnexes)}) : tableau récapitulatif, fiches détaillées${options.textesIntegraux ? " et textes intégraux" : ""}, index ; même empreinte SHA-256</td></tr>` : ""}
        <tr><th>Questions au maître d’ouvrage</th><td>${fr(questions.length + prioritaires.length)} retenue(s) par le commissaire enquêteur sur ${fr(questionsRelevees.length + prioritairesRelevees.length)} relevée(s)${ajoutees.length ? ", dont " + fr(ajoutees.length) + " ajoutée(s)" : ""}</td></tr>
        ${finalise ? `<tr><th>Mémoire en réponse</th><td>${fin.dateMemoire ? "reçu le " + esc(dateCourte(fin.dateMemoire)) + " — " : ""}${fr(nbRepondues)} réponse(s) sur ${fr(questions.length + prioritaires.length)} question(s)</td></tr><tr><th>Validation du commissaire enquêteur</th><td>${valide ? "validé" + (fin.dateValidation ? " le " + esc(dateCourte(fin.dateValidation)) : "") : '<span class="a-completer">en attente</span>'}</td></tr>` : ""}
        <tr><th>Synthèse générale automatisée</th><td>${synthese ? "oui (sections 5 et 6.1, à valider)" : "non"}</td></tr>
        <tr><th>Empreinte SHA-256 des données</th><td class="empreinte">${esc(d.empreinte || "non calculée")}</td></tr>
        <tr><th>Outil</th><td>Observ’IA version ${esc(outil.version || "?")} — Campus IAlès (logiciel exécuté localement, sans télémétrie)</td></tr>
      </tbody></table>
      <p class="note">L’empreinte SHA-256 est calculée sur les textes traités et les fiches d’analyse utilisés pour établir ce document : toute modification ultérieure de ces données produirait une empreinte différente.</p>`
    );

    if (neant) {
      // Le préambule ouvre le procès-verbal « néant », avant le cadre de l'enquête.
      const i = sections.findIndex((x) => x.includes('id="n-preambule"'));
      if (i > 0) sections.unshift(sections.splice(i, 1)[0]);
    }
    let encartLie = "";
    if (separe) {
      // Le rapport annonce son document annexe ; les annexes renvoient au rapport.
      const lien = (cible, texte) => (cible ? `<a href="${esc(cible)}">${esc(texte)}</a>` : `« ${esc(texte)} »`);
      const encart =
        partie === "rapport"
          ? `<div class="encadre doc-lie"><p><strong>Document annexe.</strong> Les ${fr(s.total)} contributions — tableau récapitulatif, fiches détaillées${options.textesIntegraux ? ", textes intégraux" : ""} et index — figurent dans un document séparé : ${lien(d.lienAnnexes, "Annexes — Contributions du public" + (d.lienAnnexes || d.nomAnnexes ? " (" + (d.lienAnnexes || d.nomAnnexes) + ")" : ""))}. Les références des contributions citées dans ce procès-verbal (« O12 », « E4 »…) renvoient à leur fiche dans ce document. Les deux documents doivent être communiqués ensemble.</p></div>`
          : `<div class="encadre doc-lie"><p><strong>Document principal.</strong> Ces annexes accompagnent le ${lien(d.lienRapport, "procès-verbal de synthèse des observations du public" + (d.lienRapport || d.nomRapport ? " (" + (d.lienRapport || d.nomRapport) + ")" : ""))}, qui présente la participation, les positions, l’analyse thématique et les questions au maître d’ouvrage. Les contributions y sont reproduites dans leur version ${d.source === "dossier" ? "traitée (pseudonymisée ou anonymisée)" : "anonymisée"} ; aucune donnée nominative n’y figure.</p></div>`;
      // Placé à la fin du sommaire (et non seul sur une page).
      encartLie = encart;
    }
    const titreDoc = partie === "annexes" ? "Annexes — Contributions du public" : finalise ? "Procès-verbal de synthèse finalisé" : "Procès-verbal de synthèse";
    const titreCourt = titreDoc + (infos.objet ? " — " + infos.objet : "");
    // Pied de page : document, référence du tribunal administratif, commissaire enquêteur.
    const pied = [titreDoc, vide(infos.decisionNumero) ? "" : "Réf. TA " + infos.decisionNumero, tx.ce ? "Commissaire enquêteur : " + tx.ce : ""].filter(Boolean).join("  ·  ");
    // Figures et tableaux renumérotés dans l'ordre du document (des sections calculées peuvent être écartées).
    let nFig = 0;
    let nTab = 0;
    const joint = sections
      .join("\n")
      .replace(/<strong>Figure \d+\.<\/strong>/g, () => `<strong>Figure ${++nFig}.</strong>`)
      .replace(/<strong>Tableau \d+\.<\/strong>/g, () => `<strong>Tableau ${++nTab}.</strong>`);
    compteurFigure = nFig;
    compteurTableau = nTab;
    const { html: corpsSections, entrees: entreesSommaire } = titresNumerotes(marquerLongs(joint));
    const css = CSS.replace("__PIED__", pied.replace(/["\\]/g, "").slice(0, 150)).replace("__ENTETE__", titreDoc.replace(/["\\]/g, ""));
    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titreCourt)}</title>
<meta name="pied-de-page" content="${esc(pied)}">
<style>${css}</style>
</head>
<body>
<div class="ecran-seulement barre">Pour obtenir le PDF : <strong>Ctrl + P</strong> puis « Enregistrer au format PDF » (format A4, marges par défaut, graphiques d’arrière-plan activés).</div>
<main class="document">
<section class="couverture">
  <div class="bande deco" aria-hidden="true">
    <svg class="motif" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 1120" preserveAspectRatio="xMidYMid slice">${Array.from({ length: 18 }, (_, k) => `<line x1="${-200 + k * 40}" y1="1120" x2="${300 + k * 40}" y2="0" stroke="#FFFFFF" stroke-opacity="${(0.035 + (k % 3) * 0.02).toFixed(3)}" stroke-width="${k % 4 ? 1 : 3}"/>`).join("")}<circle cx="110" cy="250" r="150" fill="none" stroke="#C58A1C" stroke-opacity=".35" stroke-width="1.2"/><circle cx="110" cy="250" r="118" fill="none" stroke="#FFFFFF" stroke-opacity=".12"/></svg>
    <p class="bande-titre">Enquête publique</p>
    <div class="bande-bas">
      ${s.debut ? `<p class="bande-chiffre">${esc(dateCourte(s.debut))}</p><p class="bande-fleche">→</p><p class="bande-chiffre">${esc(dateCourte(s.fin))}</p>` : ""}
      <p class="bande-mention">Code de l’environnement<br>art. L.123-15 et R.123-18</p>
    </div>
  </div>
  <div class="couverture-corps">
    ${provisoire ? '<p class="provisoire">Document provisoire — fiche de l’enquête incomplète</p>' : finalise && !valide && partie !== "annexes" ? '<p class="provisoire">Projet — en attente de validation du commissaire enquêteur</p>' : ""}
    <div class="couverture-haut">
      <p class="lieu-haut">${vide(infos.communes) ? "" : esc(infos.communes)}</p>
      ${vide(infos.decisionNumero) ? "" : `<p class="ref-ta">Tribunal administratif${vide(nomTA(infos.tribunal)) ? "" : " " + esc(deTA(infos.tribunal))}<span class="sep"> — </span><strong>${esc(infos.decisionNumero)}</strong></p>`}
    </div>
    <p class="surtitre">${esc(infos.nature || "Enquête publique")}</p>
    <h1>${esc(titreDoc)}</h1>
    ${partie === "annexes" ? "" : `<p class="sous-titre-doc">${neant ? "Enquête sans observation du public" + (finalise ? " — intégrant la réponse du responsable du projet" + (valide ? ", validé par le commissaire enquêteur" : "") : " — procès-verbal à l’attention du responsable du projet") : finalise ? "des observations du public, intégrant le mémoire en réponse du responsable du projet" + (valide ? " — validé par le commissaire enquêteur" : "") : modeleFin ? "Procès-verbal de fin d’enquête publique — observations du public et questions au responsable du projet" : "des observations du public, à l’attention du responsable du projet"}</p>`}
    <div class="filet"></div>
    <p class="objet">${infos.objet ? esc(infos.objet) : '<span class="a-completer">Objet de l’enquête à compléter</span>'}</p>
    <table class="couverture-infos"><tbody>
      <tr><th>Durée de l’enquête</th><td>${nonVide(tx.periode)}</td></tr>
      <tr><th>Autorité organisatrice</th><td>${nonVide(infos.autorite)}${vide(tx.arrete) ? "" : `<span class="detail">${esc(tx.arrete)}</span>`}</td></tr>
      <tr><th>Responsable du projet</th><td>${nonVide(infos.maitreOuvrage)}</td></tr>
      <tr><th>Désignation</th><td>${nonVide(tx.designation)}</td></tr>
    </tbody></table>
    <div class="chiffres-couverture">
      <div><span>${fr(s.total)}</span>contributions</div>
      ${partie === "annexes" ? `<div><span>${fr(s.analysees)}</span>fiches d’analyse</div>` : neant ? `<div><span>${vide(infos.nbPermanences) ? "—" : esc(infos.nbPermanences)}</span>permanences</div>
      <div><span>${tx.periode && infos.dateDebut && infos.dateFin ? fr(joursEntre(dateSaisie(infos.dateDebut), dateSaisie(infos.dateFin)).length) : "—"}</span>jours d’enquête</div>
      <div><span>${fr(questions.length + prioritaires.length)}</span>questions</div>` : `<div><span>${fr(s.permanences.length)}</span>permanences</div>
      <div><span>${fr(s.themes.filter((t) => t.n).length)}</span>thèmes</div>
      <div><span>${fr(questions.length + prioritaires.length)}</span>questions</div>`}
    </div>
    <div class="auteur-couverture">
      <div>
        <p class="etiquette">Établi par</p>
        <p class="nom">${tx.ce ? esc(tx.ce) : '<span class="a-completer">nom du commissaire enquêteur</span>'}</p>
        <p>${vide(infos.qualite) ? "Commissaire enquêteur" : esc(infos.qualite)}</p>
        ${infos.coordonneesCouverture && tx.coordonnees.length ? `<p class="coordonnees">${tx.coordonnees.map((c) => esc(c).replace(/\n/g, ", ")).join("<br>")}</p>` : ""}
      </div>
      <div class="destinataires">
        <p class="etiquette">Destinataires</p>
        ${finalise || partie === "annexes" ? "" : `<p>${vide(infos.maitreOuvrage) ? "Responsable du projet" : esc(infos.maitreOuvrage)}</p>`}
        <p>${vide(infos.autorite) ? "Autorité organisatrice" : esc(infos.autorite)}</p>
        ${finalise || partie === "annexes" ? `<p>${vide(nomTA(infos.tribunal)) ? "Tribunal administratif" : "Tribunal administratif " + esc(deTA(infos.tribunal))}</p>` : ""}
        <p class="date-couverture">${infos.lieuRapport ? esc(infos.lieuRapport) + ", le " : ""}${esc(tx.dateRapport || dateGeneration)}</p>
      </div>
    </div>
  </div>
</section>
<nav class="sommaire"><h2>Sommaire</h2><ol class="toc">${entreesSommaire.map((e) => `<li class="toc-n${e.niveau}${/^Annexe/.test(e.texte) ? " annexe" : ""}"><a href="#${e.id}"><span class="toc-titre">${esc(e.texte)}</span><span class="toc-pg" data-page-de="${e.id}"></span></a></li>`).join("")}</ol>
<p class="liste-figures">${partie === "annexes" ? `${fr(s.total)} fiches de contribution · ${fr(compteurTableau)} tableaux` : `${fr(compteurFigure)} figures · ${fr(compteurTableau)} tableaux${partie === "rapport" || neant ? "" : ` · ${fr(s.total)} fiches de contribution`}`}</p>${encartLie}</nav>
${corpsSections}
</main>
</body>
</html>`;
  }

  const CSS = `
@page{size:A4;margin:18mm 16mm 20mm 16mm;
  @top-right{content:"__ENTETE__";font:8pt Arial,sans-serif;color:#6B7280}
  @bottom-left{content:"__PIED__";font:8pt Arial,sans-serif;color:#6B7280}
  @bottom-right{content:"Page " counter(page) " / " counter(pages);font:8pt Arial,sans-serif;color:#6B7280}}
@page couverture{margin:0;@top-right{content:none}@bottom-left{content:none}@bottom-right{content:none}}
*{box-sizing:border-box}
html{background:#E9EDF2}
body{margin:0;font:10.5pt/1.5 Arial,Helvetica,sans-serif;color:#1F2937}
.barre{position:sticky;top:0;z-index:2;background:${BLEU};color:#fff;padding:10px 18px;font-size:13px;text-align:center}
.document{max-width:210mm;margin:18px auto;background:#fff;box-shadow:0 2px 14px rgba(0,0,0,.12);padding:0 0 18mm}
.couverture{min-height:297mm;padding:30mm 22mm 20mm;display:flex;flex-direction:column;border-top:14mm solid ${BLEU}}
.surtitre{text-transform:uppercase;letter-spacing:.2em;font-size:11pt;color:#3B6A9E;font-weight:700;margin:0 0 8mm}
.couverture h1{font-size:28pt;line-height:1.15;color:${BLEU};margin:0 0 6mm}
.couverture .objet{font-size:15pt;line-height:1.35;color:#111827;margin:0}
.filet{width:40mm;height:3px;background:#C58A1C;margin:10mm 0}
.couverture-infos{border-collapse:collapse;font-size:10.5pt;width:100%}
.couverture-infos th{text-align:left;color:#4B5563;font-weight:400;padding:2.2mm 6mm 2.2mm 0;width:52mm;vertical-align:top}
.couverture-infos td{padding:2.2mm 0;font-weight:700;color:#111827}
.chiffres-couverture{display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;margin:14mm 0 0}
.chiffres-couverture div{border:1px solid #CBD5E1;border-radius:2mm;padding:4mm;text-align:center;color:#4B5563;font-size:9pt}
.chiffres-couverture span{display:block;font-size:20pt;font-weight:700;color:${BLEU}}
.auteur-couverture{margin-top:auto;border-top:1px solid #CBD5E1;padding-top:6mm;font-size:10.5pt;color:#374151}
.auteur-couverture p{margin:1mm 0}.auteur-couverture .nom{font-size:13pt;font-weight:700;color:#111827}
.provisoire{position:absolute;top:4mm;right:22mm;border:1.5px solid #B5413B;color:#B5413B;font-weight:700;text-transform:uppercase;font-size:8.5pt;letter-spacing:.06em;padding:1.5mm 3mm;margin:0}
.couverture{position:relative}
.couverture .communes{font-size:11.5pt;color:#374151;margin:3mm 0 0}
.couverture-infos .detail{display:block;font-weight:400;color:#4B5563;font-size:9.5pt}
.auteur-couverture{display:grid;grid-template-columns:1.4fr 1fr;gap:8mm}
.coordonnees{font-size:9.5pt;color:#4B5563;margin-top:2mm !important}
.destinataires{border-left:1px solid #CBD5E1;padding-left:6mm;font-size:9.5pt}
.date-couverture{margin-top:4mm !important;font-weight:700;color:#111827}
.refs-index{font-size:8.5pt;line-height:1.45}
.tableau.index td:first-child{width:52mm}
.sommaire,.section{padding:0 20mm}
.sommaire h2,.section h2{font-size:15pt;color:${BLEU};border-bottom:2px solid ${BLEU};padding-bottom:2mm;margin:12mm 0 5mm}
.sommaire ul{list-style:none;padding-left:0;line-height:2.1;font-size:11pt}.sommaire li{border-bottom:1px dotted #CBD5E1}.sommaire li.annexe{font-size:10pt;color:#374151}.sommaire a{color:#1F2937;text-decoration:none}
.liste-figures{color:#6B7280;font-size:9.5pt}
.section h3{font-size:12pt;color:#1F3A5F;margin:7mm 0 2.5mm}
p{margin:0 0 3mm;text-align:justify}
.encadre{border-left:4px solid ${BLEU};background:#F4F7FB;padding:4mm 5mm}
.encadre p:last-child{margin-bottom:0}
.alerte{background:#FFF7E6;border:1px solid #E8C377;padding:3mm 4mm}
.rappel,.note{font-size:9.5pt;color:#4B5563;font-style:italic}
.tuiles{display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;margin:2mm 0 5mm}
.tuile{border:1px solid #CBD5E1;border-top:4px solid ${BLEU};padding:3mm;text-align:center}
.tuile .valeur{display:block;font-size:20pt;font-weight:700;color:${BLEU}}
.tuile .libelle{font-size:9pt;color:#4B5563}
.figure{margin:5mm 0 6mm;padding:4mm;border:1px solid #E2E8F0}
.figure svg{display:block;max-width:100%;height:auto}
figcaption{font-size:9pt;color:#374151;margin-top:2mm}
figcaption .source{display:block;color:#6B7280;font-style:italic}
.legende-tableau{font-size:9pt;color:#374151;margin:5mm 0 1.5mm}
.tableau{width:100%;border-collapse:collapse;font-size:9pt;margin-bottom:4mm}
.tableau th{background:${BLEU};color:#fff;text-align:left;padding:1.8mm 2mm;font-weight:700;vertical-align:bottom}
.tableau td{border-bottom:1px solid #E2E8F0;padding:1.6mm 2mm;vertical-align:top}
.tableau tbody tr:nth-child(even) td{background:#F8FAFC}
.tableau.fiche th{background:#F1F4F8;color:#1F2937;width:62mm;border-bottom:1px solid #E2E8F0}
.tableau .num{text-align:right;white-space:nowrap}
.tableau .total td{font-weight:700;border-top:2px solid ${BLEU}}
.tableau.croise td.num{text-align:center}.tableau.croise td.gris{color:#6B7280;background:#F1F4F8 !important}.tableau.croise td.zero{color:#A0AEC0}
.tableau .groupe td{background:#E7EDF5 !important;font-weight:700;color:${BLEU}}
.tableau.questions td.reponse{width:62mm;height:14mm;background:#fff !important;border-left:1px dotted #CBD5E1}
.tableau.questions td.reponse-remplie{background:#FFFDF6 !important;border-left:2px solid #C58A1C}
.tableau.questions td.appreciation{background:#F4F7FB !important;border-left:2px solid #1F3A5F}
.sous-titre-doc{font-size:12pt;color:#3B6A9E;margin:-3mm 0 6mm}
.validation{border-left-color:#2E7D5B;background:#EEF7F2;margin-top:8mm}.validation.attente{border-left-color:#B5413B;background:#FBEFEE}
.signatures-remise{display:grid;grid-template-columns:1fr 1fr;gap:10mm;margin-top:10mm}.signatures-remise .signature{width:auto;margin:0}
.tableau.annexe{font-size:8pt}
.refs{font-size:8pt;color:#4B5563}
.refs-bloc{font-size:9pt;color:#374151}
.pastille{display:inline-block;padding:.3mm 1.6mm;border-radius:1mm;color:#fff;font-size:7.5pt;font-weight:700;white-space:nowrap}
.a-completer{color:#B5413B;font-style:italic;font-weight:400}
.vide,.non-analyse{color:#6B7280;font-style:italic}
.citation{border-left:3px solid #C58A1C;padding-left:4mm;font-style:italic}
a.lien-fiche{color:#1F4E9A;text-decoration:none;border-bottom:1px dotted #1F4E9A}
.doc-lie{border-left:4px solid ${BLEU};margin-bottom:6mm}.doc-lie a{color:#1F4E9A}
.sous-titre-liste{font-weight:700;margin:2mm 0 1mm;font-size:9.5pt}
ul,ol{margin:0 0 3mm;padding-left:6mm}li{margin-bottom:1mm}
.etapes li{margin-bottom:2mm}
.theme{border-top:1px solid #E2E8F0;padding-top:1mm}
.signature{margin:14mm 0 0 auto;width:80mm;text-align:center}
.signature .qualite{font-weight:700;margin-top:6mm}.signature .nom{font-weight:700}
.cadre-signature{height:26mm;border:1px dashed #CBD5E1;color:#A0AEC0;font-size:8pt;padding-top:2mm}
.fiche-contribution{border:1px solid #CBD5E1;border-radius:1.5mm;padding:3mm 4mm;margin-bottom:4mm;font-size:9.5pt}
.fiche-contribution header{display:flex;gap:4mm;align-items:center;flex-wrap:wrap;border-bottom:1px solid #E2E8F0;padding-bottom:1.5mm;margin-bottom:2mm;color:#4B5563}
.fiche-contribution .ref{font-weight:700;color:${BLEU};font-size:11pt}
.colonnes{display:grid;grid-template-columns:1fr 1fr;gap:5mm}
details summary{font-weight:700;cursor:pointer;margin:1mm 0}
.texte-integral{background:#F8FAFC;border-left:3px solid #CBD5E1;padding:2mm 3mm;font-size:9pt;text-align:justify}
.pieces{font-size:8.5pt;color:#4B5563}
.empreinte{font-family:Consolas,monospace;font-size:8pt;word-break:break-all}
/* ---- Sommaire à 3 niveaux, titres de 3e niveau, paragraphes non coupés (3.18.0) ---- */
.sommaire ol.toc{list-style:none;padding:0;margin:0 0 6mm;font-size:10.5pt;line-height:1.35}
.sommaire ol.toc li{border:0 !important;margin:0;break-inside:avoid}
.sommaire ol.toc a{display:flex;align-items:baseline;color:#1F2937;text-decoration:none;padding:1.2mm 0}
.sommaire ol.toc .toc-titre{flex:0 1 auto}
.sommaire ol.toc a::after{content:"";order:1;flex:1 1 8mm;border-bottom:1px dotted #9AA5B4;margin:0 2mm;transform:translateY(-1mm)}
.sommaire ol.toc .toc-pg{order:2;min-width:7mm;text-align:right;font-variant-numeric:tabular-nums;color:#0B1F3A}
.sommaire ol.toc .toc-pg:empty{min-width:0}
.sommaire ol.toc .toc-n1>a{font-weight:700;color:#0B1F3A;font-size:11pt;margin-top:2.6mm;padding-bottom:1mm}
.sommaire ol.toc .toc-n1>a .toc-pg{font-weight:700}
.sommaire ol.toc .toc-n2>a{padding-left:7mm;font-size:10pt}
.sommaire ol.toc .toc-n3>a{padding-left:14mm;font-size:9pt;color:#4B5563}
.sommaire ol.toc li.annexe>a{color:#374151}
.section h4{font-size:10.5pt;color:#14325C;margin:5mm 0 2mm;padding-left:3mm;border-left:2.5px solid #C58A1C;break-after:avoid}
.section h4 .compte{font-weight:400;color:#6B7280;font-size:9pt}
.visuel,figure{break-inside:avoid}
.groupe-questions:not(.long),.theme:not(.long),table.tableau:not(.long){break-inside:avoid}
.theme>p,.groupe-questions>p{break-after:avoid}
nav.sommaire{break-after:page !important;page-break-after:always}
p,li,figure,.encadre,.visuel,.kpi-carte,blockquote,.citation,.signature,.signatures-remise,.legende-tableau{break-inside:avoid}
p,li{orphans:3;widows:3}
h2,h3,h4,.legende-tableau,.sous-titre-liste{break-after:avoid}
tr{break-inside:avoid}thead{display:table-header-group}
/* ---- Présentation « haut de gamme » (3.17.0) : page de garde, tableau de bord type Power BI ---- */
.couverture{display:grid;grid-template-columns:62mm 1fr;padding:0 !important;border-top:0 !important;min-height:297mm;background:#fff}
.bande{position:relative;overflow:hidden;background:linear-gradient(165deg,#0B1F3A 0%,#14325C 55%,#1F3A5F 100%);color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:22mm 8mm 16mm}
.bande .motif{position:absolute;inset:0;width:100%;height:100%}
.bande-titre{position:relative;writing-mode:vertical-rl;transform:rotate(180deg);font-size:30pt;font-weight:300;letter-spacing:.28em;text-transform:uppercase;margin:0 auto;color:#fff;opacity:.95}
.bande-bas{position:relative;text-align:left}
.bande-chiffre{font-size:15pt;font-weight:700;margin:0;color:#fff;text-align:left}
.bande-fleche{color:#E3B04B;font-size:14pt;margin:0;text-align:left}
.bande-mention{font-size:7.5pt;letter-spacing:.06em;text-transform:uppercase;color:#C9D6E8;margin:8mm 0 0;text-align:left;line-height:1.5}
.couverture-corps{position:relative;display:flex;flex-direction:column;padding:14mm 16mm 12mm 15mm;min-height:297mm;box-sizing:border-box}
.auteur-couverture{margin-top:auto !important}
.couverture-haut{display:flex;justify-content:space-between;align-items:flex-start;gap:6mm;border-bottom:1px solid #E2E8F0;padding-bottom:4mm;margin-bottom:12mm}
.lieu-haut{font-size:9pt;text-transform:uppercase;letter-spacing:.14em;color:#4B5563;margin:0;text-align:left}
.ref-ta{font-size:8pt;color:#4B5563;text-align:right;margin:0;border:1px solid #CBD5E1;border-radius:1.5mm;padding:1.5mm 3mm;white-space:nowrap}
.ref-ta .sep{display:none}.ref-ta strong{display:block;margin-top:.5mm;font-size:10pt;color:#0B1F3A;letter-spacing:.04em}
.couverture .surtitre{color:#A8741A;letter-spacing:.22em;font-size:9.5pt;margin:0 0 4mm}
.couverture h1{font-size:31pt;line-height:1.05;letter-spacing:-.01em;color:#0B1F3A;margin:0 0 3mm;font-weight:800}
.couverture .sous-titre-doc{font-size:12pt;color:#3B6A9E;margin:0;text-align:left}
.couverture .filet{width:28mm;height:3px;background:linear-gradient(90deg,#C58A1C,#E3B04B);margin:6mm 0 5mm}
.couverture .objet{font-size:17pt;line-height:1.3;color:#111827;font-weight:600;margin:0 0 6mm;text-align:left}
.couverture-infos{background:#F7F9FC;border-left:3px solid #1F3A5F}
.couverture-infos th{padding:1.8mm 4mm 1.8mm 5mm !important;font-size:8.5pt;text-transform:uppercase;letter-spacing:.06em;color:#6B7280 !important;width:46mm !important}
.couverture-infos td{padding:1.8mm 4mm 1.8mm 0 !important;font-size:10.5pt}
.chiffres-couverture{grid-template-columns:repeat(4,1fr);gap:3mm;margin:7mm 0 0 !important}
.chiffres-couverture div{background:#0B1F3A;border:0 !important;border-top:3px solid #E3B04B !important;border-radius:2mm;color:#C9D6E8 !important;font-size:8.5pt !important;text-transform:uppercase;letter-spacing:.05em;padding:4mm 2mm !important}
.chiffres-couverture span{color:#fff !important;font-size:22pt !important;letter-spacing:0;text-transform:none;margin-bottom:1mm}
.auteur-couverture{border-top:1px solid #E2E8F0 !important;padding-top:6mm !important}
.auteur-couverture .destinataires p{text-align:left !important}
.auteur-couverture .etiquette{font-size:7.5pt;text-transform:uppercase;letter-spacing:.16em;color:#A8741A;font-weight:700;margin-bottom:2mm !important}
.couverture .provisoire{top:5mm;right:18mm}
.section h2{position:relative;font-size:16pt;color:#0B1F3A;border-bottom:1px solid #CBD5E1 !important;padding:0 0 2.5mm 5mm}
.section h2::before{content:"";position:absolute;left:0;top:1.2mm;bottom:3.2mm;width:2mm;background:linear-gradient(180deg,#C58A1C,#E3B04B);border-radius:1mm}
.section h3{color:#14325C}
.kpi-grille{display:grid;grid-template-columns:repeat(3,1fr);gap:3.5mm;margin:2mm 0 5mm}
.kpi-carte{background:#fff;border:1px solid #E2E8F0;border-top:4px solid #1F3A5F;border-radius:2mm;padding:3.5mm 4mm;box-shadow:0 1.5px 4px rgba(15,30,60,.08)}
.kpi-carte .valeur{display:block;font-size:22pt;font-weight:800;color:#0B1F3A;line-height:1.1}
.kpi-carte .libelle{display:block;font-size:8.5pt;text-transform:uppercase;letter-spacing:.06em;color:#374151;font-weight:700;margin-top:1mm}
.kpi-carte .detail{display:block;font-size:8pt;color:#6B7280;margin-top:.8mm}
.tdb-grille{display:grid;grid-template-columns:1fr 1fr;gap:3.5mm}
.visuel{background:#fff;border:1px solid #E2E8F0;border-radius:2mm;padding:3mm 3.5mm 2.5mm;box-shadow:0 1.5px 4px rgba(15,30,60,.08);break-inside:avoid}
.visuel.large{grid-column:1 / -1}
.visuel-titre{font-size:8.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#14325C;margin:0 0 2mm;padding-bottom:1.5mm;border-bottom:1px solid #EEF2F7;text-align:left}
.visuel svg{display:block;max-width:100%;height:auto}
.tableau.carte-chaleur{font-size:8.5pt;margin:0;width:100%;table-layout:fixed}.tableau.carte-chaleur th:first-child,.tableau.carte-chaleur td:first-child{width:44%}.tableau.carte-chaleur th{font-size:7.5pt;padding:1.2mm 1.5mm;background:#14325C}.tableau.carte-chaleur td{padding:1.1mm 1.5mm}.tableau.carte-chaleur td.num{text-align:center}
.tdb-note{margin-top:3mm}
#s-tableau-de-bord{background:linear-gradient(180deg,#F3F6FA 0,#fff 60mm)}
@media print{
  html,body{background:#fff}
  .ecran-seulement{display:none}
  .document{max-width:none;margin:0;box-shadow:none;padding:0}
  .couverture{page:couverture;height:297mm;min-height:297mm;padding:0 !important;break-after:page;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .kpi-carte,.visuel{box-shadow:none}
  #s-tableau-de-bord{background:none}
  .sommaire{break-after:page;padding:0}
  .section{padding:0}
  .section{break-before:page}
  #s-cadre,#s-methode,#s-positions,#s-vigilance{break-before:auto}
  .section h2{margin-top:0}
  h2,h3,.legende-tableau{break-after:avoid}
  .figure,.tuiles,.signature,.fiche-contribution header,.encadre,tr{break-inside:avoid}
  thead{display:table-header-group}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  a{color:inherit;text-decoration:none}
}`;

  /**
   * Compte rendu de réunion publique (art. R.123-17) : même page de garde que le procès-verbal,
   * corps fourni en HTML (projet Markdown relu par le commissaire enquêteur).
   * d = { infos, reunion: { date, heure, heureFin, lieu, participants }, chiffres: [[valeur, libellé] ×4],
   *       corpsHTML, annexeHTML, fait: { lieu, date } }
   */
  function compteRenduReunion(d) {
    const infos = d.infos || {};
    const tx = textesInfos(infos);
    const re = d.reunion || {};
    const vide = (v) => v == null || !String(v).trim();
    const nonVide = (v) => (vide(v) ? '<span class="a-completer">à compléter</span>' : esc(v));
    const dd = dateSaisie(infos.dateDebut);
    const df = dateSaisie(infos.dateFin);
    const dReu = dateSaisie(re.date);
    const quand = dReu ? dateLongue(dReu) : "";
    const titreDoc = "Compte rendu de la réunion publique";
    const pied = [titreDoc + (quand ? " du " + quand : ""), vide(infos.decisionNumero) ? "" : "Réf. TA " + infos.decisionNumero, tx.ce ? "Commissaire enquêteur : " + tx.ce : ""].filter(Boolean).join("  ·  ");
    const horaires = quand ? quand + (re.heure ? ", de " + re.heure.replace(":", " h ") + (re.heureFin ? " à " + re.heureFin : "") : "") : "";
    const css =
      CSS.replace("__PIED__", pied.replace(/["\\]/g, "").slice(0, 150)).replace("__ENTETE__", titreDoc) +
      `
.cr-corps{padding:0 20mm}
.cr-corps h2{position:relative;font-size:15pt;color:#0B1F3A;border-bottom:1px solid #CBD5E1;padding:0 0 2.5mm 5mm;margin:9mm 0 4mm;break-after:avoid}
.cr-corps h2::before{content:"";position:absolute;left:0;top:1.2mm;bottom:3.2mm;width:2mm;background:linear-gradient(180deg,#C58A1C,#E3B04B);border-radius:1mm}
.cr-corps>h2:first-child{margin-top:0}
.cr-corps em{color:#4B5563}
.cr-corps ul{background:#FFF9EE;border-left:4px solid #C58A1C;padding:3mm 5mm 3mm 10mm;break-inside:avoid}
.cr-corps .tableau td:first-child{white-space:nowrap}
.cr-corps blockquote{margin:0 0 3mm;border-left:3px solid #CBD5E1;padding-left:4mm;color:#4B5563;font-style:italic}
.cr-corps .signature p{text-align:center;margin:0 0 1.5mm}
.cr-corps .signature .nom{margin-top:18mm}
@media print{.cr-corps{padding:0}}
`;
    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titreDoc + (quand ? " du " + quand : ""))}</title>
<meta name="pied-de-page" content="${esc(pied)}">
<style>${css}</style>
</head>
<body>
<div class="ecran-seulement barre">Pour obtenir le PDF : <strong>Ctrl + P</strong> puis « Enregistrer au format PDF » (format A4, marges par défaut, graphiques d’arrière-plan activés).</div>
<main class="document">
<section class="couverture">
  <div class="bande deco" aria-hidden="true">
    <svg class="motif" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 1120" preserveAspectRatio="xMidYMid slice">${Array.from({ length: 18 }, (_, k) => `<line x1="${-200 + k * 40}" y1="1120" x2="${300 + k * 40}" y2="0" stroke="#FFFFFF" stroke-opacity="${(0.035 + (k % 3) * 0.02).toFixed(3)}" stroke-width="${k % 4 ? 1 : 3}"/>`).join("")}<circle cx="110" cy="250" r="150" fill="none" stroke="#C58A1C" stroke-opacity=".35" stroke-width="1.2"/><circle cx="110" cy="250" r="118" fill="none" stroke="#FFFFFF" stroke-opacity=".12"/></svg>
    <p class="bande-titre">Enquête publique</p>
    <div class="bande-bas">
      ${dd && df ? `<p class="bande-chiffre">${esc(dateCourte(dd))}</p><p class="bande-fleche">→</p><p class="bande-chiffre">${esc(dateCourte(df))}</p>` : ""}
      <p class="bande-mention">Code de l’environnement<br>art. R.123-17</p>
    </div>
  </div>
  <div class="couverture-corps">
    <div class="couverture-haut">
      <p class="lieu-haut">${vide(infos.communes) ? "" : esc(infos.communes)}</p>
      ${vide(infos.decisionNumero) ? "" : `<p class="ref-ta">Tribunal administratif${vide(nomTA(infos.tribunal)) ? "" : " " + esc(deTA(infos.tribunal))}<span class="sep"> — </span><strong>${esc(infos.decisionNumero)}</strong></p>`}
    </div>
    <p class="surtitre">${esc(infos.nature || "Enquête publique")}${tx.periode ? " · " + esc(tx.periode) : ""}</p>
    <h1>${esc(titreDoc)}</h1>
    <p class="sous-titre-doc">${quand ? "du " + esc(quand) : '<span class="a-completer">date à compléter</span>'}${vide(re.lieu) ? "" : " — " + esc(re.lieu)}</p>
    <div class="filet"></div>
    <p class="objet">${infos.objet ? esc(infos.objet) : '<span class="a-completer">Objet de l’enquête à compléter</span>'}</p>
    <table class="couverture-infos"><tbody>
      <tr><th>Date et horaires</th><td>${nonVide(horaires)}</td></tr>
      <tr><th>Lieu</th><td>${nonVide(re.lieu)}</td></tr>
      <tr><th>Participants</th><td>${vide(re.participants) ? nonVide("") : "environ " + esc(re.participants) + " personnes"}</td></tr>
      <tr><th>Autorité organisatrice</th><td>${nonVide(infos.autorite)}${vide(tx.arrete) ? "" : `<span class="detail">${esc(tx.arrete)}</span>`}</td></tr>
      <tr><th>Responsable du projet</th><td>${nonVide(infos.maitreOuvrage)}</td></tr>
    </tbody></table>
    <div class="chiffres-couverture">${(d.chiffres || []).map(([v, l]) => `<div><span>${esc(v)}</span>${esc(l)}</div>`).join("")}</div>
    <div class="auteur-couverture">
      <div>
        <p class="etiquette">Établi par</p>
        <p class="nom">${tx.ce ? esc(tx.ce) : '<span class="a-completer">nom du commissaire enquêteur</span>'}</p>
        <p>${vide(infos.qualite) ? "Commissaire enquêteur" : esc(infos.qualite)}</p>
        ${infos.coordonneesCouverture && tx.coordonnees.length ? `<p class="coordonnees">${tx.coordonnees.map((c) => esc(c).replace(/\n/g, ", ")).join("<br>")}</p>` : ""}
      </div>
      <div class="destinataires">
        <p class="etiquette">Destinataires</p>
        <p>${vide(infos.autorite) ? "Autorité organisatrice" : esc(infos.autorite)}</p>
        <p>${vide(infos.maitreOuvrage) ? "Responsable du projet" : esc(infos.maitreOuvrage)}</p>
        <p class="date-couverture">${d.fait && d.fait.lieu ? esc(d.fait.lieu) + ", le " : ""}${esc((d.fait && d.fait.date) || "")}</p>
      </div>
    </div>
  </div>
</section>
<div class="cr-corps">
${d.corpsHTML || ""}
</div>
${d.annexeHTML ? `<section class="section cr-corps" id="s-annexe-cr">\n${d.annexeHTML}\n</section>` : ""}
</main>
</body>
</html>`;
  }

  return { construire, compteRenduReunion, titresNumerotes, pagesDepuisPDF, insererPages, questionsPV, reponsesDepuisDocumentXML, calculer, controler, plages, textesInfos, dateSaisie, canalDe, dateISO, regrouperQuestions, cleQuestion, POSITIONS, CHAMPS, CADRE_DEFAUT };
});
