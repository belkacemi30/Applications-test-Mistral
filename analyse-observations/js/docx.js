"use strict";
/* =========================================================================
 * Export Word (.docx) du procès-verbal de synthèse
 *
 * Convertit le document HTML produit par js/rapport.js (balisage connu et
 * maîtrisé) en document Office Open XML natif : styles de titres (volet de
 * navigation, table des matières Word), tableaux avec ligne d'en-tête répétée,
 * graphiques en images PNG haute définition, en-tête et pied de page avec
 * numérotation « Page X / Y », page de garde sans en-tête.
 *
 * Aucune dépendance : l'archive est assemblée par Formats.creerZIP.
 * Fonctionne dans le navigateur et sous Node.js (tests) ; la conversion des
 * graphiques SVG en PNG est fournie par la fonction `rasteriser`.
 * ========================================================================= */
(function (racine, fabrique) {
  const m = fabrique(typeof module !== "undefined" && module.exports ? require("./formats.js") : racine.Formats);
  if (typeof module !== "undefined" && module.exports) module.exports = m;
  else racine.ExportDOCX = m;
})(typeof self !== "undefined" ? self : this, function (Formats) {
  const BLEU = "1F3A5F";
  const GRIS = "4B5563";
  const LARGEUR = 10092; // largeur utile A4 (marges 16 mm), en vingtièmes de point
  const EMU_CM = 360000;

  /* ------------------------------------------------------------------ analyse du HTML */
  const ENTITES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  const decoder = (s) =>
    s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
      e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITES[e.toLowerCase()] ?? m
    );
  const VIDES = new Set(["br", "meta", "link", "img", "hr", "input"]);
  function attributs(s) {
    const a = {};
    const re = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let m;
    while ((m = re.exec(s))) a[m[1].toLowerCase()] = decoder(m[2] ?? m[3] ?? m[4] ?? "");
    return a;
  }
  /** Arbre minimal { tag, a, enfants } / { texte } ; les <svg> sont conservés bruts. */
  function analyser(html) {
    const racine = { tag: "#racine", a: {}, enfants: [] };
    const pile = [racine];
    const re = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
    let pos = 0;
    let m;
    const courant = () => pile[pile.length - 1];
    while ((m = re.exec(html))) {
      if (m.index > pos) courant().enfants.push({ texte: decoder(html.slice(pos, m.index)) });
      pos = re.lastIndex;
      if (!m[2]) continue;
      const tag = m[2].toLowerCase();
      if (m[1]) {
        for (let i = pile.length - 1; i > 0; i--)
          if (pile[i].tag === tag) {
            pile.length = i;
            break;
          }
        continue;
      }
      if (tag === "svg") {
        const fin = html.indexOf("</svg>", pos);
        const brut = html.slice(m.index, fin + 6);
        courant().enfants.push({ tag, a: attributs(m[3]), brut, enfants: [] });
        re.lastIndex = pos = fin + 6;
        continue;
      }
      if (tag === "style" || tag === "script" || tag === "title") {
        const fin = html.toLowerCase().indexOf("</" + tag + ">", pos);
        re.lastIndex = pos = fin < 0 ? html.length : fin + tag.length + 3;
        continue;
      }
      const n = { tag, a: attributs(m[3]), enfants: [] };
      courant().enfants.push(n);
      if (!VIDES.has(tag) && !/\/\s*$/.test(m[3])) pile.push(n);
    }
    if (pos < html.length) courant().enfants.push({ texte: decoder(html.slice(pos)) });
    return racine;
  }
  const classes = (n) => (n && n.a && n.a.class ? n.a.class.split(/\s+/) : []);
  const a = (n, c) => classes(n).includes(c);
  const texteDe = (n) => (n.texte != null ? n.texte : (n.enfants || []).map(texteDe).join(""));
  function trouver(n, test, res) {
    res = res || [];
    if (n.tag && test(n)) res.push(n);
    for (const e of n.enfants || []) trouver(e, test, res);
    return res;
  }

  /* ------------------------------------------------------------------ XML */
  const x = (s) =>
    String(s == null ? "" : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  function couleur(v) {
    if (!v) return null;
    v = v.trim().toLowerCase();
    let m = /^#([0-9a-f]{3})$/.exec(v);
    if (m) return m[1].split("").map((c) => c + c).join("").toUpperCase();
    m = /^#([0-9a-f]{6})$/.exec(v);
    if (m) return m[1].toUpperCase();
    m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)$/.exec(v);
    if (m) {
      const al = m[4] == null ? 1 : Number(m[4]);
      return [m[1], m[2], m[3]].map((c) => Math.round(Number(c) * al + 255 * (1 - al)).toString(16).padStart(2, "0")).join("").toUpperCase();
    }
    return null;
  }
  function styleCSS(n) {
    const r = {};
    for (const d of String((n.a && n.a.style) || "").split(";")) {
      const i = d.indexOf(":");
      if (i > 0) r[d.slice(0, i).trim().toLowerCase()] = d.slice(i + 1).trim();
    }
    return r;
  }

  /** Propriétés de paragraphe → <w:pPr> (ordre imposé par le schéma). */
  function pPr(p) {
    let s = "";
    if (p.style) s += `<w:pStyle w:val="${p.style}"/>`;
    if (p.keepNext) s += "<w:keepNext/>";
    if (p.keepLines) s += "<w:keepLines/>";
    if (p.saut) s += "<w:pageBreakBefore/>";
    if (p.num) s += `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${p.num}"/></w:numPr>`;
    if (p.bordures) s += `<w:pBdr>${p.bordures}</w:pBdr>`;
    if (p.fond) s += `<w:shd w:val="clear" w:color="auto" w:fill="${p.fond}"/>`;
    if (p.tabs) s += `<w:tabs>${p.tabs}</w:tabs>`;
    if (p.avant != null || p.apres != null || p.interligne) s += `<w:spacing${p.avant != null ? ` w:before="${p.avant}"` : ""}${p.apres != null ? ` w:after="${p.apres}"` : ""}${p.interligne ? ` w:line="${p.interligne}" w:lineRule="auto"` : ""}/>`;
    if (p.gauche || p.droite) s += `<w:ind${p.gauche ? ` w:left="${p.gauche}"` : ""}${p.droite ? ` w:right="${p.droite}"` : ""}/>`;
    if (p.jc) s += `<w:jc w:val="${p.jc}"/>`;
    return s ? `<w:pPr>${s}</w:pPr>` : "";
  }
  /** Propriétés de caractère → <w:rPr>. */
  function rPr(f) {
    let s = "";
    if (f.gras) s += "<w:b/><w:bCs/>";
    if (f.ital) s += "<w:i/><w:iCs/>";
    if (f.couleur) s += `<w:color w:val="${f.couleur}"/>`;
    if (f.taille) s += `<w:sz w:val="${Math.round(f.taille * 2)}"/><w:szCs w:val="${Math.round(f.taille * 2)}"/>`;
    if (f.espace) s += `<w:spacing w:val="${f.espace}"/>`;
    if (f.souligne) s += '<w:u w:val="single"/>';
    if (f.fond) s += `<w:shd w:val="clear" w:color="auto" w:fill="${f.fond}"/>`;
    return s ? `<w:rPr>${s}</w:rPr>` : "";
  }
  // Majuscules écrites en toutes lettres (et non par l'attribut « caps » de Word, qui retire les accents en français).
  const run = (texte, f) => `<w:r>${rPr(f || {})}<w:t xml:space="preserve">${x(f && f.maj ? String(texte).toLocaleUpperCase("fr-FR") : texte)}</w:t></w:r>`;
  const bordure = (cote, coul, ep, espace) => `<w:${cote} w:val="single" w:sz="${ep || 4}" w:space="${espace || 1}" w:color="${coul}"/>`;

  /* ------------------------------------------------------------------ conversion */
  const EN_LIGNE = new Set(["#texte", "strong", "b", "em", "i", "span", "a", "br", "code", "sup", "sub", "small", "u"]);
  const enLigne = (n) => n.texte != null || EN_LIGNE.has(n.tag);
  const SECTIONS_SANS_SAUT = new Set(["s-cadre", "s-methode", "s-positions", "s-vigilance"]);

  function Convertisseur(images) {
    let apresCouverture = false;
    let numeros = 2; // 1 = puces ; listes numérotées : instances suivantes
    const instancesNum = [];
    let idDessin = 0;
    let idSignet = 0;
    const self = { liens: [] };
    /** Lien hypertexte : signet du document (#nom) ou autre fichier (relation externe, chemin relatif). */
    function ouvrirLien(href) {
      const h = String(href || "");
      if (/^#[A-Za-z]\w{0,39}$/.test(h)) return `<w:hyperlink w:anchor="${h.slice(1)}" w:history="1">`;
      const cible = h.split("#")[0];
      if (!cible || /^(javascript|data):/i.test(cible)) return "";
      let lien = self.liens.find((l) => l.cible === cible);
      if (!lien) {
        lien = { cible, rid: "rIdLien" + (self.liens.length + 1) };
        self.liens.push(lien);
      }
      return `<w:hyperlink r:id="${lien.rid}" w:history="1">`;
    }

    /** Formatage de caractère induit par un élément en ligne. */
    function formatEnLigne(n, f) {
      const g = Object.assign({}, f);
      const st = styleCSS(n);
      if (n.tag === "strong" || n.tag === "b") g.gras = true;
      if (n.tag === "em" || n.tag === "i") g.ital = true;
      if (a(n, "a-completer")) Object.assign(g, { couleur: "B5413B", ital: true, gras: false });
      if (a(n, "refs")) Object.assign(g, { couleur: GRIS, taille: Math.min(f.taille || 10.5, 8) });
      if (a(n, "ref")) Object.assign(g, { couleur: BLEU, gras: true, taille: 11 });
      if (a(n, "pastille")) Object.assign(g, { gras: true, taille: 7.5, couleur: couleur(st.color) || "FFFFFF", fond: couleur(st.background) || "8792A2" });
      if (a(n, "source") || a(n, "detail")) Object.assign(g, { couleur: GRIS, ital: a(n, "source"), gras: false, taille: a(n, "detail") ? 9.5 : f.taille });
      if (a(n, "valeur")) Object.assign(g, { taille: 20, gras: true, couleur: BLEU });
      if (a(n, "non-analyse")) Object.assign(g, { couleur: "6B7280", ital: true });
      if (st.color && !a(n, "pastille")) g.couleur = couleur(st.color) || g.couleur;
      return g;
    }
    /** Suite de nœuds en ligne → runs (espaces normalisés comme en HTML). */
    function runs(noeuds, f) {
      const morceaux = [];
      const parcourir = (n, g) => {
        if (n.texte != null) {
          morceaux.push({ t: n.texte.replace(/\s+/g, " "), f: g });
          return;
        }
        if (n.tag === "br") {
          morceaux.push({ br: true });
          return;
        }
        if (n.tag === "a" && n.a.href) {
          const ouverture = ouvrirLien(n.a.href);
          if (ouverture) {
            morceaux.push({ lien: ouverture });
            const h = Object.assign(formatEnLigne(n, g), { couleur: "1F4E9A", souligne: true });
            for (const e of n.enfants) parcourir(e, h);
            morceaux.push({ lien: "</w:hyperlink>" });
            return;
          }
        }
        const h = formatEnLigne(n, g);
        if (a(n, "source") || a(n, "detail")) morceaux.push({ br: true });
        if (a(n, "pastille")) morceaux.push({ t: " ", f: h });
        for (const e of n.enfants) parcourir(e, h);
        if (a(n, "pastille")) morceaux.push({ t: " ", f: h });
      };
      for (const n of noeuds) parcourir(n, f);
      // Espaces de début / fin de paragraphe et autour des sauts de ligne.
      let debut = true;
      for (const m of morceaux) {
        if (m.lien) continue;
        if (m.br) {
          debut = true;
          continue;
        }
        if (debut) m.t = m.t.replace(/^ +/, "");
        if (m.t) debut = / $/.test(m.t);
      }
      for (let i = morceaux.length - 1; i >= 0; i--) {
        if (morceaux[i].br || morceaux[i].lien) continue;
        morceaux[i].t = morceaux[i].t.replace(/ +$/, "");
        if (morceaux[i].t) break;
      }
      return morceaux.map((m) => (m.lien ? m.lien : m.br ? "<w:r><w:br/></w:r>" : m.t ? run(m.t, m.f) : "")).join("");
    }
    const paragraphe = (p, contenu) => `<w:p>${pPr(p || {})}${contenu || ""}</w:p>`;

    /** Contexte de bloc : propriétés de paragraphe et de caractère héritées. */
    function blocs(noeuds, ctx) {
      const out = [];
      let tampon = [];
      const vider = () => {
        if (tampon.some((n) => (n.texte != null ? n.texte.trim() : true))) out.push(paragraphe(ctx.p, runs(tampon, ctx.f)));
        tampon = [];
      };
      for (const n of noeuds) {
        if (enLigne(n)) tampon.push(n);
        else {
          vider();
          out.push(...bloc(n, ctx));
        }
      }
      vider();
      return out;
    }

    function bloc(n, ctx) {
      const c = classes(n);
      const p = (extra) => Object.assign({}, ctx.p, extra);
      const f = (extra) => Object.assign({}, ctx.f, extra);
      if (a(n, "ecran-seulement") || a(n, "deco")) return [];
      switch (n.tag) {
        case "article": {
          // Fiche de contribution : signet (cible des références cliquables).
          const res = conteneur(n, ctx);
          if (n.a.id && /^[A-Za-z]\w{0,39}$/.test(n.a.id) && res.length && res[0].startsWith("<w:p>")) {
            const k = ++idSignet;
            res[0] = res[0].replace(/^<w:p>((?:<w:pPr>[\s\S]*?<\/w:pPr>)?)/, `<w:p>$1<w:bookmarkStart w:id="${k}" w:name="${n.a.id}"/><w:bookmarkEnd w:id="${k}"/>`);
          }
          return res;
        }
        case "#racine":
        case "html":
        case "body":
        case "main":
        case "header":
        case "details":
        case "div":
        case "nav":
        case "section":
        case "figure":
          return conteneur(n, ctx);
        case "head":
          return [];
        case "h1":
          return [paragraphe(p({ style: "Titre", jc: "left" }), runs(n.enfants, {}))];
        case "h2": {
          const saut = ctx.sautH2;
          ctx.sautH2 = false;
          return [paragraphe({ style: "Titre1", saut }, runs(n.enfants, {}))];
        }
        case "h3":
          return [paragraphe({ style: "Titre2" }, runs(n.enfants, {}))];
        case "h4":
          return [paragraphe({ style: "Titre3" }, runs(n.enfants, {}))];
        case "summary":
          return [paragraphe(p({ keepNext: true, jc: "left", avant: 80, apres: 40 }), runs(n.enfants, f({ gras: true })))];
        case "figcaption":
          return [paragraphe({ style: "Legende", jc: "left" }, runs(n.enfants, {}))];
        case "p":
          return [paragrapheClasse(n, ctx)];
        case "ul":
        case "ol":
          return liste(n, ctx);
        case "li":
          return blocs(n.enfants, ctx);
        case "table":
          return [tableau(n, ctx)];
        case "svg":
          return [image(n, ctx)];
        default:
          return conteneur(n, ctx);
      }
    }

    function paragrapheClasse(n, ctx) {
      const c = classes(n);
      const P = Object.assign({}, ctx.p);
      const F = Object.assign({}, ctx.f);
      if (c.includes("visuel-titre")) return paragraphe({ keepNext: true, avant: 200, apres: 60, jc: "left", bordures: bordure("bottom", "E2E8F0", 4, 1) }, runs(n.enfants, { gras: true, couleur: BLEU, taille: 9.5 }));
      if (c.includes("legende-tableau")) return paragraphe({ style: "Legende", keepNext: true, avant: 160, jc: "left" }, runs(n.enfants, {}));
      if (c.includes("surtitre")) return paragraphe({ fond: BLEU, avant: 0, apres: 480, jc: "left" }, runs(n.enfants, { gras: true, maj: true, couleur: "FFFFFF", taille: 11 }));
      if (c.includes("objet")) Object.assign(F, { taille: 15, couleur: "111827" }), Object.assign(P, { jc: "left", apres: 120 });
      if (c.includes("communes")) Object.assign(F, { taille: 11.5, couleur: "374151" }), Object.assign(P, { jc: "left" });
      if (c.includes("provisoire")) return paragraphe({ jc: "right", apres: 200 }, runs(n.enfants, { gras: true, maj: true, couleur: "B5413B", taille: 9 }));
      if (c.includes("alerte")) Object.assign(P, { fond: "FFF7E6", bordures: ["top", "left", "bottom", "right"].map((k) => bordure(k, "E8C377", 6, 4)).join("") });
      if (c.includes("rappel") || c.includes("note")) Object.assign(F, { ital: true, couleur: GRIS, taille: 9.5 });
      if (c.includes("citation")) Object.assign(P, { gauche: 284, bordures: bordure("left", "C58A1C", 18, 8) }), Object.assign(F, { ital: true });
      if (c.includes("sous-titre-liste")) Object.assign(P, { keepNext: true, avant: 60, apres: 40 }), Object.assign(F, { gras: true, taille: 9.5 });
      if (c.includes("refs-bloc")) Object.assign(F, { taille: 9, couleur: "374151" });
      if (c.includes("liste-figures")) Object.assign(F, { taille: 9.5, couleur: "6B7280" });
      if (c.includes("vide") || c.includes("non-analyse")) Object.assign(F, { ital: true, couleur: "6B7280" });
      if (c.includes("pieces")) Object.assign(F, { taille: 8.5, couleur: GRIS });
      if (c.includes("nom")) Object.assign(F, { gras: true, taille: ctx.couverture ? 13 : F.taille });
      if (c.includes("qualite")) Object.assign(F, { gras: true }), Object.assign(P, { avant: 240 });
      if (c.includes("date-couverture")) Object.assign(F, { gras: true }), Object.assign(P, { avant: 160 });
      if (c.includes("coordonnees")) Object.assign(F, { taille: 9.5, couleur: GRIS });
      return paragraphe(P, runs(n.enfants, F));
    }

    function conteneur(n, ctx) {
      const c = classes(n);
      const sous = { p: Object.assign({}, ctx.p), f: Object.assign({}, ctx.f), couverture: ctx.couverture, sautH2: ctx.sautH2 };
      let avant = [];
      let apres = [];
      if (n.tag === "section" && c.includes("section")) {
        sous.sautH2 = !SECTIONS_SANS_SAUT.has(n.a.id);
      }
      if (n.tag === "nav") sous.sautH2 = true;
      if (n.tag === "section" && c.includes("couverture")) return couvertureWord(n);
      if (c.includes("couverture")) {
        sous.couverture = true;
        sous.p = { jc: "left", apres: 80 };
        sous.f = { taille: 10.5 };
      }
      if (c.includes("filet")) return [paragraphe({ droite: 7500, bordures: bordure("bottom", "C58A1C", 18, 1), avant: 120, apres: 360 }, "")];
      if (c.includes("tuiles") || c.includes("chiffres-couverture")) return [grilleTuiles(n, ctx)];
      if (c.includes("kpi-grille")) {
        // Indicateurs du tableau de bord : deux rangées de trois tuiles.
        const cartes = n.enfants.filter((e) => e.tag);
        const rangees = [];
        for (let i = 0; i < cartes.length; i += 3) rangees.push(grilleTuiles(Object.assign({}, n, { enfants: cartes.slice(i, i + 3) }), ctx));
        return rangees;
      }
      if (c.includes("auteur-couverture")) return [grilleColonnes(n.enfants.filter((e) => e.tag), sous, { haut: true })];
      if (c.includes("encadre")) {
        sous.p = Object.assign({}, sous.p, { fond: "F4F7FB", gauche: 113, bordures: bordure("left", BLEU, 24, 6) });
      }
      if (c.includes("fiche-contribution")) {
        sous.f = Object.assign({}, sous.f, { taille: 9.5 });
        sous.p = Object.assign({}, sous.p, { apres: 60 });
        apres = [paragraphe({ apres: 120, bordures: bordure("bottom", "CBD5E1", 4, 1) }, "")];
      }
      if (n.tag === "header" && ctx.p) {
        // En-tête de fiche : référence, canal, date, position sur une ligne.
        const morceaux = [];
        n.enfants.filter((e) => e.tag).forEach((e, i) => {
          if (i) morceaux.push({ texte: "   ·   " });
          morceaux.push(e);
        });
        return [paragraphe({ keepNext: true, avant: 160, apres: 60, bordures: bordure("top", "CBD5E1", 6, 4) }, runs(morceaux, { couleur: GRIS, taille: 9.5 }))];
      }
      if (c.includes("texte-integral")) {
        sous.p = Object.assign({}, sous.p, { fond: "F8FAFC", gauche: 113, bordures: bordure("left", "CBD5E1", 18, 6), jc: "both" });
        sous.f = Object.assign({}, sous.f, { taille: 9 });
        // Les <br> du texte intégral deviennent des paragraphes distincts.
        const lignes = [[]];
        for (const e of n.enfants) {
          if (e.tag === "br") lignes.push([]);
          else lignes[lignes.length - 1].push(e);
        }
        return lignes.map((l) => paragraphe(Object.assign({}, sous.p, { apres: 40 }), runs(l, sous.f)));
      }
      if (c.includes("signature")) {
        sous.p = Object.assign({}, sous.p, { jc: "center", gauche: 5200 });
        avant = [paragraphe({}, ""), paragraphe({}, "")];
      }
      if (c.includes("cadre-signature")) return [paragraphe({ jc: "center", gauche: 5200, avant: 120 }, run("Signature", { couleur: "A0AEC0", taille: 8 })), paragraphe({}, ""), paragraphe({}, ""), paragraphe({}, "")];
      if (c.includes("theme")) avant = [paragraphe({ apres: 0, bordures: bordure("top", "E2E8F0", 4, 1) }, "")];
      if (n.tag === "nav") {
        // Sommaire : titre (hors table des matières), puis champ TOC de Word sur 3 niveaux, avec les entrées
        // déjà écrites (Word recalcule les numéros de page à l'ouverture : « Mettre à jour les champs »).
        const res = [];
        const texteDe = (e) => (!e.tag ? e.texte || "" : (e.enfants || []).map(texteDe).join(""));
        for (const e of n.enfants) {
          if (e.tag === "h2") {
            res.push(paragraphe({ saut: !apresCouverture, keepNext: true, avant: 0, apres: 240, bordures: bordure("bottom", BLEU, 12, 4) }, runs(e.enfants, { gras: true, couleur: BLEU, taille: 15 })));
            apresCouverture = false;
          }
          else if (e.tag === "ol" && a(e, "toc")) {
            const lis = e.enfants.filter((y) => y.tag === "li");
            lis.forEach((li, i) => {
              const niv = a(li, "toc-n3") ? 3 : a(li, "toc-n2") ? 2 : 1;
              const lienA = li.enfants.find((y) => y.tag === "a") || li;
              const spans = (lienA.enfants || []).filter((y) => y.tag === "span");
              const titreT = spans.find((y) => a(y, "toc-titre"));
              const pageT = spans.find((y) => a(y, "toc-pg"));
              let contenu = (i === 0 ? '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>' : "") +
                run(titreT ? texteDe(titreT).trim() : texteDe(li).trim(), niv === 1 ? { gras: true } : {}) +
                "<w:r><w:tab/></w:r>" +
                run(pageT ? texteDe(pageT).trim() : "", niv === 1 ? { gras: true } : {});
              if (i === lis.length - 1) contenu += '<w:r><w:fldChar w:fldCharType="end"/></w:r>';
              res.push(paragraphe({ style: niv === 1 ? "Sommaire" : "Sommaire" + niv }, contenu));
            });
          } else if (e.tag === "ul")
            for (const li of e.enfants.filter((y) => y.tag === "li"))
              res.push(paragraphe({ style: "Sommaire", gauche: a(li, "annexe") ? 284 : 0 }, runs(li.enfants, a(li, "annexe") ? { couleur: "374151", taille: 10 } : {})));
          else if (e.tag) res.push(...bloc(e, sous));
        }
        return res;
      }
      return avant.concat(blocs(n.enfants, sous), apres);
    }

    function liste(n, ctx) {
      let num = 1;
      if (n.tag === "ol") {
        num = numeros++;
        instancesNum.push(num);
      }
      const res = [];
      for (const li of n.enfants.filter((e) => e.tag === "li")) {
        const sous = { p: Object.assign({}, ctx.p, { num, apres: 40, gauche: null }), f: Object.assign({}, ctx.f), couverture: ctx.couverture };
        res.push(...blocs(li.enfants, sous));
      }
      return res;
    }

    /**
     * Page de garde Word identique à celle du PDF : bande bleu nuit à gauche (« Enquête publique » vertical,
     * dates, mention du code), corps à droite. Section propre, sans marges ni en-tête / pied de page.
     */
    function couvertureWord(n) {
      const T = (cls, racine) => {
        const e = trouver(racine || n, (y) => a(y, cls))[0];
        return e ? texteDe(e).replace(/\s+/g, " ").trim() : "";
      };
      const P = (p, contenu) => paragraphe(Object.assign({ apres: 0, avant: 0 }, p), contenu);
      const NUIT = "0B1F3A";
      const OR = "C58A1C";
      const W1 = 3515;
      const W2 = 11906 - W1;
      const MG = 850;
      const MD = 900;
      const WI = W2 - MG - MD;
      const tblSimple = (largeursCol, lignesXML, extra) =>
        `<w:tbl><w:tblPr><w:tblW w:w="${largeursCol.reduce((t, v) => t + v, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${extra || ""}<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${largeursCol.map((l) => `<w:gridCol w:w="${l}"/>`).join("")}</w:tblGrid>${lignesXML}</w:tbl>`;
      const tc = (w, pr, contenu) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${pr || ""}</w:tcPr>${contenu || P({}, "")}</w:tc>`;

      // Bande gauche
      const bande = trouver(n, (y) => a(y, "bande"))[0];
      const chiffresBande = bande ? trouver(bande, (y) => a(y, "bande-chiffre")).map((e) => texteDe(e).trim()) : [];
      const mention = bande ? trouver(bande, (y) => a(y, "bande-mention"))[0] : null;
      const mentionLignes = mention ? mention.enfants.filter((e) => !e.tag).map((e) => e.texte.trim()).filter(Boolean) : [];
      const bandeHaut = tc(
        W1,
        `<w:tcBorders><w:right w:val="single" w:sz="18" w:space="0" w:color="${OR}"/></w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="${NUIT}"/><w:tcMar><w:top w:w="1200" w:type="dxa"/></w:tcMar><w:textDirection w:val="btLr"/><w:vAlign w:val="center"/>`,
        P({ jc: "right" }, `<w:r><w:rPr><w:color w:val="FFFFFF"/><w:spacing w:val="160"/><w:sz w:val="60"/><w:szCs w:val="60"/></w:rPr><w:t xml:space="preserve">${x((T("bande-titre") || "Enquête publique").toLocaleUpperCase("fr-FR"))}</w:t></w:r>`)
      );
      const bandeBas = tc(
        W1,
        `<w:tcBorders><w:right w:val="single" w:sz="18" w:space="0" w:color="${OR}"/></w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="${NUIT}"/><w:tcMar><w:left w:w="560" w:type="dxa"/><w:bottom w:w="900" w:type="dxa"/></w:tcMar><w:vAlign w:val="bottom"/>`,
        (chiffresBande[0] ? P({}, run(chiffresBande[0], { gras: true, couleur: "FFFFFF", taille: 15 })) + P({}, run("→", { couleur: "E3B04B", taille: 14 })) + P({}, run(chiffresBande[1] || "", { gras: true, couleur: "FFFFFF", taille: 15 })) : "") +
          mentionLignes.map((l, i) => P({ avant: i ? 0 : 360 }, run(l, { maj: true, couleur: "C9D6E8", taille: 7.5 }))).join("")
      );

      // Corps : haut (lieu, référence TA)
      const refTA = trouver(n, (y) => a(y, "ref-ta"))[0];
      const refNum = refTA ? texteDe(trouver(refTA, (y) => y.tag === "strong")[0] || { enfants: [] }).trim() : "";
      const refLib = refTA ? texteDe(refTA).replace(refNum, "").replace(/—\s*$/, "").replace(/\s+/g, " ").trim().replace(/\s*—\s*$/, "") : "";
      const wRef = 2900;
      const haut = tblSimple(
        [WI - wRef, wRef],
        `<w:tr>${tc(WI - wRef, '<w:vAlign w:val="top"/>', P({}, run(T("lieu-haut"), { maj: true, couleur: "4B5563", taille: 9 })))}${
          refTA
            ? tc(wRef, `<w:tcBorders>${["top", "left", "bottom", "right"].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>`).join("")}</w:tcBorders><w:tcMar><w:top w:w="60" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>`, P({ jc: "right" }, run(refLib, { couleur: "4B5563", taille: 8 })) + P({ jc: "right" }, run(refNum, { gras: true, couleur: NUIT, taille: 10 })))
            : tc(wRef, "", P({}, ""))
        }</w:tr>`
      );
      const corps = [];
      corps.push(haut, P({ apres: 560, bordures: bordure("bottom", "E2E8F0", 4, 6) }, ""));
      const prov = T("provisoire");
      if (prov) corps.push(P({ apres: 200 }, run(prov, { gras: true, maj: true, couleur: "B5413B", taille: 9 })));
      corps.push(P({ apres: 120 }, `<w:r><w:rPr><w:b/><w:color w:val="A8741A"/><w:spacing w:val="40"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr><w:t xml:space="preserve">${x(T("surtitre").toLocaleUpperCase("fr-FR"))}</w:t></w:r>`));
      const h1 = trouver(n, (y) => y.tag === "h1")[0];
      corps.push(P({ apres: 80, interligne: 228 }, run(h1 ? texteDe(h1).trim() : "", { gras: true, couleur: NUIT, taille: 30 })));
      const st = T("sous-titre-doc");
      if (st) corps.push(P({ apres: 0 }, run(st, { couleur: "3B6A9E", taille: 12 })));
      corps.push(P({ droite: WI - 1300, avant: 240, apres: 300, bordures: bordure("bottom", OR, 24, 1) }, ""));
      corps.push(P({ apres: 280 }, run(T("objet"), { gras: true, couleur: "111827", taille: 15 })));
      // Tableau d'informations (filet bleu nuit à gauche, fond clair)
      const infos = trouver(n, (y) => a(y, "couverture-infos"))[0];
      if (infos) {
        const lignes = trouver(infos, (y) => y.tag === "tr");
        const wTh = 1900;
        const fondInfos = `<w:shd w:val="clear" w:color="auto" w:fill="F4F7FB"/>`;
        corps.push(
          tblSimple(
            [wTh, WI - wTh],
            lignes
              .map((tr, i) => {
                const th = tr.enfants.find((y) => y.tag === "th");
                const td = tr.enfants.find((y) => y.tag === "td");
                const det = td ? trouver(td, (y) => a(y, "detail"))[0] : null;
                const valeur = td ? texteDe(td).replace(det ? texteDe(det) : "", "").replace(/\s+/g, " ").trim() : "";
                const mar = `<w:tcMar><w:top w:w="${i ? 90 : 160}" w:type="dxa"/><w:bottom w:w="${i === lignes.length - 1 ? 160 : 90}" w:type="dxa"/></w:tcMar>`;
                return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${tc(wTh, `<w:tcBorders><w:left w:val="single" w:sz="24" w:space="0" w:color="${NUIT}"/></w:tcBorders>${fondInfos}${mar.replace("<w:tcMar>", '<w:tcMar><w:left w:w="200" w:type="dxa"/>')}`, P({}, run(th ? texteDe(th).trim() : "", { maj: true, couleur: "6B7280", taille: 7.5 })))}${tc(WI - wTh, `${fondInfos}${mar.replace("<w:tcMar>", '<w:tcMar><w:right w:w="160" w:type="dxa"/>')}`, P({}, run(valeur, { gras: true, couleur: "111827", taille: 10 })) + (det ? P({}, run(texteDe(det).trim(), { couleur: "4B5563", taille: 8.5 })) : ""))}</w:tr>`;
              })
              .join("")
          ),
          P({ apres: 360 }, "")
        );
      }
      // Chiffres clés : tuiles bleu nuit, liseré or
      const chiffres = trouver(n, (y) => a(y, "chiffres-couverture"))[0];
      if (chiffres) {
        const cases = chiffres.enfants.filter((y) => y.tag === "div");
        const w = Math.floor(WI / cases.length);
        corps.push(
          `<w:tbl><w:tblPr><w:tblW w:w="${w * cases.length}" w:type="dxa"/><w:tblCellSpacing w:w="50" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="40" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cases.map(() => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cases
            .map((cse) => {
              const v = cse.enfants.find((y) => y.tag === "span");
              const lib = texteDe(cse).replace(v ? texteDe(v) : "", "").trim();
              return tc(w, `<w:tcBorders><w:top w:val="single" w:sz="18" w:space="0" w:color="${OR}"/></w:tcBorders><w:shd w:val="clear" w:color="auto" w:fill="${NUIT}"/><w:tcMar><w:top w:w="140" w:type="dxa"/><w:bottom w:w="140" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/>`, P({ jc: "center" }, run(v ? texteDe(v).trim() : "", { gras: true, couleur: "FFFFFF", taille: 20 })) + P({ jc: "center" }, run(lib, { maj: true, couleur: "C9D6E8", taille: 7 })));
            })
            .join("")}</w:tr></w:tbl>`
        );
      }
      const corpsHaut = tc(W2, `<w:tcMar><w:top w:w="760" w:type="dxa"/><w:left w:w="${MG}" w:type="dxa"/><w:right w:w="${MD}" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/>`, corps.join("") + P({}, ""));

      // Bas : établi par / destinataires
      const auteur = trouver(n, (y) => a(y, "auteur-couverture"))[0];
      const cols = auteur ? auteur.enfants.filter((y) => y.tag) : [];
      const wA = Math.round(WI * 0.56);
      const colonne = (col, i) => {
        const ps = trouver(col, (y) => y.tag === "p");
        const xml = ps
          .map((p) => {
            const t = texteDe(p).replace(/\s+/g, " ").trim();
            if (!t) return "";
            if (a(p, "etiquette")) return P({ apres: 100 }, `<w:r><w:rPr><w:b/><w:color w:val="A8741A"/><w:spacing w:val="30"/><w:sz w:val="15"/><w:szCs w:val="15"/></w:rPr><w:t xml:space="preserve">${x(t.toLocaleUpperCase("fr-FR"))}</w:t></w:r>`);
            if (a(p, "nom")) return P({ apres: 40 }, run(t, { gras: true, couleur: "111827", taille: 12 }));
            if (a(p, "date-couverture")) return P({ avant: 160 }, run(t, { gras: true, couleur: "111827", taille: 9.5 }));
            if (a(p, "coordonnees")) {
              // Une ligne par coordonnée (adresse, téléphone, courriel).
              const lignes = [];
              let cour = "";
              for (const e of p.enfants) {
                if (e.tag === "br") (lignes.push(cour), (cour = ""));
                else cour += texteDe(e);
              }
              lignes.push(cour);
              return lignes.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).map((l, i) => P({ avant: i ? 0 : 80, apres: 20 }, run(l, { couleur: "4B5563", taille: 8.5 }))).join("");
            }
            return P({ apres: 30 }, run(t, { couleur: "374151", taille: 9.5 }));
          })
          .join("");
        return tc(i ? WI - wA : wA, i ? `<w:tcBorders><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tcBorders><w:tcMar><w:left w:w="280" w:type="dxa"/></w:tcMar>` : "", xml || P({}, ""));
      };
      const bas = cols.length
        ? P({ apres: 240, bordures: bordure("top", "E2E8F0", 4, 1) }, "") + tblSimple([wA, WI - wA], `<w:tr>${cols.slice(0, 2).map(colonne).join("")}</w:tr>`) + P({}, "")
        : P({}, "");
      const corpsBas = tc(W2, `<w:tcMar><w:left w:w="${MG}" w:type="dxa"/><w:right w:w="${MD}" w:type="dxa"/><w:bottom w:w="820" w:type="dxa"/></w:tcMar><w:vAlign w:val="bottom"/>`, bas);

      const H1 = 12050;
      const H2 = 3800;
      const couv = `<w:tbl><w:tblPr><w:tblW w:w="11906" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${W1}"/><w:gridCol w:w="${W2}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${H1}" w:hRule="exact"/></w:trPr>${bandeHaut}${corpsHaut}</w:tr><w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${H2}" w:hRule="exact"/></w:trPr>${bandeBas}${corpsBas}</w:tr></w:tbl>`;
      // Fin de la section de couverture (pleine page, sans en-tête ni pied de page).
      const finSection = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr></w:pPr><w:r><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:r></w:p>`;
      apresCouverture = true;
      return [couv + finSection];
    }

    function grilleTuiles(n, ctx) {
      const cellules = n.enfants.filter((e) => e.tag);
      const w = Math.floor(LARGEUR / cellules.length);
      const tc = cellules
        .map((cel) => {
          const valeur = cel.enfants.find((e) => e.tag === "span" && (a(e, "valeur") || !cel.a.class));
          const reste = cel.enfants.filter((e) => e !== valeur);
          return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:tcBorders>${bordure("top", BLEU, 24)}${bordure("left", "CBD5E1")}${bordure("bottom", "CBD5E1")}${bordure("right", "CBD5E1")}</w:tcBorders><w:vAlign w:val="center"/></w:tcPr>${paragraphe({ jc: "center", apres: 0, avant: 80 }, runs(valeur ? valeur.enfants : [], { taille: 20, gras: true, couleur: BLEU }))}${paragraphe({ jc: "center", apres: 80 }, runs(reste, { taille: 9, couleur: GRIS }))}</w:tc>`;
        })
        .join("");
      return `<w:tbl><w:tblPr><w:tblW w:w="${LARGEUR}" w:type="dxa"/><w:tblCellSpacing w:w="60" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cellules.map(() => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${tc}</w:tr></w:tbl>${paragraphe({ apres: 120 }, "")}`;
    }
    function grilleColonnes(colonnes, ctx, o) {
      const largeurs = colonnes.length === 2 ? [Math.round(LARGEUR * 0.58), LARGEUR - Math.round(LARGEUR * 0.58)] : colonnes.map(() => Math.floor(LARGEUR / colonnes.length));
      const tc = colonnes
        .map((col, i) => {
          const contenu = blocs(col.enfants, ctx).join("") || paragraphe({}, "");
          const gauche = i && a(col, "destinataires") ? bordure("left", "CBD5E1", 4, 8) : "";
          return `<w:tc><w:tcPr><w:tcW w:w="${largeurs[i]}" w:type="dxa"/>${gauche ? `<w:tcBorders>${gauche}</w:tcBorders>` : ""}<w:tcMar><w:left w:w="${i ? 220 : 0}" w:type="dxa"/></w:tcMar></w:tcPr>${contenu}</w:tc>`;
        })
        .join("");
      return `<w:p>${pPr({ bordures: bordure("bottom", "CBD5E1", 4, 1), avant: 600, apres: 200 })}</w:p><w:tbl><w:tblPr><w:tblW w:w="${LARGEUR}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${largeurs.map((l) => `<w:gridCol w:w="${l}"/>`).join("")}</w:tblGrid><w:tr>${tc}</w:tr></w:tbl>`;
    }

    /** Largeurs de colonnes : selon le contenu (cellules numériques étroites, colonnes de réponse larges). */
    function largeurs(lignes, nCol, tab) {
      if (a(tab, "fiche") || a(tab, "couverture-infos")) {
        const l0 = Math.round(LARGEUR * (a(tab, "fiche") ? 0.34 : 0.3));
        return [l0, LARGEUR - l0];
      }
      const poids = new Array(nCol).fill(0);
      const nb = new Array(nCol).fill(0);
      for (const l of lignes) {
        let i = 0;
        for (const c of l.cellules) {
          const span = Number(c.a.colspan || 1);
          if (span === 1 && i < nCol) {
            const t = texteDe(c).replace(/\s+/g, " ").trim().length;
            const v = a(c, "reponse") ? 34 : c.tag === "th" ? Math.min(14, t * 0.6) : t;
            poids[i] = Math.max(poids[i], 0) + Math.min(70, v);
            nb[i] += 1;
          }
          i += span;
        }
      }
      const moy = poids.map((p, i) => Math.max(a(tab, "croise") && i ? 9 : 4.5, nb[i] ? p / nb[i] : 8));
      // Largeur minimale : le mot le plus long de la colonne ne doit pas être coupé.
      const mini = new Array(nCol).fill(500);
      const pt = a(tab, "annexe") ? 8 : 9;
      for (const l of lignes) {
        let i = 0;
        for (const c of l.cellules) {
          const span = Number(c.a.colspan || 1);
          if (span === 1 && i < nCol && !a(c, "reponse")) {
            const mots = texteDe(c).split(/\s+/).filter(Boolean);
            const long = Math.max(0, ...mots.map((m) => m.length));
            mini[i] = Math.max(mini[i], Math.min(2600, Math.round(long * pt * 11.5 + 260)));
          }
          i += span;
        }
      }
      const total = moy.reduce((t, v) => t + v, 0);
      let res = moy.map((v) => Math.round((LARGEUR * v) / total));
      for (let tour = 0; tour < 4; tour++) {
        const fixes = res.map((v, i) => v < mini[i]);
        if (!fixes.some(Boolean)) break;
        const pris = res.reduce((t, v, i) => t + (fixes[i] ? mini[i] : 0), 0);
        const libres = res.reduce((t, v, i) => t + (fixes[i] ? 0 : v), 0) || 1;
        res = res.map((v, i) => (fixes[i] ? mini[i] : Math.round((v * (LARGEUR - pris)) / libres)));
      }
      res[res.length - 1] += LARGEUR - res.reduce((t, v) => t + v, 0);
      return res;
    }

    function tableau(tab, ctx) {
      const lignes = [];
      const collecter = (n, entete) => {
        for (const e of n.enfants) {
          if (e.tag === "thead") collecter(e, true);
          else if (e.tag === "tbody" || e.tag === "tfoot") collecter(e, false);
          else if (e.tag === "tr") lignes.push({ tr: e, entete, cellules: e.enfants.filter((c) => c.tag === "td" || c.tag === "th") });
        }
      };
      collecter(tab, false);
      const nCol = Math.max(1, ...lignes.map((l) => l.cellules.reduce((t, c) => t + Number(c.a.colspan || 1), 0)));
      const L = largeurs(lignes, nCol, tab);
      const sansBordure = a(tab, "couverture-infos");
      const taille = a(tab, "annexe") ? 8 : sansBordure ? 10.5 : 9;
      let rangCorps = 0;
      // Ne pas scinder : un tableau court reste d'un bloc (et avec son titre) ; un long garde au moins ses premières lignes.
      const garderTout = lignes.length <= 28;
      const rangees = lignes
        .map((l, iLigne) => {
          const garder = garderTout ? iLigne < lignes.length - 1 : iLigne < 3;
          const pair = !l.entete && rangCorps++ % 2 === 1;
          let col = 0;
          const cellules = l.cellules
            .map((c) => {
              const span = Number(c.a.colspan || 1);
              const w = L.slice(col, col + span).reduce((t, v) => t + v, 0);
              col += span;
              const st = styleCSS(c);
              const entete = l.entete || (c.tag === "th" && !sansBordure);
              let fond = null;
              let F = { taille };
              if (entete && l.entete) (fond = BLEU), (F = { taille, gras: true, couleur: "FFFFFF" });
              else if (c.tag === "th" && a(tab, "fiche")) (fond = "F1F4F8"), (F = { taille, gras: true, couleur: "1F2937" });
              else if (c.tag === "th" && sansBordure) F = { taille, couleur: GRIS };
              else if (sansBordure) F = { taille, gras: true, couleur: "111827" };
              if (a(l.tr, "groupe")) (fond = "E7EDF5"), (F = { taille, gras: true, couleur: BLEU });
              if (a(l.tr, "total")) F.gras = true;
              if (a(c, "gris")) (fond = "F1F4F8"), (F.couleur = "6B7280");
              if (a(c, "zero")) F.couleur = "A0AEC0";
              if (!fond && pair && !sansBordure && !a(c, "reponse")) fond = "F8FAFC";
              if (st.background) fond = couleur(st.background) || fond;
              if (st.color) F.couleur = couleur(st.color) || F.couleur;
              const jc = a(c, "num") ? (a(tab, "croise") ? "center" : "right") : "left";
              const contenu = blocs(c.enfants, { p: { jc, apres: 0, avant: 0, keepNext: garder }, f: F }).join("") || paragraphe({ apres: 0, keepNext: garder }, "");
              const bords = sansBordure ? "" : a(l.tr, "total") ? `<w:tcBorders>${bordure("top", BLEU, 12)}</w:tcBorders>` : a(c, "reponse") ? `<w:tcBorders>${bordure("left", "CBD5E1", 4)}</w:tcBorders>` : "";
              return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${bords}${fond ? `<w:shd w:val="clear" w:color="auto" w:fill="${fond}"/>` : ""}${l.entete ? '<w:vAlign w:val="bottom"/>' : ""}</w:tcPr>${contenu}</w:tc>`;
            })
            .join("");
          return `<w:tr><w:trPr><w:cantSplit/>${l.entete ? "<w:tblHeader/>" : ""}</w:trPr>${cellules}</w:tr>`;
        })
        .join("");
      const bordures = sansBordure ? "" : `<w:tblBorders>${bordure("bottom", "E2E8F0")}${bordure("insideH", "E2E8F0")}</w:tblBorders>`;
      const marges = sansBordure ? '<w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar>' : '<w:tblCellMar><w:top w:w="30" w:type="dxa"/><w:left w:w="85" w:type="dxa"/><w:bottom w:w="30" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar>';
      return `<w:tbl><w:tblPr><w:tblW w:w="${LARGEUR}" w:type="dxa"/>${bordures}<w:tblLayout w:type="fixed"/>${marges}<w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr><w:tblGrid>${L.map((v) => `<w:gridCol w:w="${v}"/>`).join("")}</w:tblGrid>${rangees}</w:tbl>${paragraphe({ apres: 80 }, "")}`;
    }

    function image(n) {
      const img = images.get(n);
      if (!img) return "";
      const id = ++idDessin;
      const cx = Math.round(img.largeurCm * EMU_CM);
      const cy = Math.round(cx * (img.h / img.w));
      const alt = x(n.a["aria-label"] || "Figure " + id);
      return paragraphe(
        { jc: "center", keepNext: true, avant: 120, apres: 60 },
        `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figure ${id}" descr="${alt}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${img.nom}" descr="${alt}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${img.rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
      );
    }

    self.corps = (arbre) => blocs(arbre.enfants, { p: { jc: "both" }, f: {} }).join("");
    self.instancesNum = () => instancesNum;
    return self;
  }

  /* ------------------------------------------------------------------ parties fixes */
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const NS_DOC =
    NS + ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const ENTETE_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  function styles() {
    const titre = (id, nom, taille, extra, niveau) =>
      `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nom}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/>${extra || ""}${niveau != null ? `<w:outlineLvl w:val="${niveau}"/>` : ""}</w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="${BLEU}"/><w:sz w:val="${taille * 2}"/><w:szCs w:val="${taille * 2}"/></w:rPr></w:style>`;
    return `${ENTETE_XML}<w:styles ${NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:color w:val="1F2937"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="fr-FR" w:eastAsia="fr-FR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:keepLines/><w:widowControl/></w:pPr></w:style>
${titre("Titre", "Title", 28, '<w:spacing w:before="120" w:after="240"/>')}
${titre("Titre1", "heading 1", 15, `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="${BLEU}"/></w:pBdr><w:spacing w:before="360" w:after="200"/>`, 0)}
${titre("Titre2", "heading 2", 12, '<w:spacing w:before="280" w:after="100"/>', 1)}
${titre("Titre3", "heading 3", 10.5, '<w:pBdr><w:left w:val="single" w:sz="18" w:space="6" w:color="C58A1C"/></w:pBdr><w:spacing w:before="220" w:after="80"/><w:ind w:left="120"/>', 2)}
<w:style w:type="paragraph" w:styleId="Legende"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="60" w:after="160"/></w:pPr><w:rPr><w:color w:val="374151"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Sommaire"><w:name w:val="toc 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="39"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${LARGEUR}"/></w:tabs><w:spacing w:before="140" w:after="40"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="${BLEU}"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Sommaire2"><w:name w:val="toc 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="39"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${LARGEUR}"/></w:tabs><w:spacing w:after="30"/><w:ind w:left="400"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Sommaire3"><w:name w:val="toc 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="39"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${LARGEUR}"/></w:tabs><w:spacing w:after="20"/><w:ind w:left="800"/></w:pPr><w:rPr><w:color w:val="4B5563"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="EnTete"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="PiedDePage"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableauNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;
  }
  function numerotation(instances) {
    const niveau = (fmt, texte) =>
      `<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${texte}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="397" w:hanging="284"/></w:pPr>${fmt === "bullet" ? '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr>' : ""}</w:lvl>`;
    return `${ENTETE_XML}<w:numbering ${NS}>
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/>${niveau("bullet", "•")}</w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/>${niveau("decimal", "%1.")}</w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
${instances.map((i) => `<w:num w:numId="${i}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("\n")}
</w:numbering>`;
  }
  const champ = (code) =>
    `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const entete = (titre) => `${ENTETE_XML}<w:hdr ${NS}><w:p><w:pPr><w:pStyle w:val="EnTete"/><w:jc w:val="right"/></w:pPr>${run(titre)}</w:p></w:hdr>`;
  const pied = (texte) =>
    `${ENTETE_XML}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="PiedDePage"/><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="CBD5E1"/></w:pBdr><w:tabs><w:tab w:val="right" w:pos="${LARGEUR}"/></w:tabs></w:pPr>${run(texte)}<w:r><w:tab/></w:r>${run("Page ")}${champ("PAGE")}${run(" / ")}${champ("NUMPAGES")}</w:p></w:ftr>`;

  /* ------------------------------------------------------------------ assemblage */
  /**
   * html → Promise<Uint8Array> (.docx).
   * options.rasteriser(svg, largeurPx, hauteurPx) → Promise<Uint8Array PNG>.
   */
  async function versDOCX(html, options) {
    const o = Object.assign({ rasteriser: null }, options);
    const arbre = analyser(html);
    const titre = (/<title>([\s\S]*?)<\/title>/i.exec(html) || [])[1];
    const titreDoc = titre ? decoder(titre).trim() : "Procès-verbal de synthèse";
    // Graphiques : conversion préalable (asynchrone) en PNG.
    const svgs = trouver(arbre, (n) => n.tag === "svg");
    const images = new Map();
    const medias = [];
    let i = 0;
    for (const n of svgs) {
      const vb = String(n.a.viewbox || "").split(/[\s,]+/).map(Number);
      const w = vb[2] || 680;
      const h = vb[3] || 300;
      if (!o.rasteriser) continue;
      let png;
      try {
        png = await o.rasteriser(n.brut, w, h);
      } catch (e) {
        png = null;
      }
      if (!png) continue;
      i += 1;
      const nom = "graphique" + i + ".png";
      images.set(n, { nom, rid: "rIdImg" + i, w, h, largeurCm: Math.min(16.5, 16.5 * (w / 680)) });
      medias.push({ nom: "word/media/" + nom, contenu: png, rid: "rIdImg" + i });
    }
    const conv = Convertisseur(images);
    const corps = conv.corps(arbre);
    const metaPied = (/<meta name="pied-de-page" content="([^"]*)"/i.exec(html) || [])[1];
    const piedBrut = metaPied ? decoder(metaPied).trim() : titreDoc;
    const piedTexte = piedBrut.length > 120 ? piedBrut.slice(0, 119) + "…" : piedBrut;
    const document = `${ENTETE_XML}<w:document ${NS_DOC}><w:body>${corps}<w:sectPr><w:headerReference w:type="default" r:id="rIdEntete"/><w:footerReference w:type="default" r:id="rIdPied"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1077" w:right="907" w:bottom="1134" w:left="907" w:header="510" w:footer="510" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr></w:body></w:document>`;
    const maintenant = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const fichiers = [
      {
        nom: "[Content_Types].xml",
        contenu: `${ENTETE_XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`
      },
      {
        nom: "_rels/.rels",
        contenu: `${ENTETE_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`
      },
      {
        nom: "docProps/core.xml",
        contenu: `${ENTETE_XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(titreDoc)}</dc:title><dc:subject>Procès-verbal de synthèse des observations du public — enquête publique</dc:subject><dc:language>fr-FR</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${maintenant}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${maintenant}</dcterms:modified></cp:coreProperties>`
      },
      {
        nom: "docProps/app.xml",
        contenu: `${ENTETE_XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Kit Analyse des observations — Campus IAlès</Application></Properties>`
      },
      {
        nom: "word/_rels/document.xml.rels",
        contenu: `${ENTETE_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdEntete" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/><Relationship Id="rIdPied" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${medias.map((m) => `<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.nom.split("/").pop()}"/>`).join("")}${conv.liens.map((l) => `<Relationship Id="${l.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${x(l.cible)}" TargetMode="External"/>`).join("")}</Relationships>`
      },
      { nom: "word/document.xml", contenu: document },
      { nom: "word/styles.xml", contenu: styles() },
      { nom: "word/numbering.xml", contenu: numerotation(conv.instancesNum()) },
      {
        nom: "word/settings.xml",
        contenu: `${ENTETE_XML}<w:settings ${NS}><w:zoom w:percent="100"/><w:updateFields w:val="true"/><w:defaultTabStop w:val="708"/><w:hyphenationZone w:val="425"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><w:themeFontLang w:val="fr-FR"/></w:settings>`
      },
      { nom: "word/header1.xml", contenu: entete(titreDoc.split(" — ")[0] || "Procès-verbal de synthèse") },
      { nom: "word/footer1.xml", contenu: pied(piedTexte) }
    ].concat(medias.map((m) => ({ nom: m.nom, contenu: m.contenu })));
    return Formats.creerZIP(fichiers);
  }

  /** Conversion SVG → PNG dans le navigateur (canevas, résolution ×3 pour l'impression). */
  function rasteriserNavigateur(svg, w, h) {
    return new Promise((resoudre, rejeter) => {
      const echelle = 3;
      const source = svg.replace(/<svg\b([^>]*)>/, (m, attrs) => `<svg${attrs.replace(/\swidth="[^"]*"/, "").replace(/\sheight="[^"]*"/, "")} width="${w}" height="${h}">`);
      const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = Math.round(w * echelle);
          c.height = Math.round(h * echelle);
          const g = c.getContext("2d");
          g.fillStyle = "#ffffff";
          g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(async (b) => {
            if (!b) return rejeter(new Error("conversion du graphique impossible"));
            resoudre(new Uint8Array(await b.arrayBuffer()));
          }, "image/png");
        } catch (e) {
          URL.revokeObjectURL(url);
          rejeter(e);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        rejeter(new Error("graphique illisible"));
      };
      img.src = url;
    });
  }

  return { versDOCX, rasteriserNavigateur, analyser };
});
