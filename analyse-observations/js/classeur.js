"use strict";
/* =========================================================================
 * Classeur Excel d'analyse des contributions (.xlsx)
 *
 * Classeur Office Open XML natif, sans dépendance :
 *  - « Tableau de bord » : chiffres clés, tableaux et graphiques (positions,
 *    thèmes, canaux, chronologie) ;
 *  - « Thèmes × positions » : matrice colorée et histogramme empilé ;
 *  - « Contributions » : tableau Excel filtrable (une ligne par contribution,
 *    analyse comprise) ;
 *  - « Thèmes (détail) » : une ligne par contribution et par thème, base des
 *    tableaux croisés dynamiques ;
 *  - « Tableaux croisés » : deux tableaux croisés dynamiques (thème × position,
 *    canal × position), actualisés à l'ouverture et modifiables ;
 *  - « Questions MO » : questions au maître d'ouvrage, choix du commissaire
 *    enquêteur, colonnes de réponse ;
 *  - « Méthode » : source, traitement des données, traçabilité.
 *
 * Seule la version traitée des contributions est utilisée (aucune donnée
 * nominative). Fonction pure : testable sous Node.js.
 * ========================================================================= */
(function (racine, fabrique) {
  const m = fabrique(typeof module !== "undefined" && module.exports ? require("./formats.js") : racine.Formats);
  if (typeof module !== "undefined" && module.exports) module.exports = m;
  else racine.Classeur = m;
})(typeof self !== "undefined" ? self : this, function (Formats) {
  const BLEU = "1F3A5F";
  const POSITIONS = [
    { cle: "favorable", libelle: "Favorable", couleur: "2F7D5A" },
    { cle: "défavorable", libelle: "Défavorable", couleur: "B5413B" },
    { cle: "réservé", libelle: "Réservé / avec réserves", couleur: "C58A1C" },
    { cle: "non exprimée", libelle: "Non exprimée", couleur: "8792A2" },
    { cle: "non analysée", libelle: "Non encore analysée", couleur: "C9D0DA" }
  ];
  const BLEUS = ["1F3A5F", "3B6A9E", "5B7C99", "7FA3C9", "A3B5C7", "B9CCE2"];
  const libellePosition = (cle) => (POSITIONS.find((p) => p.cle === cle) || { libelle: cle || "—" }).libelle;

  /* ------------------------------------------------------------------ utilitaires XML */
  const x = (s) =>
    String(s == null ? "" : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const ENTETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
  function col(n) {
    let s = "";
    n += 1;
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }
  const ref = (c, r) => col(c) + (r + 1);
  const plage = (c1, r1, c2, r2) => ref(c1, r1) + ":" + ref(c2, r2);
  const nomFormule = (nom) => "'" + nom.replace(/'/g, "''") + "'";
  const absolu = (nom, c1, r1, c2, r2) => nomFormule(nom) + "!$" + col(c1) + "$" + (r1 + 1) + (c2 == null ? "" : ":$" + col(c2) + "$" + (r2 + 1));
  /** Date JJ/MM/AAAA ou AAAA-MM-JJ → numéro de série Excel (ou null). */
  function serieExcel(v) {
    const s = String(v || "");
    let m = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
    let a, mo, j;
    if (m) [a, mo, j] = [+m[1], +m[2], +m[3]];
    else if ((m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) [j, mo, a] = [+m[1], +m[2], +m[3]];
    else return null;
    const t = Date.UTC(a, mo - 1, j);
    return isNaN(t) ? null : Math.round(t / 86400000) + 25569;
  }
  const dateCourte = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || "") ? iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : String(iso || ""));
  const joindre = (l) => (Array.isArray(l) ? l.filter(Boolean).join(" ; ") : String(l || ""));

  /* ------------------------------------------------------------------ styles */
  // Index des styles de cellule (cellXfs) ; voir STYLES ci-dessous.
  const S = { defaut: 0, entete: 1, texte: 2, titre: 3, note: 4, entier: 5, pct: 6, date: 7, kpi: 8, kpiLib: 9, section: 10, totalLib: 11, totalNb: 12, court: 13, totalPct: 14, saisie: 15, lien: 16 };
  const STYLES =
    ENTETE +
    `<styleSheet xmlns="${NS_MAIN}">` +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>' +
    '<fonts count="9">' +
    '<font><sz val="10"/><color rgb="FF1B2432"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="10"/><color rgb="FF1B2432"/><name val="Calibri"/><family val="2"/></font>' +
    '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>' +
    `<font><b/><sz val="18"/><color rgb="FF${BLEU}"/><name val="Calibri"/><family val="2"/></font>` +
    '<font><i/><sz val="9"/><color rgb="FF55617A"/><name val="Calibri"/><family val="2"/></font>' +
    `<font><b/><sz val="22"/><color rgb="FF${BLEU}"/><name val="Calibri"/><family val="2"/></font>` +
    '<font><sz val="9"/><color rgb="FF55617A"/><name val="Calibri"/><family val="2"/></font>' +
    `<font><b/><sz val="12"/><color rgb="FF${BLEU}"/><name val="Calibri"/><family val="2"/></font>` +
    '<font><u/><sz val="10"/><color rgb="FF1F4E9A"/><name val="Calibri"/><family val="2"/></font>' +
    "</fonts>" +
    '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF${BLEU}"/><bgColor indexed="64"/></patternFill></fill>` +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF6"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF3F6FB"/><bgColor indexed="64"/></patternFill></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF7E6"/><bgColor indexed="64"/></patternFill></fill>' +
    "</fills>" +
    '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border>' +
    '<border><left style="thin"><color rgb="FFD0D7E2"/></left><right style="thin"><color rgb="FFD0D7E2"/></right><top style="thin"><color rgb="FFD0D7E2"/></top><bottom style="thin"><color rgb="FFD0D7E2"/></bottom><diagonal/></border>' +
    `<border><left/><right/><top/><bottom style="medium"><color rgb="FF${BLEU}"/></bottom><diagonal/></border>` +
    "</borders>" +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="17">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1"/>' +
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>' +
    '<xf numFmtId="3" fontId="5" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +
    '<xf numFmtId="0" fontId="6" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="7" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="3" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>' +
    '<xf numFmtId="165" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>' +
    '<xf numFmtId="49" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="8" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    "</cellXfs>" +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '<dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
    "</styleSheet>";

  /* ------------------------------------------------------------------ feuille */
  /** Feuille en construction : cellules { r, c, v, s }, colonnes, fusions, tableaux, graphiques, TCD. */
  function Feuille(nom, couleurOnglet) {
    const f = { nom, couleurOnglet, lignes: new Map(), largeurs: [], hauteurs: new Map(), fusions: [], tableaux: [], graphiques: [], tcd: [], mfc: [], validations: [], gel: null, liens: [] };
    f.ecrire = (r, c, v, s) => {
      if (!f.lignes.has(r)) f.lignes.set(r, new Map());
      f.lignes.get(r).set(c, { v, s: s == null ? S.defaut : s });
      return f;
    };
    /** Titre de feuille : fusion sur n colonnes, filet bleu sous toute la largeur. */
    f.titre = (texte, n) => {
      for (let c = 0; c < n; c++) f.ecrire(0, c, c ? "" : texte, S.titre);
      f.fusions.push(plage(0, 0, n - 1, 0));
      f.hauteurs.set(0, 30);
      return f;
    };
    f.ligne = (r, c0, valeurs, s) => {
      valeurs.forEach((v, i) => f.ecrire(r, c0 + i, v, Array.isArray(s) ? s[i] : s));
      return f;
    };
    return f;
  }

  function xmlFeuille(f, chaines, rels) {
    const cellule = (r, c, cel) => {
      const a = ref(c, r);
      const v = cel.v;
      if (v == null || v === "") return `<c r="${a}" s="${cel.s}"/>`;
      if (typeof v === "number" && isFinite(v)) return `<c r="${a}" s="${cel.s}"><v>${v}</v></c>`;
      if (typeof v === "object" && v.formule) return `<c r="${a}" s="${cel.s}"><f>${x(v.formule)}</f>${v.valeur != null ? `<v>${v.valeur}</v>` : ""}</c>`;
      return `<c r="${a}" s="${cel.s}" t="s"><v>${chaines(String(v).slice(0, 32767))}</v></c>`;
    };
    const rangs = [...f.lignes.keys()].sort((a, b) => a - b);
    const sheetData = rangs
      .map((r) => {
        const cels = f.lignes.get(r);
        const h = f.hauteurs.get(r);
        return `<row r="${r + 1}"${h ? ` ht="${h}" customHeight="1"` : ""}>${[...cels.keys()].sort((a, b) => a - b).map((c) => cellule(r, c, cels.get(c))).join("")}</row>`;
      })
      .join("");
    const vue = f.gel
      ? `<sheetView workbookViewId="0" zoomScale="100"${f.premiere ? ' tabSelected="1"' : ""} showGridLines="${f.grille ? 1 : 0}"><pane${f.gel.c ? ` xSplit="${f.gel.c}"` : ""} ySplit="${f.gel.r}" topLeftCell="${ref(f.gel.c || 0, f.gel.r)}" activePane="${f.gel.c ? "bottomRight" : "bottomLeft"}" state="frozen"/></sheetView>`
      : `<sheetView workbookViewId="0"${f.premiere ? ' tabSelected="1"' : ""} showGridLines="${f.grille ? 1 : 0}"/>`;
    const cols = f.largeurs.length
      ? "<cols>" + f.largeurs.map((w, i) => (w ? `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>` : "")).join("") + "</cols>"
      : "";
    let fin = "";
    if (f.fusions.length) fin += `<mergeCells count="${f.fusions.length}">${f.fusions.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>`;
    let prio = 0;
    for (const m of f.mfc) {
      if (m.type === "echelle")
        fin += `<conditionalFormatting sqref="${m.plage}"><cfRule type="colorScale" priority="${++prio}"><colorScale><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FFFFFFFF"/><color rgb="FF7FA3C9"/></colorScale></cfRule></conditionalFormatting>`;
      if (m.type === "barres")
        fin += `<conditionalFormatting sqref="${m.plage}"><cfRule type="dataBar" priority="${++prio}"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF${m.couleur || "7FA3C9"}"/></dataBar></cfRule></conditionalFormatting>`;
    }
    if (f.validations.length)
      fin += `<dataValidations count="${f.validations.length}">${f.validations.map((v) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${v.plage}"><formula1>"${x(v.liste.join(","))}"</formula1></dataValidation>`).join("")}</dataValidations>`;
    if (f.liens.length) {
      fin += "<hyperlinks>" + f.liens.map((l) => `<hyperlink ref="${l.ref}" location="${x(l.cible)}" display="${x(l.texte)}"/>`).join("") + "</hyperlinks>";
    }
    fin += '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>';
    fin += `<pageSetup paperSize="9" orientation="${f.paysage ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/>`;
    fin += `<headerFooter><oddFooter>${x("&L&8" + f.nom + "&R&8Page &P / &N")}</oddFooter></headerFooter>`;
    if (rels.dessin) fin += `<drawing r:id="${rels.dessin}"/>`;
    if (rels.tableaux.length) fin += `<tableParts count="${rels.tableaux.length}">${rels.tableaux.map((id) => `<tablePart r:id="${id}"/>`).join("")}</tableParts>`;
    return (
      ENTETE +
      `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_R}">` +
      `<sheetPr>${f.couleurOnglet ? `<tabColor rgb="FF${f.couleurOnglet}"/>` : ""}<pageSetUpPr fitToPage="1"/></sheetPr>` +
      `<sheetViews>${vue}</sheetViews><sheetFormatPr defaultRowHeight="14.5"/>` +
      cols +
      `<sheetData>${sheetData}</sheetData>` +
      fin +
      "</worksheet>"
    );
  }

  /* ------------------------------------------------------------------ graphiques */
  const txtRiche = (texte, taille, gras) =>
    `<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${taille}" b="${gras ? 1 : 0}"/></a:pPr><a:r><a:rPr lang="fr-FR" sz="${taille}" b="${gras ? 1 : 0}"><a:solidFill><a:srgbClr val="${BLEU}"/></a:solidFill></a:rPr><a:t>${x(texte)}</a:t></a:r></a:p></c:rich></c:tx>`;
  const remplissage = (c) => `<c:spPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr>`;
  const cacheTexte = (valeurs) => `<c:strCache><c:ptCount val="${valeurs.length}"/>${valeurs.map((v, i) => `<c:pt idx="${i}"><c:v>${x(v)}</c:v></c:pt>`).join("")}</c:strCache>`;
  const cacheNombres = (valeurs) =>
    `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${valeurs.length}"/>${valeurs.map((v, i) => `<c:pt idx="${i}"><c:v>${Number(v) || 0}</c:v></c:pt>`).join("")}</c:numCache>`;
  const etiquettes = (pourcentage) =>
    `<c:dLbls>${pourcentage ? "" : '<c:numFmt formatCode="#,##0;;" sourceLinked="0"/>'}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="900" b="1"><a:solidFill><a:srgbClr val="${pourcentage ? "FFFFFF" : "374151"}"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="fr-FR"/></a:p></c:txPr><c:showLegendKey val="0"/><c:showVal val="${pourcentage ? 0 : 1}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${pourcentage ? 1 : 0}"/><c:showBubbleSize val="0"/>${pourcentage ? '<c:showLeaderLines val="0"/>' : ""}</c:dLbls>`;
  const axeTexte = (taille) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${taille || 900}"><a:solidFill><a:srgbClr val="374151"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="fr-FR"/></a:p></c:txPr>`;
  const legende = (pos) => `<c:legend><c:legendPos val="${pos}"/><c:overlay val="0"/>${axeTexte(900)}</c:legend>`;

  /**
   * g = { type: "anneau" | "barres" (horizontales) | "colonnes" | "empile" (barres horizontales empilées),
   *       titre, feuille, cat: { c, r1, r2, valeurs }, series: [{ nom, c, valeurs, couleur }], couleurs (anneau) }
   */
  function xmlGraphique(g) {
    const fCat = absolu(g.feuille, g.cat.c, g.cat.r1, g.cat.c, g.cat.r2);
    const ser = (s, i) => {
      const fVal = absolu(g.feuille, s.c, g.cat.r1, s.c, g.cat.r2);
      const points =
        g.type === "anneau"
          ? g.couleurs.map((c, k) => `<c:dPt><c:idx val="${k}"/><c:bubble3D val="0"/>${remplissage(c)}</c:dPt>`).join("")
          : "";
      return (
        `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${x(s.nom)}</c:v></c:tx>` +
        (g.type === "anneau" ? "" : remplissage(s.couleur || BLEUS[i % BLEUS.length])) +
        (g.type === "anneau" ? "" : '<c:invertIfNegative val="0"/>') +
        points +
        etiquettes(g.type === "anneau") +
        `<c:cat><c:strRef><c:f>${x(fCat)}</c:f>${cacheTexte(g.cat.valeurs)}</c:strRef></c:cat>` +
        `<c:val><c:numRef><c:f>${x(fVal)}</c:f>${cacheNombres(s.valeurs)}</c:numRef></c:val>` +
        "</c:ser>"
      );
    };
    let trace;
    if (g.type === "anneau") {
      trace = `<c:doughnutChart><c:varyColors val="1"/>${g.series.map(ser).join("")}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
    } else {
      const horizontal = g.type === "barres" || g.type === "empile";
      const empile = g.type === "empile";
      trace =
        `<c:barChart><c:barDir val="${horizontal ? "bar" : "col"}"/><c:grouping val="${empile ? "stacked" : "clustered"}"/><c:varyColors val="0"/>` +
        g.series.map(ser).join("") +
        `<c:gapWidth val="${empile ? 55 : 70}"/>${empile ? '<c:overlap val="100"/>' : ""}<c:axId val="5001"/><c:axId val="5002"/></c:barChart>` +
        `<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="${horizontal ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "l" : "b"}"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:ln></c:spPr>${axeTexte(900)}<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
        `<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${horizontal ? "b" : "l"}"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E2E8F0"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${axeTexte(800)}<c:crossAx val="5001"/><c:crosses val="${horizontal ? "max" : "autoZero"}"/><c:crossBetween val="between"/></c:valAx>`;
    }
    return (
      ENTETE +
      '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<c:lang val="fr-FR"/><c:roundedCorners val="0"/>' +
      `<c:chart><c:title>${txtRiche(g.titre, 1200, true)}<c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>` +
      `<c:plotArea><c:layout/>${trace}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>` +
      (g.type === "anneau" ? legende("r") : g.series.length > 1 ? legende("b") : "") +
      '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
      '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="D0D7E2"/></a:solidFill></a:ln></c:spPr>' +
      '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr><a:latin typeface="Calibri"/></a:defRPr></a:pPr><a:endParaRPr lang="fr-FR"/></a:p></c:txPr>' +
      "</c:chartSpace>"
    );
  }
  function xmlDessin(graphiques, premierId) {
    return (
      ENTETE +
      '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      graphiques
        .map(
          (g, i) =>
            `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${g.ancre[0]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.ancre[1]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${g.ancre[2]}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.ancre[3]}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>` +
            `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${premierId + i}" name="Graphique ${premierId + i}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>` +
            `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${NS_R}" r:id="rIdG${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`
        )
        .join("") +
      "</xdr:wsDr>"
    );
  }

  /* ------------------------------------------------------------------ tableaux croisés dynamiques */
  /**
   * Cache commun : source = plage d'une feuille (en-têtes + lignes), tous les champs en éléments partagés.
   * t = { feuille, champs: [noms], lignes: [[valeurs texte]] }
   */
  function cacheTCD(t) {
    const num = new Set(t.numeriques || []);
    const elements = t.champs.map((_, k) => (num.has(k) ? [] : [...new Set(t.lignes.map((l) => String(l[k])))]));
    const index = elements.map((el) => new Map(el.map((v, i) => [v, i])));
    const champCache = (nom, k) => {
      if (!num.has(k)) return `<cacheField name="${x(nom)}" numFmtId="0"><sharedItems count="${elements[k].length}">${elements[k].map((v) => `<s v="${x(v)}"/>`).join("")}</sharedItems></cacheField>`;
      const v = t.lignes.map((l) => Number(l[k]) || 0);
      return `<cacheField name="${x(nom)}" numFmtId="0"><sharedItems containsSemiMixedTypes="0" containsString="0" containsNumber="1" containsInteger="1" minValue="${Math.min(...v)}" maxValue="${Math.max(...v)}"/></cacheField>`;
    };
    const fin = plage(0, 0, t.champs.length - 1, t.lignes.length);
    const definition =
      ENTETE +
      `<pivotCacheDefinition xmlns="${NS_MAIN}" xmlns:r="${NS_R}" r:id="rId1" refreshOnLoad="1" refreshedBy="Kit Campus IAles" createdVersion="6" refreshedVersion="6" minRefreshableVersion="3" recordCount="${t.lignes.length}">` +
      `<cacheSource type="worksheet"><worksheetSource ref="${fin}" sheet="${x(t.feuille)}"/></cacheSource>` +
      `<cacheFields count="${t.champs.length}">` +
      t.champs.map(champCache).join("") +
      "</cacheFields></pivotCacheDefinition>";
    const enregistrements =
      ENTETE +
      `<pivotCacheRecords xmlns="${NS_MAIN}" xmlns:r="${NS_R}" count="${t.lignes.length}">` +
      t.lignes.map((l) => "<r>" + l.map((v, k) => (num.has(k) ? `<n v="${Number(v) || 0}"/>` : `<x v="${index[k].get(String(v))}"/>`)).join("") + "</r>").join("") +
      "</pivotCacheRecords>";
    return { definition, enregistrements, elements };
  }
  /** p = { nom, cache (résultat de cacheTCD), champs (noms), ligne, colonne, valeur (index des champs), c0, r0, ordreLignes, ordreColonnes } */
  function xmlTCD(p) {
    const el = p.cache.elements;
    const ordre = (k, prefere) => {
      const tous = el[k].map((v, i) => [v, i]);
      if (!prefere) return tous.sort((a, b) => a[0].localeCompare(b[0], "fr")).map((t) => t[1]);
      return tous.sort((a, b) => (prefere.indexOf(a[0]) + 1 || 999) - (prefere.indexOf(b[0]) + 1 || 999)).map((t) => t[1]);
    };
    const lignes = ordre(p.ligne, p.ordreLignes);
    const colonnes = ordre(p.colonne, p.ordreColonnes);
    const largeur = 1 + colonnes.length + 1;
    const hauteur = 2 + lignes.length + 1;
    const champ = (k) => {
      if (k === p.ligne || k === p.colonne) {
        const o = k === p.ligne ? lignes : colonnes;
        return `<pivotField axis="${k === p.ligne ? "axisRow" : "axisCol"}" showAll="0"><items count="${o.length + 1}">${o.map((i) => `<item x="${i}"/>`).join("")}<item t="default"/></items></pivotField>`;
      }
      return `<pivotField${k === p.valeur ? ' dataField="1"' : ""} showAll="0"/>`;
    };
    const items = (o) => o.map((_, i) => (i ? `<i><x v="${i}"/></i>` : "<i><x/></i>")).join("") + '<i t="grand"><x/></i>';
    return (
      ENTETE +
      `<pivotTableDefinition xmlns="${NS_MAIN}" name="${x(p.nom)}" cacheId="${p.cacheId}" applyNumberFormats="0" applyBorderFormats="0" applyFontFormats="0" applyPatternFormats="0" applyAlignmentFormats="0" applyWidthHeightFormats="1" dataCaption="Valeurs" updatedVersion="6" minRefreshableVersion="3" useAutoFormatting="1" itemPrintTitles="1" createdVersion="6" indent="0" outline="1" outlineData="1" multipleFieldFilters="0" rowHeaderCaption="${x(p.champs[p.ligne])}" colHeaderCaption="${x(p.champs[p.colonne])}">` +
      `<location ref="${plage(p.c0, p.r0, p.c0 + largeur - 1, p.r0 + hauteur - 1)}" firstHeaderRow="1" firstDataRow="2" firstDataCol="1"/>` +
      `<pivotFields count="${p.champs.length}">${p.champs.map((_, k) => champ(k)).join("")}</pivotFields>` +
      `<rowFields count="1"><field x="${p.ligne}"/></rowFields><rowItems count="${lignes.length + 1}">${items(lignes)}</rowItems>` +
      `<colFields count="1"><field x="${p.colonne}"/></colFields><colItems count="${colonnes.length + 1}">${items(colonnes)}</colItems>` +
      `<dataFields count="1"><dataField name="${x(p.libelleValeur)}" fld="${p.valeur}"${p.somme ? "" : ' subtotal="count"'} baseField="0" baseItem="0"/></dataFields>` +
      '<pivotTableStyleInfo name="PivotStyleMedium2" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/>' +
      "</pivotTableDefinition>"
    );
  }

  /* ------------------------------------------------------------------ construction du classeur */
  /**
   * s : résultat de Rapport.calculer ; d : données du rapport (source, synthèse…) ;
   * o : { objet, questions: [{ texte, theme, refs, retenue, ajoutee }], version, genereLe, empreinte, libelleSource }
   * Renvoie un Uint8Array (.xlsx).
   */
  function construire(s, d, o) {
    o = o || {};
    const feuilles = [];
    const genere = o.genereLe ? new Date(o.genereLe) : new Date();
    const dateGen = genere.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const sousTitre = (o.objet ? o.objet + " — " : "") + "document établi le " + dateGen + " à partir de la version traitée des contributions (aucune donnée nominative).";
    const total = s.total || 0;
    const parPosition = POSITIONS.map((p) => ({ ...p, n: s.lignes.filter((l) => l.position === p.cle).length })).filter((p) => p.n || p.cle !== "non analysée");
    const themes = s.themes.filter((t) => t.n);
    const questions = o.questions || [];
    const retenues = questions.filter((q) => q.retenue).length;

    /* ---- Tableau de bord ---- */
    const tb = Feuille("Tableau de bord", BLEU);
    tb.premiere = true;
    tb.paysage = true;
    tb.largeurs = [30, 14, 14, 3, 14, 14, 14, 14, 13, 13, 13, 13, 13];
    tb.titre("Dépouillement des observations du public", 13);
    tb.ecrire(1, 0, sousTitre, S.note);
    tb.fusions.push("A2:M2");
    tb.hauteurs.set(1, 28);
    const chiffres = [
      ["Contributions", total],
      ["Analysées par l’IA", s.analysees],
      ["Questions retenues", retenues],
      ...POSITIONS.slice(0, 4).map((p) => [p.libelle, s.lignes.filter((l) => l.position === p.cle).length])
    ];
    // Tuiles de chiffres clés : libellé (ligne 4) et valeur (ligne 5), deux colonnes par tuile à partir de B.
    const tuiles = [0, 1, 2, 4, 5, 6, 7];
    chiffres.forEach(([lib, val], i) => {
      tb.ecrire(3, tuiles[i], lib, S.kpiLib);
      tb.ecrire(4, tuiles[i], val, S.kpi);
    });
    tb.hauteurs.set(3, 26);
    tb.hauteurs.set(4, 40);
    // Tableaux de données (colonnes A à C), graphiques à droite (E à M).
    let r = 7;
    const bloc = (titre, entetes, lignes, totalLigne) => {
      if (!lignes.length) lignes = [["—", 0, 0]];
      tb.ecrire(r, 0, titre, S.section);
      r += 1;
      tb.ligne(r, 0, entetes, S.entete);
      const r1 = r + 1;
      lignes.forEach((l, i) => tb.ligne(r1 + i, 0, l, [S.court, S.entier, S.pct]));
      const r2 = r1 + lignes.length - 1;
      tb.mfc.push({ type: "barres", plage: plage(1, r1, 1, r2) });
      r = r2 + 1;
      if (totalLigne) {
        tb.ligne(r, 0, totalLigne, [S.totalLib, S.totalNb, S.totalPct]);
        r += 1;
      }
      const res = { r1, r2, titre: r1 - 2 };
      r = Math.max(r + 2, res.titre + 18);
      return res;
    };
    const pct = (n, t) => (t ? n / t : 0);
    const bPos = bloc(
      "Positions exprimées",
      ["Position", "Contributions", "Part"],
      parPosition.map((p) => [p.libelle, p.n, pct(p.n, total)]),
      ["Total", total, 1]
    );
    tb.graphiques.push({
      type: "anneau",
      titre: "Positions exprimées",
      ancre: [4, bPos.titre, 13, bPos.titre + 16],
      cat: { c: 0, r1: bPos.r1, r2: bPos.r2, valeurs: parPosition.map((p) => p.libelle) },
      series: [{ nom: "Contributions", c: 1, valeurs: parPosition.map((p) => p.n) }],
      couleurs: parPosition.map((p) => p.couleur)
    });
    const bThe = bloc(
      "Contributions par thème",
      ["Thème", "Contributions", "Part du total"],
      themes.map((t) => [t.nom, t.n, pct(t.n, total)])
    );
    tb.graphiques.push({
      type: "barres",
      titre: "Contributions par thème",
      ancre: [4, bThe.titre, 13, bThe.titre + Math.max(16, themes.length + 6)],
      cat: { c: 0, r1: bThe.r1, r2: bThe.r2, valeurs: themes.map((t) => t.nom) },
      series: [{ nom: "Contributions", c: 1, valeurs: themes.map((t) => t.n), couleur: BLEU }]
    });
    r = Math.max(r, bThe.titre + Math.max(16, themes.length + 6) + 2);
    const bCan = bloc(
      "Contributions par canal de dépôt",
      ["Canal", "Contributions", "Part"],
      s.parCanal.map(([c, n]) => [c, n, pct(n, total)])
    );
    tb.graphiques.push({
      type: "colonnes",
      titre: "Contributions par canal",
      ancre: [4, bCan.titre, 13, bCan.titre + 16],
      cat: { c: 0, r1: bCan.r1, r2: bCan.r2, valeurs: s.parCanal.map(([c]) => c) },
      series: [{ nom: "Contributions", c: 1, valeurs: s.parCanal.map(([, n]) => n), couleur: "3B6A9E" }]
    });
    const jours = [...s.parJour.entries()].filter(([j]) => j).sort((a, b) => (a[0] > b[0] ? 1 : -1));
    if (jours.length) {
      const bJour = bloc(
        "Contributions par jour de dépôt",
        ["Date", "Contributions", "Part"],
        jours.map(([j, n]) => [dateCourte(j), n, pct(n, total)])
      );
      tb.graphiques.push({
        type: "colonnes",
        titre: "Chronologie des dépôts",
        ancre: [4, bJour.titre, 13, bJour.titre + 16],
        cat: { c: 0, r1: bJour.r1, r2: bJour.r2, valeurs: jours.map(([j]) => dateCourte(j)) },
        series: [{ nom: "Contributions", c: 1, valeurs: jours.map(([, n]) => n), couleur: "5B7C99" }]
      });
    }
    feuilles.push(tb);

    /* ---- Thèmes × positions ---- */
    const tp = Feuille("Thèmes × positions", "3B6A9E");
    tp.paysage = true;
    tp.largeurs = [34].concat(POSITIONS.map(() => 14), [12]);
    tp.titre("Croisement des thèmes et des positions exprimées", POSITIONS.length + 2);
    tp.ecrire(1, 0, "Nombre de contributions ; une contribution peut relever de plusieurs thèmes. Les couleurs signalent les effectifs les plus élevés.", S.note);
    tp.fusions.push(plage(0, 1, POSITIONS.length + 1, 1));
    tp.hauteurs.set(1, 26);
    tp.ligne(3, 0, ["Thème"].concat(POSITIONS.map((p) => p.libelle), ["Total"]), S.entete);
    tp.hauteurs.set(3, 30);
    themes.forEach((t, i) => tp.ligne(4 + i, 0, [t.nom].concat(POSITIONS.map((p) => t.positions[p.cle] || 0), [t.n]), [S.court].concat(POSITIONS.map(() => S.entier), [S.totalNb])));
    const rFinTP = 4 + Math.max(0, themes.length - 1);
    if (themes.length) tp.mfc.push({ type: "echelle", plage: plage(1, 4, POSITIONS.length - 1, rFinTP) });
    tp.gel = { r: 4, c: 1 };
    if (themes.length)
      tp.graphiques.push({
        type: "empile",
        titre: "Positions exprimées par thème",
        ancre: [0, rFinTP + 3, POSITIONS.length + 2, rFinTP + 5 + Math.max(16, themes.length * 2)],
        cat: { c: 0, r1: 4, r2: rFinTP, valeurs: themes.map((t) => t.nom) },
        series: POSITIONS.map((p, k) => ({ nom: p.libelle, c: 1 + k, valeurs: themes.map((t) => t.positions[p.cle] || 0), couleur: p.couleur }))
      });
    feuilles.push(tp);

    /* ---- Contributions (tableau Excel) ---- */
    const ct = Feuille("Contributions", "2F7D5A");
    ct.paysage = true;
    const aDes = (cle) => s.lignes.some((l) => l.e[cle] && String(l.e[cle]).trim());
    // Déposant (pseudonyme ou nom en enquête parcellaire) : rapproche les contributions d’une même personne
    // déposées sur plusieurs canaux. Colonne omise si les auteurs ne sont pas distinguables (anonymisation).
    const deposant = (l) => {
      const a = String(l.e.auteur || "").trim();
      const p = a.match(/\[PSEUDO-\d+\]/g);
      return p ? p.join(", ") : /^\[[A-ZÉ_ -]+\]$|^anonyme$/i.test(a) ? "" : a;
    };
    const parDeposant = new Map();
    for (const l of s.lignes) {
      const d = deposant(l);
      if (d) parDeposant.set(d, (parDeposant.get(d) || 0) + 1);
    }
    const avecDeposant = parDeposant.size > 1;
    const colonnes = [
      { titre: "Réf.", l: 9, v: (l) => String(l.e.id), s: S.court },
      { titre: "Date", l: 11, v: (l) => serieExcel(l.date || l.e.date) || String(l.e.date || ""), s: S.date },
      { titre: "Canal", l: 16, v: (l) => l.canal, s: S.court },
      avecDeposant ? { titre: "Déposant", l: 16, v: (l) => deposant(l), s: S.court } : null,
      avecDeposant ? { titre: "Contributions du déposant", l: 12, v: (l) => (deposant(l) ? parDeposant.get(deposant(l)) : ""), s: S.court } : null,
      aDes("typologie") ? { titre: "Typologie", l: 16, v: (l) => l.e.typologie || "", s: S.court } : null,
      aDes("organisme") ? { titre: "Organisme", l: 22, v: (l) => l.e.organisme || "", s: S.texte } : null,
      { titre: "Objet", l: 28, v: (l) => l.e.objet || "", s: S.texte },
      aDes("themeDeclare") ? { titre: "Thème déclaré", l: 20, v: (l) => l.e.themeDeclare || "", s: S.texte } : null,
      aDes("lieu") ? { titre: "Localisation du déposant", l: 22, v: (l) => l.e.lieu || "", s: S.texte } : null,
      aDes("emplacement") ? { titre: "Emplacement concerné", l: 22, v: (l) => l.e.emplacement || "", s: S.texte } : null,
      aDes("parcelle") ? { titre: "Référence parcellaire", l: 18, v: (l) => l.e.parcelle || "", s: S.court } : null,
      aDes("pieces") ? { titre: "Pièces jointes", l: 18, v: (l) => l.e.pieces || "", s: S.texte } : null,
      { titre: "Position", l: 22, v: (l) => libellePosition(l.position), s: S.court },
      { titre: "Thème principal", l: 30, v: (l) => l.themes[0] || "Sans thème", s: S.court },
      { titre: "Thèmes (grille)", l: 28, v: (l) => l.themes.join(" ; "), s: S.texte },
      { titre: "Thèmes relevés par l’IA", l: 28, v: (l) => (l.a ? joindre(l.a.themes) : ""), s: S.texte },
      { titre: "Synthèse neutre", l: 50, v: (l) => (l.a ? l.a.synthese || "" : ""), s: S.texte },
      { titre: "Demandes", l: 40, v: (l) => (l.a ? joindre(l.a.demandes) : ""), s: S.texte },
      { titre: "Questions", l: 40, v: (l) => (l.a ? joindre(l.a.questions) : ""), s: S.texte },
      { titre: "Points à vérifier", l: 36, v: (l) => (l.a ? joindre(l.a.points) : ""), s: S.texte },
      { titre: "Texte (version traitée)", l: 70, v: (l) => (l.e.contexte ? l.e.contexte + "\n\n" : "") + (l.e.texte || ""), s: S.texte }
    ].filter(Boolean);
    ct.largeurs = colonnes.map((c) => c.l);
    ct.titre("Contributions du public et fiches d’analyse", 7);
    ct.ecrire(1, 0, "Tableau filtrable : utilisez les flèches des en-têtes (position, thème, canal…). Les textes sont ceux de la version traitée.", S.note);
    ct.fusions.push(plage(0, 1, 6, 1));
    const enteteCt = 3;
    ct.ligne(enteteCt, 0, colonnes.map((c) => c.titre), S.entete);
    ct.hauteurs.set(enteteCt, 30);
    s.lignes.forEach((l, i) => colonnes.forEach((c, k) => ct.ecrire(enteteCt + 1 + i, k, c.v(l), c.s)));
    ct.gel = { r: enteteCt + 1, c: 1 };
    ct.tableaux.push({ nom: "TContributions", c1: 0, r1: enteteCt, c2: colonnes.length - 1, r2: enteteCt + Math.max(1, s.lignes.length), colonnes: colonnes.map((c) => c.titre) });
    if (!s.lignes.length) ct.ligne(enteteCt + 1, 0, colonnes.map(() => ""), S.texte);
    feuilles.push(ct);

    /* ---- Thèmes (détail) : base des tableaux croisés ---- */
    const td = Feuille("Thèmes (détail)", "5B7C99");
    // « Contribution » vaut 1 sur la première ligne de chaque contribution : sa somme compte les contributions
    // distinctes (une contribution à plusieurs thèmes figure sur plusieurs lignes).
    const champsTCD = ["Réf.", "Thème", "Position", "Canal", "Contribution"];
    const lignesTCD = [];
    for (const l of s.lignes) {
      (l.themes.length ? l.themes : ["Sans thème"]).forEach((t, k) => lignesTCD.push([String(l.e.id), t, libellePosition(l.position), l.canal || "—", k ? 0 : 1]));
    }
    if (!lignesTCD.length) lignesTCD.push(["—", "Sans thème", "—", "—", 0]);
    td.largeurs = [10, 34, 24, 22, 13];
    td.ligne(0, 0, champsTCD, S.entete);
    lignesTCD.forEach((l, i) => td.ligne(1 + i, 0, l, [S.court, S.court, S.court, S.court, S.entier]));
    td.gel = { r: 1, c: 0 };
    td.tableaux.push({ nom: "TThemes", c1: 0, r1: 0, c2: 4, r2: lignesTCD.length, colonnes: champsTCD });
    feuilles.push(td);

    /* ---- Tableaux croisés dynamiques ---- */
    const tc = Feuille("Tableaux croisés", "C58A1C");
    tc.paysage = true;
    tc.grille = true;
    tc.largeurs = [34, 13, 13, 13, 13, 13, 12, 3, 3, 26, 13, 13, 13, 13, 13, 12];
    tc.titre("Tableaux croisés dynamiques", 7);
    tc.ecrire(1, 0, "Actualisés à l’ouverture du classeur. Cliquez dans un tableau pour afficher la liste des champs : faites glisser Thème, Position ou Canal en lignes ou en colonnes pour d’autres croisements ; clic droit > Actualiser après modification des données.", S.note);
    tc.fusions.push("A2:P2");
    tc.hauteurs.set(1, 30);
    const cache = cacheTCD({ feuille: td.nom, champs: champsTCD, lignes: lignesTCD, numeriques: [4] });
    const ordrePos = POSITIONS.map((p) => p.libelle);
    // Valeurs affichées avant actualisation (mêmes calculs que le tableau croisé).
    const pre = (kLigne, kCol, c0, r0, ordreLignes, libelle, poids) => {
      const vals = (k, prefere) => {
        const v = [...new Set(lignesTCD.map((l) => l[k]))];
        return prefere ? v.sort((a, b) => (prefere.indexOf(a) + 1 || 999) - (prefere.indexOf(b) + 1 || 999)) : v.sort((a, b) => a.localeCompare(b, "fr"));
      };
      const lig = vals(kLigne, ordreLignes);
      const cols = vals(kCol, ordrePos);
      tc.ecrire(r0, c0, libelle, S.totalLib);
      tc.ecrire(r0, c0 + 1, "Position", S.totalLib);
      tc.ligne(r0 + 1, c0, [champsTCD[kLigne]].concat(cols, ["Total général"]), S.entete);
      lig.forEach((v, i) => {
        const n = cols.map((c) => lignesTCD.filter((l) => l[kLigne] === v && l[kCol] === c).reduce((t, l) => t + poids(l), 0));
        tc.ligne(r0 + 2 + i, c0, [v].concat(n.map((x) => x || ""), [n.reduce((a, b) => a + b, 0)]), [S.court].concat(n.map(() => S.entier), [S.totalNb]));
      });
      const tot = cols.map((c) => lignesTCD.filter((l) => l[kCol] === c).reduce((t, l) => t + poids(l), 0));
      tc.ligne(r0 + 2 + lig.length, c0, ["Total général"].concat(tot, [tot.reduce((a, b) => a + b, 0)]), [S.totalLib].concat(tot.map(() => S.totalNb), [S.totalNb]));
    };
    const ordreThemes = s.themes.map((t) => t.nom).concat(["Sans thème"]);
    pre(1, 2, 0, 3, ordreThemes, "Contributions par thème", () => 1);
    pre(3, 2, 9, 3, null, "Contributions", (l) => l[4]);
    tc.tcd.push({ nom: "TCD_Themes_Positions", cacheId: 1, champs: champsTCD, ligne: 1, colonne: 2, valeur: 0, c0: 0, r0: 3, ordreLignes: ordreThemes, ordreColonnes: ordrePos, libelleValeur: "Contributions par thème" });
    tc.tcd.push({ nom: "TCD_Canaux_Positions", cacheId: 1, champs: champsTCD, ligne: 3, colonne: 2, valeur: 4, somme: true, c0: 9, r0: 3, ordreLignes: null, ordreColonnes: ordrePos, libelleValeur: "Contributions" });
    feuilles.push(tc);

    /* ---- Questions au maître d'ouvrage ---- */
    const qm = Feuille("Questions MO", "B5413B");
    qm.paysage = true;
    qm.largeurs = [6, 26, 60, 18, 11, 45, 45];
    qm.titre("Questions au maître d’ouvrage", 7);
    qm.ecrire(1, 0, `${retenues} question(s) retenue(s) par le commissaire enquêteur sur ${questions.length}. Colonne « Retenue » : Oui / Non (liste). Colonnes de réponse à compléter.`, S.note);
    qm.fusions.push("A2:G2");
    const champsQ = ["N°", "Thème", "Question", "Contributions", "Retenue", "Réponse du maître d’ouvrage", "Appréciation du commissaire enquêteur"];
    qm.ligne(3, 0, champsQ, S.entete);
    qm.hauteurs.set(3, 30);
    questions.forEach((q, i) =>
      qm.ligne(4 + i, 0, [i + 1, q.theme || "", q.texte, q.ajoutee ? "commissaire enquêteur" : (q.refs || []).join(", "), q.retenue ? "Oui" : "Non", "", ""], [S.entier, S.texte, S.texte, S.texte, S.court, S.saisie, S.saisie])
    );
    if (!questions.length) qm.ligne(4, 0, ["", "", "Aucune question relevée.", "", "", "", ""], S.texte);
    qm.gel = { r: 4, c: 0 };
    qm.validations.push({ plage: plage(4, 4, 4, 4 + Math.max(0, questions.length - 1)), liste: ["Oui", "Non"] });
    qm.tableaux.push({ nom: "TQuestions", c1: 0, r1: 3, c2: 6, r2: 3 + Math.max(1, questions.length), colonnes: champsQ });
    feuilles.push(qm);

    /* ---- Méthode ---- */
    const me = Feuille("Méthode", "8792A2");
    me.largeurs = [34, 90];
    me.titre("Méthode et traçabilité", 2);
    const infos = [
      ["Source des contributions", o.libelleSource || d.source || ""],
      ["Contributions / analysées", `${total} / ${s.analysees}`],
      ["Protection des données", "Textes de la version traitée (pseudonymisée ou anonymisée) : noms, adresses et coordonnées remplacés par des balises ([PERSONNE], [ADRESSE]…). Aucune donnée nominative."],
      ["Positions", "Position exprimée par l’auteur (favorable, défavorable, réservée, non exprimée), relevée par l’IA locale dans chaque fiche d’analyse, à vérifier par le commissaire enquêteur."],
      ["Thèmes (grille)", "Grille de mots-clés fixe et reproductible (une contribution peut relever de plusieurs thèmes). Thème principal : premier thème de la grille rencontré."],
      ["Thèmes relevés par l’IA", "Thèmes proposés par l’IA dans la fiche d’analyse (indicatifs)."],
      ["Questions au maître d’ouvrage", `Questions dédoublonnées ; ${retenues} retenue(s) par le commissaire enquêteur.`],
      ["Modèle(s) d’IA", (s.modeles || []).join(", ") || "—"],
      ["Empreinte SHA-256 des données", o.empreinte || "—"],
      ["Outil", "Kit « Analyse des observations » " + (o.version ? "version " + o.version : "") + " — Campus IAlès (exécution locale, sans télémétrie)"],
      ["Établi le", genere.toLocaleString("fr-FR")]
    ];
    infos.forEach(([k, v], i) => me.ligne(2 + i, 0, [k, v], [S.totalLib, S.texte]));
    me.ecrire(3 + infos.length, 0, "Feuilles du classeur", S.section);
    [
      ["Tableau de bord", "Chiffres clés, tableaux et graphiques."],
      ["Thèmes × positions", "Matrice des effectifs et histogramme empilé."],
      ["Contributions", "Une ligne par contribution, fiche d’analyse comprise (tableau filtrable)."],
      ["Thèmes (détail)", "Une ligne par contribution et par thème : base des tableaux croisés (colonne « Contribution » = 1 sur la première ligne de chaque contribution, pour compter les contributions distinctes)."],
      ["Tableaux croisés", "Tableaux croisés dynamiques modifiables."],
      ["Questions MO", "Questions au maître d’ouvrage, choix du commissaire enquêteur, réponses à compléter."]
    ].forEach(([nom, desc], i) => {
      const rr = 4 + infos.length + i;
      me.ligne(rr, 0, [nom, desc], [S.lien, S.texte]);
      me.liens.push({ ref: ref(0, rr), cible: nomFormule(nom) + "!A1", texte: nom });
    });
    feuilles.push(me);

    return assembler(feuilles, [{ cache, cacheId: 1, feuilleTCD: tc }]);
  }

  /* ------------------------------------------------------------------ assemblage du paquet */
  function assembler(feuilles, caches) {
    const chaines = new Map();
    const indexChaine = (v) => {
      if (!chaines.has(v)) chaines.set(v, chaines.size);
      return chaines.get(v);
    };
    const fichiers = [];
    const types = [];
    const ajouter = (nom, contenu, type) => {
      fichiers.push({ nom, contenu });
      if (type) types.push(`<Override PartName="/${nom}" ContentType="${type}"/>`);
    };
    const T = "application/vnd.openxmlformats-officedocument.";
    let nGraph = 0;
    let nDessin = 0;
    let nTableau = 0;
    let nTCD = 0;
    const relsClasseur = [];
    feuilles.forEach((f, i) => {
      const relsFeuille = [];
      const rels = { dessin: null, tableaux: [] };
      if (f.graphiques.length) {
        nDessin += 1;
        rels.dessin = "rIdDessin";
        relsFeuille.push(`<Relationship Id="rIdDessin" Type="${REL}drawing" Target="../drawings/drawing${nDessin}.xml"/>`);
        const relsDessin = [];
        f.graphiques.forEach((g, k) => {
          nGraph += 1;
          ajouter(`xl/charts/chart${nGraph}.xml`, xmlGraphique(Object.assign({ feuille: f.nom }, g)), T + "drawingml.chart+xml");
          relsDessin.push(`<Relationship Id="rIdG${k + 1}" Type="${REL}chart" Target="../charts/chart${nGraph}.xml"/>`);
        });
        ajouter(`xl/drawings/drawing${nDessin}.xml`, xmlDessin(f.graphiques, 2), T + "drawing+xml");
        ajouter(`xl/drawings/_rels/drawing${nDessin}.xml.rels`, ENTETE + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsDessin.join("")}</Relationships>`);
      }
      f.tableaux.forEach((t, k) => {
        nTableau += 1;
        const id = "rIdTab" + (k + 1);
        rels.tableaux.push(id);
        relsFeuille.push(`<Relationship Id="${id}" Type="${REL}table" Target="../tables/table${nTableau}.xml"/>`);
        const r = plage(t.c1, t.r1, t.c2, t.r2);
        ajouter(
          `xl/tables/table${nTableau}.xml`,
          ENTETE +
            `<table xmlns="${NS_MAIN}" id="${nTableau}" name="${t.nom}" displayName="${t.nom}" ref="${r}" totalsRowShown="0"><autoFilter ref="${r}"/>` +
            `<tableColumns count="${t.colonnes.length}">${t.colonnes.map((c, j) => `<tableColumn id="${j + 1}" name="${x(c)}"/>`).join("")}</tableColumns>` +
            '<tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>',
          T + "spreadsheetml.table+xml"
        );
      });
      for (const p of f.tcd) {
        nTCD += 1;
        const c = caches.find((k) => k.cacheId === p.cacheId);
        relsFeuille.push(`<Relationship Id="rIdTCD${nTCD}" Type="${REL}pivotTable" Target="../pivotTables/pivotTable${nTCD}.xml"/>`);
        ajouter(`xl/pivotTables/pivotTable${nTCD}.xml`, xmlTCD(Object.assign({ cache: c.cache }, p)), T + "spreadsheetml.pivotTable+xml");
        ajouter(
          `xl/pivotTables/_rels/pivotTable${nTCD}.xml.rels`,
          ENTETE + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}pivotCacheDefinition" Target="../pivotCache/pivotCacheDefinition${p.cacheId}.xml"/></Relationships>`
        );
      }
      ajouter(`xl/worksheets/sheet${i + 1}.xml`, xmlFeuille(f, indexChaine, rels), T + "spreadsheetml.worksheet+xml");
      if (relsFeuille.length)
        ajouter(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, ENTETE + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsFeuille.join("")}</Relationships>`);
      relsClasseur.push(`<Relationship Id="rIdF${i + 1}" Type="${REL}worksheet" Target="worksheets/sheet${i + 1}.xml"/>`);
    });
    for (const c of caches) {
      ajouter(`xl/pivotCache/pivotCacheDefinition${c.cacheId}.xml`, c.cache.definition, T + "spreadsheetml.pivotCacheDefinition+xml");
      ajouter(`xl/pivotCache/pivotCacheRecords${c.cacheId}.xml`, c.cache.enregistrements, T + "spreadsheetml.pivotCacheRecords+xml");
      ajouter(
        `xl/pivotCache/_rels/pivotCacheDefinition${c.cacheId}.xml.rels`,
        ENTETE + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}pivotCacheRecords" Target="pivotCacheRecords${c.cacheId}.xml"/></Relationships>`
      );
      relsClasseur.push(`<Relationship Id="rIdPC${c.cacheId}" Type="${REL}pivotCacheDefinition" Target="pivotCache/pivotCacheDefinition${c.cacheId}.xml"/>`);
    }
    const listeChaines = [...chaines.keys()];
    ajouter(
      "xl/sharedStrings.xml",
      ENTETE + `<sst xmlns="${NS_MAIN}" count="${listeChaines.length}" uniqueCount="${listeChaines.length}">${listeChaines.map((v) => `<si><t xml:space="preserve">${x(v)}</t></si>`).join("")}</sst>`,
      T + "spreadsheetml.sharedStrings+xml"
    );
    ajouter("xl/styles.xml", STYLES, T + "spreadsheetml.styles+xml");
    relsClasseur.push(`<Relationship Id="rIdStyles" Type="${REL}styles" Target="styles.xml"/>`);
    relsClasseur.push(`<Relationship Id="rIdChaines" Type="${REL}sharedStrings" Target="sharedStrings.xml"/>`);
    ajouter(
      "xl/workbook.xml",
      ENTETE +
        `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_R}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>` +
        feuilles.map((f, i) => `<sheet name="${x(f.nom)}" sheetId="${i + 1}" r:id="rIdF${i + 1}"/>`).join("") +
        '</sheets><calcPr calcId="191029"/>' +
        (caches.length ? `<pivotCaches>${caches.map((c) => `<pivotCache cacheId="${c.cacheId}" r:id="rIdPC${c.cacheId}"/>`).join("")}</pivotCaches>` : "") +
        "</workbook>",
      T + "spreadsheetml.sheet.main+xml"
    );
    ajouter("xl/_rels/workbook.xml.rels", ENTETE + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relsClasseur.join("")}</Relationships>`);
    ajouter(
      "docProps/core.xml",
      ENTETE +
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        `<dc:title>Dépouillement des observations du public</dc:title><dc:creator>Kit Analyse des observations — Campus IAlès</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</dcterms:created></cp:coreProperties>`,
      "application/vnd.openxmlformats-package.core-properties+xml"
    );
    ajouter(
      "_rels/.rels",
      ENTETE +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`
    );
    fichiers.unshift({
      nom: "[Content_Types].xml",
      contenu:
        ENTETE +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        types.join("") +
        "</Types>"
    });
    return Formats.creerZIP(fichiers);
  }

  return { construire, serieExcel, POSITIONS };
});
