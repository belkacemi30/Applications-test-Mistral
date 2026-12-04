"use strict";
/*
 * Formats d’import / export du kit — sans aucune bibliothèque externe (fonctionnement hors ligne).
 *  - CSV (préconisé) : UTF-8 avec BOM, séparateur « ; », guillemets doublés, retours à la ligne protégés.
 *  - XLSX : classeur Office Open XML minimal (cellules texte, en-tête en gras, retour à la ligne).
 *  - ZIP  : archive « stockée » (sans compression) avec CRC-32, utilisée pour XLSX et l’export TXT multi-fichiers.
 *  - JSON, TXT.
 *  - Import : CSV (séparateur et encodage UTF-8 / Windows-1252 détectés), XLSX (première feuille), JSON, TXT ;
 *    correspondance des colonnes automatique (en-têtes Publilégal reconnus) ou choisie par l’utilisateur.
 */
(function (racine, fabrique) {
  const F = fabrique();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = F;
  } else {
    racine.Formats = F;
  }
})(typeof self !== "undefined" ? self : this, function () {
  const BOM = "﻿";

  /* ------------------------------ CSV ------------------------------ */
  function echapperCSV(v) {
    const s = v == null ? "" : String(v);
    return /[";\n\r]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /** colonnes : [{ cle, titre }] ; lignes : objets. */
  function versCSV(colonnes, lignes) {
    const entete = colonnes.map((c) => echapperCSV(c.titre)).join(";");
    const corps = lignes.map((l) => colonnes.map((c) => echapperCSV(l[c.cle])).join(";"));
    return BOM + [entete].concat(corps).join("\r\n") + "\r\n";
  }

  /** Lecture CSV robuste (guillemets, retours à la ligne dans les champs). */
  function lireCSV(texte) {
    let t = String(texte || "").replace(/^﻿/, "");
    const premiereLigne = t.split(/\r?\n/, 1)[0] || "";
    const compte = (c) => (premiereLigne.match(new RegExp(c === "\t" ? "\t" : "\\" + c, "g")) || []).length;
    const sep = [";", ",", "\t"].sort((a, b) => compte(b) - compte(a))[0];
    const lignes = [];
    let champ = "";
    let ligne = [];
    let entreGuillemets = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (entreGuillemets) {
        if (c === '"') {
          if (t[i + 1] === '"') {
            champ += '"';
            i++;
          } else {
            entreGuillemets = false;
          }
        } else {
          champ += c;
        }
      } else if (c === '"' && champ === "") {
        entreGuillemets = true;
      } else if (c === sep) {
        ligne.push(champ);
        champ = "";
      } else if (c === "\n" || c === "\r") {
        if (c === "\r" && t[i + 1] === "\n") i++;
        ligne.push(champ);
        champ = "";
        if (ligne.some((x) => x !== "")) lignes.push(ligne);
        ligne = [];
      } else {
        champ += c;
      }
    }
    if (champ !== "" || ligne.length) {
      ligne.push(champ);
      if (ligne.some((x) => x !== "")) lignes.push(ligne);
    }
    if (!lignes.length) return { colonnes: [], lignes: [], separateur: sep };
    const colonnes = lignes[0].map((x) => x.trim());
    return {
      colonnes,
      separateur: sep,
      lignes: lignes.slice(1).map((l) => {
        const o = {};
        colonnes.forEach((c, k) => (o[c] = l[k] == null ? "" : l[k]));
        return o;
      })
    };
  }

  /* --------------------- Correspondance des colonnes --------------------- */
  /*
   * Champs reconnus à l’import. Seul « texte » est obligatoire ; « reference », « date » et
   * « auteur » sont recommandés. Les noms d’en-têtes de Publilégal sont reconnus tels quels.
   * Les colonnes non retenues (adresse IP, état, réponse du MO…) ne sont jamais importées.
   */
  const CHAMPS_IMPORT = [
    { cle: "texte", libelle: "Texte de l’observation", obligatoire: true, noms: ["texte de la contribution", "texte", "observation", "contribution", "contenu", "message", "commentaire", "description", "texte de l observation"] },
    { cle: "reference", libelle: "Référence (identifiant)", recommande: true, noms: ["id unique", "reference", "ref", "id", "identifiant", "numero", "n°", "no", "num"] },
    { cle: "date", libelle: "Date de dépôt", recommande: true, noms: ["date de depot", "date", "depot", "date depot", "date de reception"] },
    { cle: "auteur", libelle: "Auteur (nom et prénom)", recommande: true, max: 2, noms: ["nom", "prenom", "auteur", "contributeur", "deposant", "identite", "signataire", "nom prenom", "prenom nom", "nom et prenom"] },
    { cle: "organisme", libelle: "Organisme (personne morale)", noms: ["organisme", "structure", "association", "societe", "entreprise", "raison sociale", "collectivite", "organisation"] },
    { cle: "objet", libelle: "Objet", noms: ["objet de la contribution", "objet", "sujet", "titre", "intitule"] },
    { cle: "lieu", libelle: "Adresse / ville / code postal du déposant", max: 3, noms: ["adresse", "ville", "code postal", "commune", "cp", "lieu", "localite"] },
    { cle: "emplacement", libelle: "Emplacement concerné", noms: ["emplacement deposant", "emplacement", "localisation", "secteur", "lieu concerne", "situation"] },
    { cle: "parcelle", libelle: "Référence parcellaire", noms: ["reference parcellaire", "references parcellaires", "parcelle", "parcelles", "cadastre", "references cadastrales", "reference cadastrale"] },
    { cle: "themeDeclare", libelle: "Thématique déclarée", noms: ["thematique s deposant", "thematique s", "thematiques", "thematique", "theme", "themes", "rubrique"] },
    { cle: "pieces", libelle: "Pièces jointes (nombre seulement)", noms: ["piece s jointes", "piece s jointe s", "pieces jointes", "piece jointe", "pj", "documents joints", "annexes"] },
    { cle: "canal", libelle: "Provenance (canal de dépôt)", noms: ["provenance", "canal", "mode de depot", "source", "origine"] },
    { cle: "typologie", libelle: "Typologie du déposant", noms: ["typologie du deposant", "typologie", "type de deposant", "categorie de deposant", "qualite"] }
  ];
  // Colonnes jamais proposées automatiquement (traces techniques ou données de suivi sans intérêt pour l’analyse).
  const COLONNES_EXCLUES = /^(adresse ip|ip( |$)|ip ville|ip region|ip pays|etat|attributaire|reponse du mo|avis ce|envoi au mo)/;

  function normaliserNom(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9°]+/g, " ")
      .trim();
  }

  /** { champ: [colonnes…] } — d’abord les correspondances exactes, puis les débuts de nom. */
  function correspondreColonnes(colonnes) {
    const res = {};
    const prises = new Set();
    const norm = colonnes.map((c) => normaliserNom(c));
    const ajouter = (champ, i) => {
      res[champ.cle] = (res[champ.cle] || []).concat(colonnes[i]);
      prises.add(i);
    };
    for (const champ of CHAMPS_IMPORT) {
      const cibles = champ.noms.map(normaliserNom);
      for (const cible of cibles) {
        const i = norm.findIndex((n, k) => !prises.has(k) && n === cible);
        if (i >= 0 && (res[champ.cle] || []).length < (champ.max || 1)) ajouter(champ, i);
      }
    }
    for (const champ of CHAMPS_IMPORT) {
      if (res[champ.cle]) continue;
      const cibles = champ.noms.map(normaliserNom);
      const i = norm.findIndex((n, k) => !prises.has(k) && !COLONNES_EXCLUES.test(n) && cibles.some((c) => n.startsWith(c + " ")));
      if (i >= 0) ajouter(champ, i);
    }
    // Ordre des colonnes du fichier (ex. « Nom » puis « Prénom »).
    for (const cle of Object.keys(res)) res[cle].sort((a, b) => colonnes.indexOf(a) - colonnes.indexOf(b));
    return res;
  }

  /* ----------------------- Décodage des fichiers texte ----------------------- */
  /** UTF-8 si le contenu est valide, sinon Windows-1252 (CSV « ANSI » enregistré par Excel). */
  function decoderTexte(octets) {
    const u8 = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    try {
      return { texte: new TextDecoder("utf-8", { fatal: true }).decode(u8).replace(/^﻿/, ""), encodage: "UTF-8" };
    } catch (e) {
      return { texte: new TextDecoder("windows-1252").decode(u8), encodage: "Windows-1252 (ANSI)" };
    }
  }

  /* ----------------------------- Lecture XLSX ----------------------------- */
  async function inflerBrut(donnees) {
    if (typeof DecompressionStream === "undefined") throw new Error("lecture XLSX non prise en charge par ce navigateur : enregistrez le classeur en CSV UTF-8");
    const flux = new Blob([donnees]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(flux).arrayBuffer());
  }

  /** Lit les entrées d’une archive ZIP (répertoire central) : { nom: Uint8Array } à la demande. */
  function lireZIP(octets) {
    const u8 = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let fin = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
    }
    if (fin < 0) throw new Error("fichier XLSX illisible (archive ZIP invalide)");
    const nb = dv.getUint16(fin + 10, true);
    let p = dv.getUint32(fin + 16, true);
    const entrees = {};
    const dec = new TextDecoder("utf-8");
    for (let k = 0; k < nb; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("fichier XLSX illisible (répertoire ZIP)");
      const methode = dv.getUint16(p + 10, true);
      const tailleC = dv.getUint32(p + 20, true);
      const lnom = dv.getUint16(p + 28, true);
      const lextra = dv.getUint16(p + 30, true);
      const lcom = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const nom = dec.decode(u8.subarray(p + 46, p + 46 + lnom));
      entrees[nom] = { methode, tailleC, local };
      p += 46 + lnom + lextra + lcom;
    }
    return {
      noms: Object.keys(entrees),
      async lire(nom) {
        const e = entrees[nom];
        if (!e) return null;
        const debut = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
        const brut = u8.subarray(debut, debut + e.tailleC);
        if (e.methode === 0) return brut;
        if (e.methode === 8) return inflerBrut(brut);
        throw new Error("compression ZIP non prise en charge (" + e.methode + ")");
      }
    };
  }

  function texteXML(s) {
    return String(s)
      .replace(/<[^>]+>/g, "")
      .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(parseInt(d, 10)))
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
  }
  function colonneIndex(ref) {
    let n = 0;
    for (const c of String(ref).replace(/\d+$/, "").toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64);
    return n - 1;
  }

  /** Première feuille d’un classeur XLSX → { colonnes, lignes } (comme lireCSV). */
  async function lireXLSX(octets) {
    const zip = lireZIP(octets);
    const dec = new TextDecoder("utf-8");
    const lireTexte = async (nom) => {
      const b = await zip.lire(nom);
      return b ? dec.decode(b) : "";
    };
    let feuille = "";
    const classeur = await lireTexte("xl/workbook.xml");
    const relations = await lireTexte("xl/_rels/workbook.xml.rels");
    const premiere = classeur.match(/<sheet\b[^>]*\br:id="([^"]+)"/);
    if (premiere) {
      const rel = relations.match(new RegExp('<Relationship\\b[^>]*Id="' + premiere[1] + '"[^>]*>')) || [];
      const cible = (String(rel[0] || "").match(/Target="([^"]+)"/) || [])[1];
      if (cible) feuille = cible.startsWith("/") ? cible.slice(1) : "xl/" + cible.replace(/^\.\//, "");
    }
    if (!feuille || !zip.noms.includes(feuille)) feuille = zip.noms.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()[0];
    if (!feuille) throw new Error("aucune feuille trouvée dans le classeur");
    const partages = [];
    const sst = await lireTexte("xl/sharedStrings.xml");
    for (const m of sst.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      partages.push(Array.from(m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g), (x) => texteXML(x[1])).join(""));
    }
    const xml = await lireTexte(feuille);
    const tableau = [];
    for (const ligne of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const valeurs = [];
      for (const c of ligne[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1];
        const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
        const type = (attrs.match(/\bt="([^"]+)"/) || [])[1] || "n";
        const contenu = c[2] || "";
        let v = "";
        if (type === "s") v = partages[parseInt(texteXML((contenu.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || ""), 10)] || "";
        else if (type === "inlineStr") v = Array.from(contenu.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g), (x) => texteXML(x[1])).join("");
        else v = texteXML((contenu.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || "");
        valeurs[ref ? colonneIndex(ref) : valeurs.length] = v;
      }
      tableau.push(Array.from(valeurs, (x) => (x == null ? "" : x)));
    }
    while (tableau.length && tableau[0].every((x) => !String(x).trim())) tableau.shift();
    if (!tableau.length) return { colonnes: [], lignes: [] };
    const largeur = Math.max(...tableau.map((l) => l.length));
    const colonnes = Array.from({ length: largeur }, (x, k) => String(tableau[0][k] || "").trim() || "Colonne " + (k + 1));
    const lignes = tableau
      .slice(1)
      .filter((l) => l.some((x) => String(x).trim()))
      .map((l) => {
        const o = {};
        colonnes.forEach((c, k) => (o[c] = l[k] == null ? "" : String(l[k])));
        return o;
      });
    return { colonnes, lignes };
  }

  /** Date Excel (numéro de série) → JJ/MM/AAAA ; autres valeurs inchangées. */
  function dateLisible(v) {
    const s = String(v || "").trim();
    if (!/^\d{5}(\.\d+)?$/.test(s)) return s;
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(parseFloat(s)) * 864e5);
    return String(d.getUTCDate()).padStart(2, "0") + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + d.getUTCFullYear();
  }

  /** Nombre de pièces jointes (les noms de fichiers, souvent nominatifs, ne sont pas conservés). */
  function compterPieces(v) {
    const s = String(v || "").trim();
    if (!s || /^(non|aucune?|0|-)$/i.test(s)) return "";
    if (/^\d+$/.test(s)) return s === "0" ? "" : s + " pièce" + (s === "1" ? "" : "s") + " jointe" + (s === "1" ? "" : "s");
    if (/^oui$/i.test(s)) return "pièce(s) jointe(s)";
    const n = s.split(/\s*[;\n|]\s*|\s*,\s*(?=[^,]*\.[a-z0-9]{2,4}\b)/i).filter(Boolean).length;
    return n + " pièce" + (n > 1 ? "s" : "") + " jointe" + (n > 1 ? "s" : "");
  }

  /** Tableau lu (CSV ou XLSX) + correspondance { champ: [colonnes] } → objets bruts. */
  function observationsDepuisTableau(tableau, correspondance) {
    const corr = correspondance || correspondreColonnes(tableau.colonnes);
    if (!corr.texte || !corr.texte.length) {
      throw new Error("indiquez la colonne qui contient le texte des observations (seul champ obligatoire)");
    }
    return tableau.lignes.map((l) => {
      const o = {};
      for (const [cle, cols] of Object.entries(corr)) {
        const liste = [].concat(cols || []).filter((c) => c && c in l);
        const valeurs = liste.map((c) => String(l[c] == null ? "" : l[c]).trim()).filter(Boolean);
        o[cle] = valeurs.join(cle === "auteur" ? " " : cle === "texte" ? "\n\n" : ", ");
      }
      return o;
    });
  }

  /** Convertit un fichier importé (CSV, JSON ou TXT) en liste d’observations normalisées.
      contenu : texte, ou tableau déjà lu ({ colonnes, lignes }, ex. XLSX) ; correspondance facultative. */
  function importerObservations(nomFichier, contenu, correspondance) {
    const ext = String(nomFichier || "").toLowerCase().split(".").pop();
    let brutes = [];
    if (contenu && typeof contenu === "object" && Array.isArray(contenu.colonnes)) {
      brutes = observationsDepuisTableau(contenu, correspondance);
    } else if (ext === "json") {
      const d = JSON.parse(String(contenu).replace(/^﻿/, ""));
      const liste = Array.isArray(d) ? d : d.observations || d.contributions || d.donnees || [];
      const autres = !Array.isArray(d) && d.observations && d.contributions ? d.contributions : [];
      brutes = liste.concat(autres);
    } else if (ext === "txt") {
      // Une observation par bloc séparé d’une ligne vide ; « Référence : … » facultatif en tête de bloc.
      brutes = String(contenu)
        .replace(/^﻿/, "")
        .split(/\n\s*\n(?=\s*(?:R[ée]f[ée]rence\s*:|\S))/)
        .map((b) => b.trim())
        .filter(Boolean)
        .map((b) => {
          const m = b.match(/^R[ée]f[ée]rence\s*:\s*(.+)\n([\s\S]*)$/i);
          return m ? { reference: m[1].trim(), texte: m[2].trim() } : { texte: b };
        });
    } else {
      brutes = observationsDepuisTableau(lireCSV(contenu), correspondance);
    }
    const vues = new Set();
    const txt = (v) => String(v == null ? "" : v).trim();
    return brutes
      .map((o, i) => {
        let reference = txt(o.reference || o.id || o.ref) || "OBS-" + String(i + 1).padStart(3, "0");
        while (vues.has(reference)) reference += "-bis";
        vues.add(reference);
        const obs = { reference, date: dateLisible(o.date), auteur: txt(o.auteur), objet: txt(o.objet), lieu: txt(o.lieu), texte: txt(o.texte) };
        // Champs complémentaires (présents seulement s’ils sont renseignés).
        for (const cle of ["organisme", "emplacement", "parcelle", "themeDeclare", "canal", "typologie"]) if (txt(o[cle])) obs[cle] = txt(o[cle]);
        const pj = compterPieces(o.pieces);
        if (pj) obs.pieces = pj;
        return obs;
      })
      .filter((o) => o.texte !== "");
  }

  /* ------------------------------ ZIP ------------------------------ */
  const TABLE_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(octets) {
    let c = 0xffffffff;
    for (let i = 0; i < octets.length; i++) c = TABLE_CRC[(c ^ octets[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const encodeur = new TextEncoder();

  /** fichiers : [{ nom, contenu (string | Uint8Array) }] → Uint8Array (ZIP sans compression). */
  function creerZIP(fichiers) {
    const morceaux = [];
    const central = [];
    let decalage = 0;
    const maintenant = new Date();
    const heureDos = ((maintenant.getHours() << 11) | (maintenant.getMinutes() << 5) | (maintenant.getSeconds() >> 1)) & 0xffff;
    const dateDos = (((maintenant.getFullYear() - 1980) << 9) | ((maintenant.getMonth() + 1) << 5) | maintenant.getDate()) & 0xffff;
    for (const f of fichiers) {
      const nom = encodeur.encode(f.nom);
      const donnees = typeof f.contenu === "string" ? encodeur.encode(f.contenu) : f.contenu;
      const crc = crc32(donnees);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // noms en UTF-8
      local.setUint16(8, 0, true); // stockage
      local.setUint16(10, heureDos, true);
      local.setUint16(12, dateDos, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, donnees.length, true);
      local.setUint32(22, donnees.length, true);
      local.setUint16(26, nom.length, true);
      local.setUint16(28, 0, true);
      morceaux.push(new Uint8Array(local.buffer), nom, donnees);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true);
      c.setUint16(4, 20, true);
      c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true);
      c.setUint16(12, heureDos, true);
      c.setUint16(14, dateDos, true);
      c.setUint32(16, crc, true);
      c.setUint32(20, donnees.length, true);
      c.setUint32(24, donnees.length, true);
      c.setUint16(28, nom.length, true);
      c.setUint32(42, decalage, true);
      central.push(new Uint8Array(c.buffer), nom);
      decalage += 30 + nom.length + donnees.length;
    }
    const tailleCentral = central.reduce((n, x) => n + x.length, 0);
    const fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true);
    fin.setUint16(8, fichiers.length, true);
    fin.setUint16(10, fichiers.length, true);
    fin.setUint32(12, tailleCentral, true);
    fin.setUint32(16, decalage, true);
    const tout = morceaux.concat(central, [new Uint8Array(fin.buffer)]);
    const total = tout.reduce((n, x) => n + x.length, 0);
    const res = new Uint8Array(total);
    let p = 0;
    for (const x of tout) {
      res.set(x, p);
      p += x.length;
    }
    return res;
  }

  /* ------------------------------ XLSX ------------------------------ */
  function xml(s) {
    return String(s == null ? "" : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function nomColonne(n) {
    let s = "";
    n += 1;
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }
  function versXLSX(colonnes, lignes, nomFeuille) {
    const largeur = (c) => (/texte|synthese|contenu/i.test(c.cle) ? 80 : /objet|themes|questions|points|demandes/i.test(c.cle) ? 40 : 16);
    const cellule = (ref, valeur, style) =>
      '<c r="' + ref + '" t="inlineStr" s="' + style + '"><is><t xml:space="preserve">' + xml(String(valeur == null ? "" : valeur).slice(0, 32767)) + "</t></is></c>";
    const rangs = [];
    rangs.push('<row r="1">' + colonnes.map((c, k) => cellule(nomColonne(k) + "1", c.titre, 1)).join("") + "</row>");
    lignes.forEach((l, i) => {
      const r = i + 2;
      rangs.push('<row r="' + r + '">' + colonnes.map((c, k) => cellule(nomColonne(k) + r, l[c.cle], 2)).join("") + "</row>");
    });
    const feuille =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      "<cols>" + colonnes.map((c, k) => '<col min="' + (k + 1) + '" max="' + (k + 1) + '" width="' + largeur(c) + '" customWidth="1"/>').join("") + "</cols>" +
      "<sheetData>" + rangs.join("") + "</sheetData>" +
      (lignes.length ? '<autoFilter ref="A1:' + nomColonne(colonnes.length - 1) + (lignes.length + 1) + '"/>' : "") +
      "</worksheet>";
    const nom = xml(String(nomFeuille || "Contributions").replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
    const fichiers = [
      {
        nom: "[Content_Types].xml",
        contenu:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
      },
      {
        nom: "_rels/.rels",
        contenu:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
      },
      {
        nom: "xl/workbook.xml",
        contenu:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
          '<sheets><sheet name="' + nom + '" sheetId="1" r:id="rId1"/></sheets></workbook>'
      },
      {
        nom: "xl/_rels/workbook.xml.rels",
        contenu:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
          '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
      },
      {
        nom: "xl/styles.xml",
        contenu:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
          '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
          '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
          '<fill><patternFill patternType="solid"><fgColor rgb="FFDCE6FF"/><bgColor indexed="64"/></patternFill></fill></fills>' +
          '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
          '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
          '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
          '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>' +
          "</styleSheet>"
      },
      { nom: "xl/worksheets/sheet1.xml", contenu: feuille }
    ];
    return creerZIP(fichiers);
  }

  /* ------------------------------ TXT / JSON ------------------------------ */
  function versTXTUnique(colonnes, lignes, titre) {
    const sep = "=".repeat(72);
    const blocs = lignes.map((l, i) => {
      const entete = (i + 1) + ". " + (l.reference || "Contribution " + (i + 1));
      const meta = colonnes
        .filter((c) => c.cle !== "texte" && c.cle !== "reference" && l[c.cle])
        .map((c) => c.titre + " : " + l[c.cle]);
      return [sep, entete, sep].concat(meta, ["", String(l.texte || "")]).join("\r\n");
    });
    return BOM + (titre ? titre + "\r\n" + new Date().toLocaleString("fr-FR") + "\r\n\r\n" : "") + blocs.join("\r\n\r\n") + "\r\n";
  }

  function versTXTMultiples(colonnes, lignes) {
    return creerZIP(
      lignes.map((l, i) => ({
        nom: String(i + 1).padStart(3, "0") + "_" + String(l.reference || "contribution").replace(/[^\w.-]+/g, "_") + ".txt",
        contenu: versTXTUnique(colonnes, [l], "").replace(/^﻿/, BOM)
      }))
    );
  }

  function versJSON(colonnes, lignes, meta) {
    return JSON.stringify(
      Object.assign({ format: "kit-analyse-observations/contributions", version: 1, export: new Date().toISOString() }, meta || {}, {
        colonnes: colonnes.map((c) => ({ cle: c.cle, titre: c.titre })),
        contributions: lignes.map((l) => {
          const o = {};
          for (const c of colonnes) o[c.cle] = l[c.cle] == null ? "" : l[c.cle];
          return o;
        })
      }),
      null,
      2
    );
  }

  return {
    BOM,
    echapperCSV,
    versCSV,
    lireCSV,
    correspondreColonnes,
    importerObservations,
    CHAMPS_IMPORT,
    decoderTexte,
    lireZIP,
    lireXLSX,
    observationsDepuisTableau,
    dateLisible,
    compterPieces,
    normaliserNom,
    crc32,
    creerZIP,
    versXLSX,
    versTXTUnique,
    versTXTMultiples,
    versJSON
  };
});
