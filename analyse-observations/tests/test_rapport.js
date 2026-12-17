"use strict";
/* Tests du rapport de synthèse : exhaustivité, sécurité (échappement, aucune ressource externe),
   statistiques et sections conditionnelles. Lancer : node --test tests/test_rapport.js */
const test = require("node:test");
const assert = require("node:assert");
const R = require("../js/rapport.js");
const app = require("../app.js");
const registre = require("../registre/observations.js");

const entrees = [...registre.observations, ...registre.contributions];
const exemple = (id, position, extra) =>
  Object.assign({ reference: id, position, themes: ["t"], synthese: "Résumé de " + id, demandes: ["Demande A"], questions: ["Quel calendrier ?"], points: ["Point P"], modele: "Ollama · ministral-3:8b", date: "16/11/2026 18:12" }, extra);

function rapport(options) {
  return R.construire(
    Object.assign(
      {
        source: "registre",
        libelleSource: "Registre",
        entrees,
        analyses: {},
        synthese: null,
        themes: app.THEMES,
        infos: { objet: "Projet test", periode: "du 12/11/2024 au 11/12/2024" },
        outil: { version: "test", genereLe: "2026-12-04T10:00:00Z" },
        empreinte: "0".repeat(64)
      },
      options
    )
  );
}

test("toutes les contributions figurent en annexe A et en annexe B", () => {
  const html = rapport();
  for (const e of entrees) {
    assert.ok(html.includes(`#c_${e.id.replace(/\W/g, "_")}">${e.id}</a></strong></td>`), "annexe A : " + e.id);
    assert.ok(html.includes(`<article class="fiche-contribution" id="c_${e.id.replace(/\W/g, "_")}">`), "ancre : " + e.id);
    assert.ok(html.includes(`<span class="ref">${e.id}</span>`), "annexe B : " + e.id);
  }
});

test("document autonome : ni script, ni ressource externe", () => {
  const html = rapport({ analyses: { O1: exemple("O1", "favorable") } });
  assert.ok(!/<script/i.test(html));
  assert.ok(!/(src|href)\s*=\s*["']\s*(https?:)?\/\//i.test(html));
  assert.ok(!/url\(\s*["']?(https?:)?\/\//i.test(html));
});

test("les textes sont échappés (aucune injection HTML possible)", () => {
  const piege = [{ id: "X1", type: "ecrite", date: "Le 12/11/2024", lieu: "Par email", objet: "<img src=x onerror=alert(1)>", texte: "<script>alert(1)</script> & \"guillemets\"" }];
  const html = rapport({ entrees: piege, analyses: { X1: exemple("X1", "défavorable", { synthese: "<b>gras</b>", questions: ["<i>q</i> ?"] }) } });
  assert.ok(!html.includes("<script>alert"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;guillemets&quot;"));
  assert.ok(html.includes("&lt;b&gt;gras&lt;/b&gt;"));
});

test("statistiques : canaux, permanences, positions, dépouillement partiel signalé", () => {
  const s = R.calculer({ entrees, analyses: { O1: exemple("O1", "favorable"), O2: exemple("O2", "défavorable") }, themes: app.THEMES, infos: { periode: "du 12/11/2024 au 11/12/2024" } });
  assert.strictEqual(s.total, 204);
  assert.strictEqual(s.analysees, 2);
  const canaux = Object.fromEntries(s.parCanal);
  assert.strictEqual(canaux["Permanence (déposition orale)"], 71);
  assert.strictEqual(canaux["Registre électronique"], 111);
  assert.strictEqual(canaux["Courrier électronique"], 22);
  assert.strictEqual(s.permanences.length, 3);
  assert.deepStrictEqual(s.permanences.map((p) => p.n), [13, 22, 36]);
  assert.strictEqual(s.debut, "2024-11-12");
  assert.strictEqual(s.fin, "2024-12-11");
  assert.strictEqual(s.parPosition.find((p) => p.cle === "non analysée").n, 202);
  assert.deepStrictEqual(s.datesAnalyse, ["2026-11-16", "2026-11-16"]);
  assert.ok(rapport({ analyses: { O1: exemple("O1", "favorable") } }).includes("Dépouillement partiel"));
});

test("questions dédoublonnées avec leurs références", () => {
  const s = R.calculer({ entrees, analyses: { O1: exemple("O1", "favorable"), O2: exemple("O2", "défavorable", { questions: ["Quel  calendrier ?", "Autre question ?"] }) }, themes: app.THEMES });
  const q = R.regrouperQuestions(s);
  assert.strictEqual(q.length, 2);
  assert.deepStrictEqual(q.find((x) => /calendrier/.test(x.texte)).refs, ["O1", "O2"]);
});

test("synthèse générale : questions prioritaires et points de vigilance repris", () => {
  const synthese = { bilan: "Bilan général.", themes: [{ theme: "Paysage", nombre: 70, resume: "Résumé paysage", references: ["O2"] }], questions_prioritaires: ["Question prioritaire 1 ?"], points_vigilance: ["Vigilance 1"] };
  const html = rapport({ synthese, analyses: { O1: exemple("O1", "favorable") } });
  assert.ok(html.includes("Questions prioritaires"));
  assert.ok(html.includes("Question prioritaire 1 ?"));
  assert.ok(html.includes("Vigilance 1"));
  assert.ok(html.includes("Bilan général."));
  assert.ok(!rapport().includes("Questions prioritaires"));
});

test("champs non renseignés signalés « à compléter », texte intégral optionnel", () => {
  const html = rapport();
  assert.ok(html.includes("à compléter"));
  assert.ok(html.includes("Texte intégral"));
  assert.ok(!rapport({ options: { textesIntegraux: false } }).includes("Texte intégral (version"));
});

/* ---------------------------------------------------------------- 3.4.0 */
const rangs = new Map(entrees.map((e, i) => [e.id, i + 1]));
const ficheComplete = {
  objet: "Projet test", nature: "Enquête publique environnementale", evaluationEnv: "oui", communes: "Commune", siege: "Mairie", permanences: "Mairie : 12/11/2024",
  dateDebut: "2024-11-12", dateFin: "2024-12-11", autorite: "Préfecture", arreteNumero: "2024-1", arreteDate: "2024-10-15", maitreOuvrage: "Société",
  tribunal: "Montpellier", decisionNumero: "E24000123/34", decisionDate: "2024-09-30", civilite: "Madame", commissaire: "Prénom Nom", qualite: "Ingénieure",
  lieuRapport: "Carcassonne", dateRapport: "2025-01-09"
};

test("références regroupées en plages dans l’ordre du registre", () => {
  assert.deepStrictEqual(R.plages(["O3", "O1", "O2", "O5", "C1b", "E8", "E9", "E10", "O64-bis"], rangs), ["O1 à O3", "O5", "C1b", "O64-bis", "E8 à E10"]);
  assert.deepStrictEqual(R.plages(["E1", "E2"], rangs), ["E1", "E2"]);
});

test("contrôles de la fiche : obligatoires, formats, chronologie et délais du code de l’environnement", () => {
  const s = R.calculer({ entrees, analyses: {}, themes: app.THEMES, infos: ficheComplete });
  const niv = (inf) => R.controler(inf, s);
  const erreurs = (inf) => niv(inf).filter((c) => c.niveau === "erreur").map((c) => c.champ);
  assert.deepStrictEqual(erreurs(ficheComplete), []);
  assert.ok(erreurs({ ...ficheComplete, commissaire: "" }).includes("commissaire"));
  assert.ok(erreurs({ ...ficheComplete, dateFin: "2024-11-20" }).includes("dateFin"), "9 jours < 15 jours");
  assert.ok(erreurs({ ...ficheComplete, dateFin: "2024-12-01" }).includes("dateFin"), "20 jours avec évaluation environnementale");
  assert.ok(!erreurs({ ...ficheComplete, dateFin: "2024-12-01", evaluationEnv: "non" }).includes("dateFin"), "20 jours sans évaluation environnementale");
  assert.ok(erreurs({ ...ficheComplete, arreteDate: "2024-11-20" }).includes("arreteDate"), "arrêté après l’ouverture");
  assert.ok(erreurs({ ...ficheComplete, dateRapport: "2024-12-01" }).includes("dateRapport"));
  const alertes = (inf) => niv(inf).filter((c) => c.niveau === "alerte").map((c) => c.champ);
  assert.ok(alertes({ ...ficheComplete, dateRapport: "2025-02-20" }).includes("dateRapport"), "délai de 30 jours (L.123-15)");
  assert.ok(alertes({ ...ficheComplete, arreteDate: "2024-11-05" }).includes("arreteDate"), "avis 15 jours avant (R.123-11)");
  assert.ok(alertes({ ...ficheComplete, decisionNumero: "123" }).includes("decisionNumero"));
  assert.ok(alertes({ ...ficheComplete, courriel: "pas-un-courriel" }).includes("courriel"));
  assert.ok(alertes({ ...ficheComplete, dateDebut: "2024-11-20" }).includes("dateDebut"), "contributions antérieures à l’ouverture");
  assert.ok(niv(ficheComplete).some((c) => c.niveau === "info" && /19\/12\/2024/.test(c.message)), "PV de synthèse sous 8 jours");
});

test("rapport communicable : page de garde, mention provisoire, index en annexe D", () => {
  const complet = rapport({ infos: { ...ficheComplete, coordonneesCouverture: true, courriel: "ce@exemple.test" } });
  assert.ok(!complet.includes("Document provisoire"));
  assert.ok(complet.includes("Madame Prénom Nom"));
  assert.ok(complet.includes("ce@exemple.test"));
  assert.ok(complet.includes("Société"), "PV remis : destinataire = responsable du projet");
  assert.ok(rapport({ etape: "finalise", infos: ficheComplete }).includes("Tribunal administratif de Montpellier"), "PV finalisé : autorité et tribunal");
  assert.ok(complet.includes("Décision n° E24000123/34 du 30 septembre 2024"));
  for (const saisie of ["Tribunal administratif de Montpellier", "tribunal administratif de Montpellier"]) {
    const html = rapport({ etape: "finalise", infos: { ...ficheComplete, tribunal: saisie } });
    assert.ok(!/administratif de (le )?tribunal/i.test(html), "nom du tribunal non doublé : " + saisie);
    assert.ok(html.includes("Tribunal administratif de Montpellier"));
  }
  assert.ok(rapport({ etape: "finalise", infos: { ...ficheComplete, tribunal: "Orléans" } }).includes("Tribunal administratif d’Orléans"), "élision devant une voyelle");
  assert.ok(complet.includes("Annexe D — Index des contributions"));
  assert.ok(complet.includes("O1 à O13"), "permanence du 12/11 en plage");
  assert.ok(!rapport({ infos: { ...ficheComplete } }).includes("ce@exemple.test"), "coordonnées seulement sur demande");
  assert.ok(rapport().includes("Document provisoire"));
  // Aucune liste « Contributions concernées » interminable dans le corps du rapport.
  for (const m of complet.matchAll(/Contributions concernées :<\/strong> ([^<]*)/g)) assert.ok(m[1].split(",").length <= 19, m[1].slice(0, 80));
});

test("export Word : paquet .docx complet, titres, tableaux à en-tête répété, images, pagination", async () => {
  const D = require("../js/docx.js");
  const html = rapport({ infos: ficheComplete, analyses: { O1: exemple("O1", "favorable") } });
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
  const octets = Buffer.from(await D.versDOCX(html, { rasteriser: async () => png }));
  assert.strictEqual(octets.readUInt32LE(0), 0x04034b50, "archive ZIP");
  const texte = octets.toString("utf8");
  for (const partie of ["[Content_Types].xml", "word/document.xml", "word/styles.xml", "word/numbering.xml", "word/header1.xml", "word/footer1.xml", "word/media/graphique1.png", "docProps/core.xml"])
    assert.ok(texte.includes(partie), partie);
  assert.ok(texte.includes('<w:pStyle w:val="Titre1"/>'));
  assert.ok(texte.includes("<w:tblHeader/>"));
  assert.ok(texte.includes(" NUMPAGES "));
  // Page de garde : section propre, pleine page, sans en-tête ni pied de page (3.18.1).
  assert.ok(texte.includes('<w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0"') && texte.includes('<w:textDirection w:val="btLr"/>'));
  assert.ok(texte.includes("Annexe D — Index des contributions"));
  assert.ok(!/<w:t[^>]*>[^<]*&lt;(table|td|span|div)/.test(texte), "aucune balise HTML résiduelle");
  // Chaque contribution est présente.
  for (const e of entrees.slice(0, 20)) assert.ok(texte.includes(">" + e.id + "<"), e.id);
});

test("rapport et annexes séparés : contributions en annexe, liens croisés, thèmes dans le rapport", async () => {
  const analyses = { O1: exemple("O1", "favorable"), O2: exemple("O2", "défavorable", { questions: ["Quel calendrier ?", "Quel coût pour la commune ?"] }) };
  const r = rapport({ analyses, partie: "rapport", lienAnnexes: "synthese-annexes.html" });
  const a = rapport({ analyses, partie: "annexes", lienRapport: "synthese.html" });
  assert.ok(r.includes("5. Analyse thématique") && r.includes("6. Questions au maître d’ouvrage"));
  assert.ok(!r.includes('class="fiche-contribution"') && !r.includes("Tableau récapitulatif de l’ensemble"), "aucune contribution dans le rapport");
  assert.ok(r.includes('href="synthese-annexes.html"') && r.includes('href="synthese-annexes.html#c_O1"'), "liens vers les annexes");
  assert.ok(r.includes("Annexe A — Grille thématique") && r.includes("Annexe B — Traçabilité"));
  for (const e of entrees) assert.ok(a.includes(`id="c_${e.id.replace(/\W/g, "_")}"`), "fiche " + e.id);
  assert.ok(a.includes("<h1>Annexes — Contributions du public</h1>") && a.includes('href="synthese.html"'));
  assert.ok(a.includes("Annexe 1 —") && a.includes("Annexe 2 —") && a.includes("Annexe 3 —") && !a.includes("5. Analyse thématique"));
  // PDF : pas de lien de fichier à fichier, mais la mention du document annexe demeure.
  const sansLien = rapport({ analyses, partie: "rapport" });
  assert.ok(!sansLien.includes("#c_O1") && sansLien.includes("Annexes — Contributions du public"));
  // Word : liens externes et signets.
  const D = require("../js/docx.js");
  const docx = Buffer.from(await D.versDOCX(r, {})).toString("utf8");
  assert.ok(docx.includes('Target="synthese-annexes.html" TargetMode="External"'));
  const docxA = Buffer.from(await D.versDOCX(rapport({ analyses, partie: "annexes" }), {})).toString("utf8");
  assert.ok(docxA.includes('<w:bookmarkStart w:id="1" w:name="c_O1"/>') || /w:bookmarkStart w:id="\d+" w:name="c_O1"/.test(docxA));
  assert.ok(/<w:hyperlink w:anchor="c_O1"/.test(docxA), "liens internes vers les fiches");
});

test("questions au maître d’ouvrage : choix du commissaire enquêteur et questions ajoutées", () => {
  const analyses = { O1: exemple("O1", "favorable", { questions: ["Quel calendrier ?"] }), O2: exemple("O2", "défavorable", { questions: ["Quel coût pour la commune ?"] }) };
  const tout = rapport({ analyses });
  assert.ok(tout.includes("Quel calendrier ?") && tout.includes("Quel coût pour la commune ?"));
  const choix = rapport({ analyses, selectionQuestions: { exclues: [R.cleQuestion("quel  calendrier")], ajoutees: [{ texte: "Comment l’accès des secours est-il garanti ?" }] } });
  const pv = choix.slice(choix.indexOf('id="s-questions"'), choix.indexOf('id="s-vigilance"'));
  assert.ok(!pv.includes("Quel calendrier ?") && pv.includes("Quel coût pour la commune ?") && pv.includes("Comment l’accès des secours est-il garanti ?"));
  assert.ok(pv.includes("1 question(s) relevée(s) dans les contributions n’ont pas été reprises"));
  assert.ok(choix.includes("Quel calendrier ?"), "la question reste dans la fiche de la contribution");
  assert.strictEqual(R.cleQuestion("Quel calendrier ?"), R.cleQuestion("quel calendrier"));
  assert.notStrictEqual(R.cleQuestion("Quel calendrier ?"), R.cleQuestion("Quel calendrier ?", true));
});

test("classeur Excel d’analyse : feuilles, graphiques, tableaux, tableaux croisés dynamiques", () => {
  const C = require("../js/classeur.js");
  const analyses = { O1: exemple("O1", "favorable"), O2: exemple("O2", "défavorable"), E1: exemple("E1", "réservé") };
  const d = { source: "registre", entrees, analyses, themes: app.THEMES };
  const s = R.calculer(d);
  const questions = R.regrouperQuestions(s).map((q) => ({ texte: q.texte, theme: q.theme, refs: q.refs, retenue: true }));
  const z = Buffer.from(C.construire(s, d, { objet: "Projet <test> & co", questions, version: "test" })).toString("utf8");
  for (const p of ["xl/workbook.xml", "xl/sharedStrings.xml", "xl/styles.xml", "xl/charts/chart5.xml", "xl/drawings/drawing2.xml", "xl/tables/table3.xml", "xl/pivotTables/pivotTable2.xml", "xl/pivotCache/pivotCacheDefinition1.xml", "xl/pivotCache/pivotCacheRecords1.xml"])
    assert.ok(z.includes(p), p);
  for (const nom of ["Tableau de bord", "Thèmes × positions", "Contributions", "Thèmes (détail)", "Tableaux croisés", "Questions MO", "Méthode"]) assert.ok(z.includes(`<sheet name="${nom}"`), nom);
  assert.ok(z.includes('refreshOnLoad="1"') && z.includes("<c:doughnutChart>") && z.includes('<c:grouping val="stacked"/>'));
  assert.ok(z.includes("Projet &lt;test&gt; &amp; co") && !z.includes("Projet <test>"), "texte échappé");
  assert.ok(z.includes(`recordCount="${s.lignes.reduce((n, l) => n + Math.max(1, l.themes.length), 0)}"`), "une ligne par contribution et par thème");
  assert.strictEqual(C.serieExcel("12/11/2024"), 45608);
  assert.strictEqual(C.serieExcel("2024-11-12"), 45608);
});

test("fiches : rubriques vides omises, extrait du texte si le résumé neutre manque (3.14.0)", () => {
  const [e1, e2] = entrees;
  const html = rapport({
    analyses: {
      [e1.id]: exemple(e1.id, "favorable", { synthese: "", demandes: [], questions: [], points: [] }),
      [e2.id]: exemple(e2.id, "defavorable")
    }
  });
  const fiche = (id) => {
    const i = html.indexOf('<article class="fiche-contribution" id="');
    const debut = html.indexOf(">" + id + "<", i);
    return html.slice(debut, html.indexOf("</article>", debut));
  };
  const f1 = fiche(e1.id);
  assert.ok(!/Résumé neutre/.test(f1), "pas de « Résumé neutre : — »");
  assert.ok(!/Demandes|Points à vérifier|Questions au maître/.test(f1), "rubriques vides omises");
  assert.match(f1, /Extrait :/);
  const f2 = fiche(e2.id);
  assert.match(f2, /Résumé neutre :<\/strong> Résumé de/);
  assert.match(f2, /Demandes/);
});

test("PV par thème : 5 idées au plus par thème, avec les contributions (3.14.0)", () => {
  const analyses = {};
  for (const e of entrees.slice(0, 8)) analyses[e.id] = exemple(e.id, "favorable", { themes: [app.THEMES[0].nom], demandes: ["D1", "D2", "D3"], questions: ["Q1 ?", "Q2 ?", "Q3 ?"] });
  const sans = rapport({ analyses });
  assert.ok(!/Synthèse par thème : idées principales/.test(sans));
  const html = rapport({ analyses, options: { pvParTheme: true } });
  const i = html.indexOf("6.1 Synthèse par thème : idées principales</h3>");
  assert.ok(i > 0);
  const tableau = html.slice(i, html.indexOf("</table>", i));
  assert.ok((tableau.match(/<tr><td>/g) || []).length <= 5 * (tableau.match(/class="groupe"/g) || []).length);
});

test("procès-verbal de synthèse : remis au maître d’ouvrage, puis finalisé avec réponses et validation (3.17.0)", async () => {
  const D = require("../js/docx.js");
  const F = require("../js/formats.js");
  const analyses = { O1: exemple("O1", "favorable"), O2: exemple("O2", "défavorable", { questions: ["Quel coût de raccordement ?"] }) };
  const synthese = { bilan: "Bilan.", themes: [], questions_prioritaires: ["Quelles garanties financières ?"], points_vigilance: [] };
  const selection = { exclues: [], ajoutees: [{ texte: "Pourquoi ne pas avoir balisé le site ?" }] };
  const base = { analyses, synthese, selectionQuestions: selection, infos: ficheComplete };

  // Numérotation commune aux deux documents.
  const s = R.calculer({ entrees, analyses, themes: app.THEMES, infos: ficheComplete });
  const q = R.questionsPV(s, synthese, selection);
  assert.deepStrictEqual(q.prioritaires.map((x) => x.num), ["P1"]);
  assert.deepStrictEqual(q.questions.map((x) => x.num), ["1", "2", "3"]);
  assert.ok(q.questions[2].ajoutee && q.questions[2].texte.startsWith("Pourquoi"));

  // 1. PV remis : titre, consigne de réponse (15 jours, PDF signé et Word), colonne réponse vide, double signature.
  const remis = rapport(base);
  assert.ok(remis.includes("<h1>Procès-verbal de synthèse</h1>"));
  assert.ok(remis.includes("quinze jours") && remis.includes("datée et signée au format PDF, ainsi qu’au format Word"));
  assert.ok(remis.includes("<th>Réponse du maître d’ouvrage</th></tr>") && !remis.includes("Appréciation du commissaire enquêteur</th>"));
  assert.ok(remis.includes("Pour le responsable du projet"));
  assert.ok(!remis.includes("Synthèse des observations du public"), "ancien intitulé retiré");

  // 2. Le Word remis, complété par le maître d'ouvrage, est relu : les lignes sont retrouvées par numéro.
  const octets = await D.versDOCX(remis, { rasteriser: async () => new Uint8Array() });
  const zip = F.lireZIP(octets);
  const xml = new TextDecoder().decode(await zip.lire("word/document.xml"));
  const lues = R.reponsesDepuisDocumentXML(xml);
  assert.deepStrictEqual(lues.map((l) => l.num), ["P1", "1", "2", "3"]);
  assert.ok(lues.every((l) => l.reponse === ""), "colonne vide à la remise");
  assert.ok(lues[0].question.includes("garanties financières"));
  const complete = xml.replace(/(<w:tc>(?:(?!<\/w:tc>)[\s\S])*?Quelles garanties financières \?[\s\S]*?<\/w:tc>)(<w:tc>[\s\S]*?)<w:p\b([^>]*)\/?>(?:<\/w:p>)?/, (m, a, b, attrs) => a + b + `<w:p${attrs}><w:r><w:t>Une garantie bancaire &amp; un fonds dédié.</w:t></w:r></w:p>`);
  const rep = R.reponsesDepuisDocumentXML(complete).find((l) => l.num === "P1");
  assert.strictEqual(rep.reponse, "Une garantie bancaire & un fonds dédié.");

  // 3. PV finalisé : réponses, appréciations, mention d'attente puis de validation.
  const reponses = { [q.prioritaires[0].cle]: { reponse: "Une garantie bancaire.", appreciation: "Réponse satisfaisante." } };
  const attente = rapport({ ...base, etape: "finalise", reponses, finalisation: { dateMemoire: "2025-01-05" } });
  assert.ok(attente.includes("<h1>Procès-verbal de synthèse finalisé</h1>"));
  assert.ok(attente.includes("en attente de validation du commissaire enquêteur"));
  assert.ok(attente.includes("Une garantie bancaire.") && attente.includes("Réponse satisfaisante."));
  assert.ok(attente.includes("Pas de réponse du maître d’ouvrage"), "question restée sans réponse signalée");
  assert.ok(attente.includes("1 question sur 4 ont reçu une réponse") || attente.includes("1 question sur 4"));
  assert.ok(attente.includes("5 janvier 2025"));
  const valide = rapport({ ...base, etape: "finalise", reponses, finalisation: { dateMemoire: "2025-01-05", valide: true, dateValidation: "2025-01-08" } });
  assert.ok(!valide.includes("en attente de validation"));
  assert.ok(valide.includes("validé par la commissaire enquêteur le 8 janvier 2025"));
  assert.ok(!valide.includes("Document provisoire"));
});

test("sommaire à 3 niveaux, numéros de page lus dans les signets du PDF (3.18.0)", () => {
  const { html, entrees } = R.titresNumerotes('<h2>1. Cadre</h2><h3>1.1 Objet</h3><h3>Sans numéro</h3><h4>1.1.1 Détail</h4><h2>2. Suite &amp; fin</h2>');
  assert.deepStrictEqual(entrees.map((e) => [e.niveau, e.texte]), [[1, "1. Cadre"], [2, "1.1 Objet"], [2, "1.2 Sans numéro"], [3, "1.1.1 Détail"], [1, "2. Suite & fin"]]);
  assert.ok(/<h4 id="t\d+">1\.1\.1 Détail<\/h4>/.test(html));
  // Mini-PDF : arbre de pages imbriqué, signets en chaîne littérale, hexadécimale UTF-16 et PDFDocEncoding.
  const pdf = [
    "1 0 obj\n<</Type /Catalog /Pages 2 0 R /Outlines 20 0 R>>\nendobj",
    "2 0 obj\n<</Type /Pages /Count 3 /Kids [3 0 R 5 0 R]>>\nendobj",
    "3 0 obj\n<</Type /Pages /Count 2 /Kids [10 0 R 11 0 R] /Parent 2 0 R>>\nendobj",
    "5 0 obj\n<</Type /Pages /Count 1 /Kids [12 0 R] /Parent 3 0 R>>\nendobj",
    "10 0 obj\n<</Type /Page /Parent 3 0 R>>\nendobj",
    "11 0 obj\n<</Type /Page /Parent 3 0 R>>\nendobj",
    "12 0 obj\n<</Type /Page /Parent 5 0 R>>\nendobj",
    "20 0 obj\n<</Type /Outlines /First 21 0 R>>\nendobj",
    "21 0 obj\n<</Title (1. Cadre)\n/Dest [11 0 R /XYZ 45 700 0] /First 22 0 R /Next 24 0 R>>\nendobj",
    "22 0 obj\n<</Title <FEFF0031002E00310020004F0062006A00650074>\n/Dest [11 0 R /XYZ 45 500 0] /Next 23 0 R>>\nendobj",
    "23 0 obj\n<</Title (1.1.1 D\\351tail)\n/Dest [12 0 R /XYZ 45 700 0]>>\nendobj",
    "24 0 obj\n<</Title (2. Suite & fin)\n/Dest [12 0 R /XYZ 45 300 0]>>\nendobj"
  ].join("\n");
  const signets = R.pagesDepuisPDF(new Uint8Array(Buffer.from(pdf, "latin1")));
  assert.deepStrictEqual(signets, [{ titre: "1. Cadre", page: 2 }, { titre: "1.1 Objet", page: 2 }, { titre: "1.1.1 Détail", page: 3 }, { titre: "2. Suite & fin", page: 3 }]);
  const toc = entrees.map((e) => `<span class="toc-pg" data-page-de="${e.id}"></span>`).join("");
  const r = R.insererPages(toc + html, signets);
  assert.strictEqual(r.trouves, 4);
  assert.deepStrictEqual([...r.html.matchAll(/data-page-de="[^"]+">(\d+)</g)].map((m) => +m[1]), [2, 2, 3, 3]);
});

test("PV de fin d’enquête (modèle de la compagnie) : chapitres, questions par thème, CE1, sommaire (3.18.0)", () => {
  const analyses = {};
  entrees.slice(0, 8).forEach((e, i) => (analyses[e.id] = exemple(e.id, i % 2 ? "défavorable" : "favorable", { questions: ["Question " + i + " ?"] })));
  const html = rapport({ analyses, etape: "fin", selectionQuestions: { exclues: [], ajoutees: [{ texte: "Pourquoi le site n’a-t-il pas été balisé ?" }] } });
  for (const t of ["Procès-verbal de fin d’enquête publique", "1. Statistiques de l’enquête publique", "2. Analyse des observations du public", "3. Observations du public par thème", "4. Thèmes par contribution", "5. Synthèse des observations du public", "6. Questions au maître d’ouvrage", "7. Observations du commissaire enquêteur"])
    assert.ok(html.includes(t), t);
  assert.ok(/<h4 id="[^"]+">6\.1\.1 /.test(html), "questions par thème au 3e niveau");
  assert.ok(html.includes('<td class="num">CE1</td>'), "question du commissaire enquêteur CE1");
  assert.ok(html.includes('class="toc-n3"') && html.includes('data-page-de="'), "sommaire à 3 niveaux");
  assert.ok(!html.includes("Tableau de bord de l’enquête"), "pas de chapitres du PV standard");
  assert.ok(html.includes("Procès-verbal reçu le"), "double signature");
  // Les questions du public restent lisibles par l'import du Word du maître d'ouvrage.
  assert.ok(html.includes("<th>Réponse du maître d’ouvrage</th>"));
});

test("PV de synthèse sans observation du public (3.22.0) : constat, déroulement, questions du CE, finalisé", () => {
  const infos = { objet: "Projet de démonstration", commissaire: "Jean Exemple", dateDebut: "2024-11-12", dateFin: "2024-12-11", maitreOuvrage: "Société de démonstration", nbPermanences: "3", publicite: "Avis dans la presse les 25/10 et 14/11/2024", registres: "1 registre en mairie" };
  const sel = { exclues: [], ajoutees: [{ texte: "Pouvez-vous préciser le calendrier des travaux ?" }] };
  const html = R.construire({ entrees: [], analyses: {}, source: "dossier", sansObservation: true, infos, selectionQuestions: sel, etape: "remise" });
  for (const t of ["Préambule", "Aucune observation du public", "1. Cadre de l’enquête", "2. Déroulement de l’enquête", "3. Observations du public", "4. Questions du commissaire enquêteur au responsable du projet", "Procès-verbal reçu le", "Enquête sans observation du public"])
    assert.ok(html.includes(t), t);
  assert.ok(html.includes('<td class="num">CE1</td>'), "question du commissaire enquêteur CE1");
  assert.ok(!html.includes("Tableau de bord de l’enquête") && !html.includes("Analyse thématique"), "pas de chapitres d’analyse");
  assert.ok(html.indexOf('id="n-preambule"') < html.indexOf('id="s-cadre"'), "le préambule ouvre le document");
  assert.deepStrictEqual([...html.matchAll(/<strong>Tableau (\d+)\.<\/strong>/g)].map((m) => +m[1]), [1, 2, 3, 4], "tableaux numérotés sans trou");
  // PV finalisé : réponse du responsable du projet en face de la question.
  const cle = R.cleQuestion("Pouvez-vous préciser le calendrier des travaux ?");
  const fin = R.construire({ entrees: [], analyses: {}, source: "dossier", sansObservation: true, infos, selectionQuestions: sel, etape: "finalise", reponses: { [cle]: { reponse: "Au printemps 2025." } }, finalisation: { valide: true, dateValidation: "2025-01-02" } });
  assert.ok(fin.includes("Au printemps 2025.") && fin.includes("<th>Appréciation du commissaire enquêteur</th>"));
});
