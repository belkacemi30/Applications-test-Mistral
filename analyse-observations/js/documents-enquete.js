/*
 * Observ'IA — lecture des pièces administratives de l'enquête (3.22.0)
 *
 * Arrêté d'ouverture de l'autorité organisatrice et décision du président du tribunal
 * administratif désignant le commissaire enquêteur : le texte est extrait SUR LE POSTE
 * (PDF ou Word, sans aucun envoi), puis les informations de la fiche de l'enquête sont
 * repérées par des règles (numéros, dates, durée, permanences…). L'IA locale peut compléter
 * les rubriques rédigées (objet, responsable du projet…) : voir AnalyseIA.extraireFicheEnquete.
 *
 * Le commissaire enquêteur relit toujours les valeurs proposées avant de les reprendre.
 */
(function (racine, fabrique) {
  if (typeof module === "object" && module.exports) module.exports = fabrique();
  else racine.DocumentsEnquete = fabrique();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ======================================================================
   * Décompression (zlib / deflate brut) — navigateur et Node 18+
   * ====================================================================== */
  async function inflater(octets, format) {
    if (typeof DecompressionStream === "undefined") throw new Error("lecture impossible : navigateur trop ancien (DecompressionStream)");
    const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream(format));
    const lecteur = flux.getReader();
    const morceaux = [];
    let total = 0;
    try {
      for (;;) {
        const { value, done } = await lecteur.read();
        if (done) break;
        morceaux.push(value);
        total += value.length;
      }
    } catch (e) {
      // Flux tronqué ou suivi d'octets parasites : on garde ce qui a été décompressé.
      if (!total) throw e;
    }
    const res = new Uint8Array(total);
    let p = 0;
    for (const m of morceaux) {
      res.set(m, p);
      p += m.length;
    }
    return res;
  }

  const enLatin1 = (u8) => {
    let s = "";
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return s;
  };
  const versOctets = (s) => {
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i) & 0xff;
    return u8;
  };

  /* ======================================================================
   * Word (.docx) : word/document.xml → paragraphes
   * ====================================================================== */
  async function lireZIP(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let fin = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        fin = i;
        break;
      }
    }
    if (fin < 0) throw new Error("document Word illisible (archive invalide)");
    const nb = dv.getUint16(fin + 10, true);
    let p = dv.getUint32(fin + 16, true);
    const dec = new TextDecoder("utf-8");
    const entrees = {};
    for (let k = 0; k < nb; k++) {
      const methode = dv.getUint16(p + 10, true);
      const tailleC = dv.getUint32(p + 20, true);
      const lnom = dv.getUint16(p + 28, true);
      const lextra = dv.getUint16(p + 30, true);
      const lcom = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      entrees[dec.decode(u8.subarray(p + 46, p + 46 + lnom))] = { methode, tailleC, local };
      p += 46 + lnom + lextra + lcom;
    }
    return async (nom) => {
      const e = entrees[nom];
      if (!e) return null;
      const debut = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
      const brut = u8.subarray(debut, debut + e.tailleC);
      return e.methode === 8 ? inflater(brut, "deflate-raw") : brut;
    };
  }

  function texteWordML(xml) {
    const ent = (s) =>
      s
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
        .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
        .replace(/&amp;/g, "&");
    return (xml.match(/<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g) || [])
      .map((p) => ent((p.match(/<w:t(?: [^>]*)?>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br\/>/g) || []).map((r) => (r === "<w:tab/>" ? " " : r === "<w:br/>" ? "\n" : r.replace(/<[^>]+>/g, ""))).join("")))
      .join("\n");
  }

  async function texteDocx(u8) {
    const lire = await lireZIP(u8);
    const doc = await lire("word/document.xml");
    if (!doc) throw new Error("document Word illisible (word/document.xml absent)");
    return texteWordML(new TextDecoder("utf-8").decode(doc));
  }

  /* ======================================================================
   * PDF : objets, flux compressés, polices (ToUnicode), opérateurs de texte
   * ====================================================================== */
  /** Lecteur d'objets PDF (syntaxe simplifiée, suffisante pour en extraire le texte). */
  function lecteur(s, p0) {
    let p = p0 || 0;
    const blanc = (c) => c === " " || c === "\n" || c === "\r" || c === "\t" || c === "\f" || c === "\0";
    const delim = (c) => "()<>[]{}/%".includes(c);
    function sauter() {
      for (;;) {
        while (p < s.length && blanc(s[p])) p++;
        if (s[p] === "%") {
          while (p < s.length && s[p] !== "\n" && s[p] !== "\r") p++;
        } else return;
      }
    }
    function chaineLitterale() {
      let prof = 1;
      let r = "";
      p++;
      while (p < s.length) {
        const c = s[p++];
        if (c === "\\") {
          const n = s[p++];
          if (n === "n") r += "\n";
          else if (n === "r") r += "\r";
          else if (n === "t") r += "\t";
          else if (n === "b") r += "\b";
          else if (n === "f") r += "\f";
          else if (n === "\r") {
            if (s[p] === "\n") p++;
          } else if (n === "\n") {
            /* continuation */
          } else if (n >= "0" && n <= "7") {
            let o = n;
            while (o.length < 3 && s[p] >= "0" && s[p] <= "7") o += s[p++];
            r += String.fromCharCode(parseInt(o, 8) & 0xff);
          } else r += n;
        } else if (c === "(") {
          prof++;
          r += c;
        } else if (c === ")") {
          if (--prof === 0) break;
          r += c;
        } else r += c;
      }
      return { t: "chaine", v: r };
    }
    function suivant() {
      sauter();
      if (p >= s.length) return null;
      const c = s[p];
      if (c === "(") return chaineLitterale();
      if (c === "<" && s[p + 1] === "<") {
        p += 2;
        const d = {};
        for (;;) {
          sauter();
          if (s[p] === ">" && s[p + 1] === ">") {
            p += 2;
            break;
          }
          const cle = suivant();
          if (!cle || cle.t !== "nom") break;
          d[cle.v] = suivant();
        }
        return { t: "dict", v: d };
      }
      if (c === "<") {
        const f = s.indexOf(">", p);
        const hex = s.slice(p + 1, f).replace(/[^0-9a-fA-F]/g, "");
        p = f + 1;
        let r = "";
        for (let i = 0; i < hex.length; i += 2) r += String.fromCharCode(parseInt((hex[i] + (hex[i + 1] || "0")), 16));
        return { t: "chaine", v: r, hex: true };
      }
      if (c === "[") {
        p++;
        const a = [];
        for (;;) {
          sauter();
          if (s[p] === "]" || p >= s.length) {
            p++;
            break;
          }
          const x = suivant();
          if (!x) break;
          a.push(x);
        }
        return { t: "tab", v: a };
      }
      if (c === "/") {
        let q = p + 1;
        while (q < s.length && !blanc(s[q]) && !delim(s[q])) q++;
        const v = s.slice(p + 1, q).replace(/#([0-9a-fA-F]{2})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
        p = q;
        return { t: "nom", v };
      }
      if (c === ">" || c === "]" || c === ")" || c === "{" || c === "}") {
        p++;
        return { t: "op", v: c };
      }
      let q = p;
      while (q < s.length && !blanc(s[q]) && !delim(s[q])) q++;
      const mot = s.slice(p, q);
      p = q;
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(mot)) {
        // Référence indirecte « n g R »
        const m = /^\s*(\d+)\s+R(?![A-Za-z])/.exec(s.slice(p, p + 24));
        if (/^\d+$/.test(mot) && m) {
          p += m[0].length;
          return { t: "ref", v: +mot };
        }
        return { t: "nb", v: parseFloat(mot) };
      }
      return { t: "op", v: mot };
    }
    return { suivant, pos: () => p, aller: (x) => (p = x) };
  }

  async function lirePDF(u8) {
    const s = enLatin1(u8);
    if (!/^%PDF-/.test(s.slice(0, 1024).trimStart())) throw new Error("ce fichier n'est pas un PDF");
    if (/\/Encrypt\s/.test(s)) throw new Error("PDF protégé (chiffré) : enregistrez-en une copie non protégée ou utilisez la version Word");
    const objets = new Map(); // num → { dict, flux (chaîne latin1 brute) }
    const re = /(\d+)\s+(\d+)\s+obj\b/g;
    let m;
    while ((m = re.exec(s))) {
      const L = lecteur(s, re.lastIndex);
      const val = L.suivant();
      let flux = null;
      const apres = s.slice(L.pos(), L.pos() + 20);
      const mf = /^\s*stream\r?\n/.exec(apres);
      if (mf && val && val.t === "dict") {
        const debut = L.pos() + mf[0].length;
        let longueur = val.v.Length && val.v.Length.t === "nb" ? val.v.Length.v : -1;
        let fin = longueur >= 0 && s.slice(debut + longueur, debut + longueur + 12).includes("endstream") ? debut + longueur : s.indexOf("endstream", debut);
        if (fin < 0) fin = s.length;
        flux = s.slice(debut, fin).replace(/\r?\n$/, "");
        re.lastIndex = fin;
      }
      objets.set(+m[1], { val, flux });
    }
    const res = (x) => {
      let n = 0;
      while (x && x.t === "ref" && n++ < 10) {
        const o = objets.get(x.v);
        x = o ? o.val : null;
      }
      return x;
    };
    const fluxDecode = async (num) => {
      const o = objets.get(num);
      if (!o || o.flux == null) return "";
      const d = o.val.v;
      const filtre = res(d.Filter);
      const filtres = !filtre ? [] : filtre.t === "tab" ? filtre.v.map((f) => res(f).v) : [filtre.v];
      let u = versOctets(o.flux);
      for (const f of filtres) {
        if (f === "FlateDecode" || f === "Fl") u = await inflater(u, "deflate");
        else return ""; // DCT (images), LZW… : sans texte utile
      }
      return enLatin1(u);
    };
    // Flux d'objets (PDF 1.5+) : les dictionnaires des polices et des pages y sont souvent rangés.
    for (const [num, o] of [...objets]) {
      const d = o.val && o.val.t === "dict" ? o.val.v : null;
      if (!d || !d.Type || d.Type.v !== "ObjStm") continue;
      const texte = await fluxDecode(num).catch(() => "");
      const n = res(d.N).v;
      const premier = res(d.First).v;
      const ent = texte.slice(0, premier).trim().split(/\s+/).map(Number);
      for (let i = 0; i < n; i++) {
        const L = lecteur(texte, premier + ent[2 * i + 1]);
        if (!objets.has(ent[2 * i])) objets.set(ent[2 * i], { val: L.suivant(), flux: null });
      }
    }
    // Pages dans l'ordre du document (/Root → /Pages → /Kids), avec héritage des ressources.
    let racine = null;
    for (const [, o] of objets) {
      const d = o.val && o.val.t === "dict" ? o.val.v : null;
      if (d && d.Type && d.Type.v === "Catalog") racine = d;
    }
    const pages = [];
    const parcourir = (noeud, ressources, prof) => {
      if (!noeud || prof > 40) return;
      const d = res(noeud);
      if (!d || d.t !== "dict") return;
      const r = d.v.Resources ? res(d.v.Resources) : ressources;
      if (d.v.Type && d.v.Type.v === "Page") pages.push({ d: d.v, ressources: r });
      else if (d.v.Kids) for (const k of res(d.v.Kids).v) parcourir(k, r, prof + 1);
    };
    if (racine && racine.Pages) parcourir(racine.Pages, null, 0);
    if (!pages.length) throw new Error("PDF illisible (aucune page trouvée)");

    const cachePolices = new Map();
    async function police(ref) {
      const cle = ref && ref.t === "ref" ? ref.v : null;
      if (cle != null && cachePolices.has(cle)) return cachePolices.get(cle);
      const d = res(ref);
      const pol = { carte: null, octets: 1, ansi: true };
      if (d && d.t === "dict") {
        const st = d.v.Subtype && d.v.Subtype.v;
        if (st === "Type0") pol.octets = 2;
        if (d.v.ToUnicode && d.v.ToUnicode.t === "ref") {
          const cm = await fluxDecode(d.v.ToUnicode.v).catch(() => "");
          pol.carte = lireCMap(cm);
          if (pol.carte.octets) pol.octets = pol.carte.octets;
        }
      }
      if (cle != null) cachePolices.set(cle, pol);
      return pol;
    }

    const lignesDoc = [];
    for (const pg of pages) {
      const polices = {};
      const fr = pg.ressources && pg.ressources.t === "dict" && pg.ressources.v.Font ? res(pg.ressources.v.Font) : null;
      if (fr && fr.t === "dict") for (const [nom, ref] of Object.entries(fr.v)) polices[nom] = await police(ref);
      const c = res(pg.d.Contents) || pg.d.Contents;
      const refs = !pg.d.Contents ? [] : pg.d.Contents.t === "ref" && c && c.t === "tab" ? c.v : pg.d.Contents.t === "tab" ? pg.d.Contents.v : [pg.d.Contents];
      let contenu = "";
      for (const r of refs) if (r.t === "ref") contenu += (await fluxDecode(r.v).catch(() => "")) + "\n";
      lignesDoc.push(texteContenu(contenu, polices));
    }
    return lignesDoc.join("\n");
  }

  /** Table ToUnicode : codes de la police → texte Unicode. */
  function lireCMap(cm) {
    const carte = new Map();
    let octets = 0;
    const hexVersTexte = (h) => {
      let r = "";
      for (let i = 0; i + 3 < h.length + 0 && i < h.length; i += 4) r += String.fromCharCode(parseInt(h.slice(i, i + 4).padEnd(4, "0"), 16));
      return r;
    };
    const esp = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(cm);
    if (esp) {
      const h = /<([0-9a-fA-F]+)>/.exec(esp[1]);
      if (h) octets = h[1].length / 2;
    }
    for (const bloc of cm.match(/beginbfchar[\s\S]*?endbfchar/g) || [])
      for (const m of bloc.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) carte.set(parseInt(m[1], 16), hexVersTexte(m[2]));
    for (const bloc of cm.match(/beginbfrange[\s\S]*?endbfrange/g) || []) {
      for (const m of bloc.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g)) {
        const a = parseInt(m[1], 16);
        const b = parseInt(m[2], 16);
        if (!octets) octets = m[1].length / 2;
        if (m[3][0] === "[") {
          const liste = [...m[3].matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => hexVersTexte(x[1]));
          for (let k = a; k <= b && k - a < liste.length; k++) carte.set(k, liste[k - a]);
        } else {
          const base = m[3].slice(1, -1);
          const dernier = parseInt(base.slice(-4), 16);
          const tete = hexVersTexte(base.slice(0, -4));
          for (let k = a; k <= b && k - a < 65536; k++) carte.set(k, tete + String.fromCharCode(dernier + (k - a)));
        }
      }
    }
    return { carte, octets: octets || 1 };
  }

  const WIN1252 = (() => {
    try {
      return new TextDecoder("windows-1252");
    } catch (e) {
      return null;
    }
  })();
  function decoderChaine(ch, pol) {
    if (pol && pol.carte && pol.carte.carte.size) {
      let r = "";
      const n = pol.octets === 2 ? 2 : 1;
      for (let i = 0; i < ch.length; i += n) {
        const code = n === 2 ? (ch.charCodeAt(i) << 8) | (ch.charCodeAt(i + 1) || 0) : ch.charCodeAt(i);
        const t = pol.carte.carte.get(code);
        r += t != null ? t : n === 1 ? ch[i] : "";
      }
      return r;
    }
    if (pol && pol.octets === 2) return ""; // police composite sans table : texte non récupérable
    return WIN1252 ? WIN1252.decode(versOctets(ch)) : ch;
  }

  /** Opérateurs de texte d'un flux de contenu → lignes. */
  function texteContenu(contenu, polices) {
    const L = lecteur(contenu, 0);
    const pile = [];
    let pol = null;
    let ligne = "";
    const lignes = [];
    let y = null;
    const retour = () => {
      if (ligne.trim()) lignes.push(ligne.replace(/\s+/g, " ").trim());
      ligne = "";
    };
    let x;
    let corps = 10;
    let garde = 0;
    while ((x = L.suivant()) && garde++ < 5e6) {
      if (x.t !== "op") {
        pile.push(x);
        continue;
      }
      const op = x.v;
      if (op === "Tf") {
        const taille = pile[pile.length - 1];
        if (taille && taille.t === "nb") corps = Math.abs(taille.v) || 10;
        const nom = pile[pile.length - 2];
        pol = nom && polices[nom.v] ? polices[nom.v] : null;
      } else if (op === "Tj" || op === "'" || op === '"') {
        if (op !== "Tj") retour();
        const ch = pile[pile.length - 1];
        if (ch && ch.t === "chaine") ligne += decoderChaine(ch.v, pol);
      } else if (op === "TJ") {
        const t = pile[pile.length - 1];
        if (t && t.t === "tab")
          for (const e of t.v) {
            if (e.t === "chaine") ligne += decoderChaine(e.v, pol);
            else if (e.t === "nb" && e.v < -180 && !/\s$/.test(ligne)) ligne += " ";
          }
      } else if (op === "Td" || op === "TD") {
        const ty = pile[pile.length - 1];
        const tx = pile[pile.length - 2];
        if (ty && ty.t === "nb" && Math.abs(ty.v) > 0.5) retour();

      } else if (op === "Tm") {
        const ny = pile[pile.length - 1];
        if (ny && ny.t === "nb") {
          if (y != null && Math.abs(ny.v - y) > 0.5) retour();
          y = ny.v;
        }
      } else if (op === "T*") retour();
      else if (op === "ET") {
        /* la ligne peut continuer dans le bloc suivant (même hauteur) */
      } else if (op === "BI") {
        // Image en ligne : sauter jusqu'à « EI ».
        const f = contenu.indexOf("EI", L.pos());
        L.aller(f < 0 ? contenu.length : f + 2);
      }
      pile.length = 0;
    }
    retour();
    return lignes.join("\n");
  }

  /** Texte d'une pièce (PDF ou Word), extrait sur le poste. */
  async function texteDocument(octets, nom) {
    const u8 = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
    const n = String(nom || "").toLowerCase();
    let texte;
    if (n.endsWith(".docx") || (u8[0] === 0x50 && u8[1] === 0x4b)) texte = await texteDocx(u8);
    else if (n.endsWith(".pdf") || enLatin1(u8.subarray(0, 8)).startsWith("%PDF")) texte = await lirePDF(u8);
    else if (n.endsWith(".txt")) texte = new TextDecoder("utf-8").decode(u8);
    else throw new Error("format non pris en charge : choisissez un PDF ou un document Word (.docx)");
    texte = texte.normalize("NFKC").replace(/ /g, " ").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (texte.replace(/\s/g, "").length < 40)
      throw new Error("aucun texte lisible dans ce document : c'est probablement un document numérisé (image). Demandez la version PDF d'origine ou la version Word.");
    return texte;
  }

  /* ======================================================================
   * Repérage des informations de la fiche
   * ====================================================================== */
  const MOIS = { janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12 };
  const RE_DATE = "(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+)?(\\d{1,2})(?:er)?\\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\\s+(\\d{4})|(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4})";
  const iso = (j, m, a) => (+a > 1990 && +m >= 1 && +m <= 12 && +j >= 1 && +j <= 31 ? `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}` : "");
  function dateIso(t) {
    const m = new RegExp(RE_DATE, "i").exec(String(t || ""));
    if (!m) return "";
    return m[1] ? iso(m[1], MOIS[m[2].toLowerCase()] || MOIS[m[2].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")], m[3]) : iso(m[4], m[5], m[6]);
  }
  const propre = (v) => String(v || "").replace(/\s+/g, " ").replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "").trim();

  /** Type probable d'une pièce : « decision » (TA), « arrete » (autorité organisatrice) ou « autre ». */
  function typeDocument(texte) {
    const t = texte.slice(0, 2500).toLowerCase();
    // Courrier du commissaire enquêteur (au maître d'ouvrage, à l'autorité…) : formule de politesse, pas d'articles.
    const tout = texte.toLowerCase();
    if (/veuillez\s+agr[ée]er|je\s+vous\s+prie\s+d['’]\s*agr[ée]er|salutations\s+distingu|sentiments\s+(?:les\s+)?(?:meilleurs|distingu|respectueux)|bien\s+cordialement|cordialement/.test(tout) && !/^\s*article\s+(?:1|premier|1er)\b/im.test(texte)) return "courrier";
    const iArr = t.search(/\barr[êe]t[ée](?![\p{L}])/u);
    const iDec = t.search(/\bd[ée]cision\b|\btribunal\s+administratif\b/);
    if (iArr >= 0 && (iDec < 0 || iArr < iDec)) return "arrete";
    if (iDec >= 0 && /tribunal\s+administratif/.test(t)) return "decision";
    if (iArr >= 0) return "arrete";
    return "autre";
  }

  /**
   * Valeurs repérées par règles. Renvoie { cle: valeur } (clés de la fiche, js/rapport.js CHAMPS).
   * Les rubriques rédigées non trouvées ici peuvent être demandées à l'IA locale.
   */
  function reperer(texte) {
    // Coupures de ligne après un trait d'union (numéros, adresses, noms composés) : on recolle.
    const t = String(texte || "").replace(/([\p{L}\d./]-)[ \t]*\n[ \t]*(?=[\p{L}\d])/gu, "$1");
    const plat = t.replace(/\s+/g, " ");
    const casse = (s) => s.toLowerCase().replace(/(^|[-\s'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/-(Du|De|Des|En|Et|Sur|La|Le|Les)-/g, (m) => m.toLowerCase());
    const v = {};
    const type = typeDocument(t);

    // --- Décision du tribunal administratif
    const dec = /\b(E\s?\d{2}\s?0*\d{3,6}\s?\/\s?\d{2,3})\b/.exec(plat);
    if (dec) v.decisionNumero = dec[1].replace(/\s+/g, "");
    const ta = /tribunal\s+administratif\s+(?:de\s+la\s+|de\s+l['’]\s*|du\s+|des\s+|de\s+|d['’]\s*)([A-ZÉÈÂÎÔ][\p{L}'’-]+(?:-[A-ZÉÈÂÎÔ][\p{L}'’-]+)*)/iu.exec(plat);
    if (ta) v.tribunal = propre(ta[1]).toLowerCase().replace(/(^|[-\s'’])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    const decDu = new RegExp("d[ée]cision\\s+(?:n°\\s*)?E\\s?\\d{2}\\s?0*\\d{3,6}\\s?\\/\\s?\\d{2,3}\\s+du\\s+(" + RE_DATE + ")", "i").exec(plat);
    if (decDu && dateIso(decDu[1])) v.decisionDate = dateIso(decDu[1]);
    if (type === "decision") {
      const faitLe = new RegExp("(?:fait|d[ée]cid[ée])\\s+[àa]\\s+[^,]{2,60},?\\s+le\\s+(" + RE_DATE + ")", "i").exec(plat);
      const duLe = new RegExp("d[ée]cision\\s+(?:n°?\\s*\\S+\\s+)?du\\s+(" + RE_DATE + ")", "i").exec(plat);
      const d = (duLe && dateIso(duLe[1])) || (faitLe && dateIso(faitLe[1]));
      if (d) v.decisionDate = d;
      // Commissaire enquêteur désigné (titulaire, pas le suppléant)
      const ce = /(Monsieur|Madame|M\.|Mme)\s+([A-ZÉÈÂÎÔ][\p{L}'’-]+(?:\s+(?:de\s+|d['’])?[A-ZÉÈÂÎÔ][\p{L}'’-]+){0,3})\s*,?\s*([^,.;]{0,120}?)[,]?\s+est\s+d[ée]sign[ée]e?\s+en\s+qualit[ée]\s+de\s+commissaire[\s-]+enqu[êe]teur(?!\s+suppl)/u.exec(plat);
      if (ce) {
        v.civilite = /^(Madame|Mme)$/.test(ce[1]) ? "Madame" : "Monsieur";
        v.commissaire = propre(ce[2]);
        if (propre(ce[3]).length > 2) v.qualite = propre(ce[3]);
      }
    }

    // --- Arrêté d'ouverture
    if (type !== "decision") {
      const arr = /arr[êe]t[ée]\s+(?:pr[ée]fectoral|municipal|interpr[ée]fectoral|communautaire|du\s+maire|du\s+pr[ée]sident)?\s*(?:n°|n°\s|no\s|numéro\s)\s*([A-Z0-9][\w./-]*\d[\w./-]*)/iu.exec(plat);
      if (arr) v.arreteNumero = arr[1].replace(/[.,;]$/, "");
      const arrDate = new RegExp("arr[êe]t[ée][^.]{0,80}?\\s(?:en\\s+date\\s+)?du\\s+(" + RE_DATE + ")", "i").exec(plat);
      const faitLe = type === "courrier" ? null : new RegExp("fait\\s+[àa]\\s+[^,]{2,60},?\\s+le\\s+(" + RE_DATE + ")", "i").exec(plat);
      const da = (arrDate && dateIso(arrDate[1])) || (faitLe && dateIso(faitLe[1]));
      if (da) v.arreteDate = da;
      // Autorité organisatrice
      const pref = /\b(?:le\s+)?pr[ée]f(?:et|[èe]te|ecture)\s+(de\s+la\s+|de\s+l['’]\s*|du\s+|des\s+|de\s+)([\p{L}][\p{L}'’-]+)/iu.exec(plat);
      const maire = /\b(?:le|la)\s+maire\s+(de\s+la\s+commune\s+de\s+|de\s+|d['’]\s*)([A-ZÉÈÂÎÔ][\p{L}'’-]+(?:[\s-][\p{L}'’-]+){0,4}?)(?=[\s,.;]|$)/iu.exec(plat);
      const pres = /\b(?:le|la)\s+pr[ée]sident(?:e)?\s+(de\s+la\s+|du\s+|de\s+l['’]\s*)((?:communaut[ée]|m[ée]tropole|syndicat|conseil)[^,.;]{3,80})/iu.exec(plat);
      if (pref) v.autorite = "Préfecture " + pref[1].toLowerCase().replace(/\s+/g, " ").replace(/\s*['’]\s*$/, "’") + casse(propre(pref[2]));
      else if (maire) v.autorite = "Commune de " + propre(maire[2]);
      else if (pres) v.autorite = propre(pres[2]).replace(/^./, (c) => c.toUpperCase());
      if (v.autorite) v.autorite = v.autorite.replace(/Préfecture (de l['’])\s*/i, "Préfecture de l’").replace(/\s+/g, " ");
      // Durée de l'enquête : « du … au … »
      const duree = new RegExp("du\\s+(" + RE_DATE + ")(?:\\s+(?:à|a)\\s+\\d{1,2}\\s*h\\s*\\d{0,2})?\\s+(?:au|jusqu['’]au)\\s+(" + RE_DATE + ")", "i");
      const idxEnq = plat.search(/enqu[êe]te\s+publique/i);
      const m = duree.exec(idxEnq > 0 ? plat.slice(idxEnq) : plat) || duree.exec(plat);
      if (m) {
        const d1 = dateIso(m[1]);
        const d2 = dateIso(m[8]);
        if (d1) v.dateDebut = d1;
        if (d2 && d2 >= d1) v.dateFin = d2;
      }
      // Siège
      const siege = /si[èe]ge\s+de\s+l['’]\s*enqu[êe]te\s+(?:publique\s+)?(?:est\s+fix[ée]\s+|sera\s+|se\s+situe\s+)?(?:[àa]\s+|en\s+|au\s+)?((?:la\s+)?(?:mairie|h[ôo]tel|pr[ée]fecture|si[èe]ge)[^.;]{2,90})/iu.exec(plat);
      if (siege) v.siege = propre(siege[1]).replace(/^la\s+/i, "").replace(/^./, (c) => c.toUpperCase());
      // Communes
      const com = /sur\s+le\s+territoire\s+(?:de\s+la\s+commune\s+de\s+|des\s+communes\s+de\s+|de\s+|d['’]\s*)([A-ZÉÈÂÎÔ][^.;:()\n]{2,160}?)(?=[,.;]?\s+(?:pour|du|pendant|durant|est|sera|d['’]une|portant|relati|présent|au\s+profit)|[.;\n]|$)/u.exec(t.replace(/[ \t]+/g, " "));
      if (com) v.communes = propre(com[1]);
      // Registre dématérialisé et courriel
      const url = /(https?:\/\/[^\s<>"')]+[^\s<>"').,;])/i.exec(plat);
      const mel = /\b([\w.+-]+@[\w-]+(?:\.[\w-]+)+)\b/.exec(plat);
      const morceaux = [];
      if (url) morceaux.push(url[1]);
      if (mel) morceaux.push("courriel : " + mel[1]);
      if (morceaux.length) v.registreElectronique = morceaux.join(" ; ");
      // Permanences : lignes portant une date et un horaire, proches du mot « permanence »
      const lignes = t.split(/\n/);
      const estReunion = (l) => /r[ée]union\s+(?:publique|d['’]\s*information|d['’]\s*[ée]change)/i.test(l);
      const iPerm = lignes.findIndex((l) => /permanence/i.test(l));
      if (iPerm >= 0) {
        const pris = [];
        for (let i = iPerm; i < Math.min(lignes.length, iPerm + 30); i++) {
          const l = lignes[i].trim();
          if (estReunion(l)) continue;
          if (new RegExp(RE_DATE, "i").test(l) && /\d{1,2}\s*h/i.test(l)) pris.push(l.replace(/^[-–•·*\s]+/, ""));
          else if (pris.length && /^(article|art\.)\s/i.test(l)) break;
        }
        if (pris.length) {
          v.permanences = pris.join("\n");
        }
      }
      // Réunion(s) publique(s) : lignes portant une date, qui la mentionnent ou la suivent de près
      const iReu = lignes.findIndex(estReunion);
      if (iReu >= 0) {
        const reu = [];
        for (let i = iReu; i < Math.min(lignes.length, iReu + 6); i++) {
          const l = lignes[i].trim();
          if (i > iReu && /permanence/i.test(l) && !estReunion(l)) break;
          if (!new RegExp(RE_DATE, "i").test(l)) continue;
          // Seule la phrase qui porte la date (une ligne de courrier peut en contenir plusieurs).
          const phrase = l.split(/(?<=[.;])\s+(?=[A-ZÉÈÀ])/).find((x) => new RegExp(RE_DATE, "i").test(x)) || l;
          reu.push(phrase.replace(/^[-–•·*\s]+/, ""));
        }
        if (reu.length) v.reunionsPubliques = reu.join("\n");
      }
      // Responsable du projet
      const mo = /(?:pr[ée]sent[ée]e?|d[ée]pos[ée]e?|sollicit[ée]e?|demand[ée]e?|port[ée]e?)\s+par\s+(?:la\s+soci[ée]t[ée]\s+|le\s+|la\s+|l['’]\s*)?([A-ZÉÈÂÎÔ][^,;()]{2,90}?)(?=,|\s+(?:dont|repr[ée]sent|sise?|domicili|ayant|en\s+vue|pour|relati)|\s*\()/u.exec(plat);
      const mo2 = /(?:ma[îi]tre\s+d['’]\s*ouvrage|responsable\s+du\s+projet|p[ée]titionnaire)\s*(?:est|:)\s*(?:la\s+soci[ée]t[ée]\s+|le\s+|la\s+|l['’]\s*)?([A-ZÉÈÂÎÔ][^,;.()]{2,90})/u.exec(plat);
      const mOuv = mo2 || mo;
      if (mOuv) v.maitreOuvrage = propre(mOuv[1]);
      if (/soumis\s+[àa]\s+(?:une\s+)?[ée]valuation\s+environnementale|[ée]tude\s+d['’]\s*impact|avis\s+de\s+l['’]\s*autorit[ée]\s+environnementale/i.test(plat)) v.evaluationEnv = "oui";
    }
    return { type, valeurs: v };
  }

  /** Champs que l'IA locale peut compléter (rubriques rédigées, hors numéros et dates). */
  const CHAMPS_IA = {
    arrete: ["objet", "nature", "autorite", "maitreOuvrage", "communes", "siege", "permanences", "modalites", "publicite", "registres"],
    decision: ["objet", "tribunal", "commissaire", "qualite"],
    courrier: ["objet", "maitreOuvrage", "permanences", "reunionsPubliques", "publicite", "registres", "modalites"],
    autre: ["objet", "autorite", "maitreOuvrage", "communes"]
  };

  return { texteDocument, texteDocx, lirePDF, reperer, typeDocument, dateIso, CHAMPS_IA };
});
