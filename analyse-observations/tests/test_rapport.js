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
    assert.ok(html.includes(`<td><strong>${e.id}</strong></td>`), "annexe A : " + e.id);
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
  assert.ok(complet.includes("Tribunal administratif de Montpellier"));
  assert.ok(complet.includes("Décision n° E24000123/34 du 30 septembre 2024"));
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
  assert.ok(texte.includes("<w:titlePg/>"));
  assert.ok(texte.includes("Annexe D — Index des contributions"));
  assert.ok(!/<w:t[^>]*>[^<]*&lt;(table|td|span|div)/.test(texte), "aucune balise HTML résiduelle");
  // Chaque contribution est présente.
  for (const e of entrees.slice(0, 20)) assert.ok(texte.includes(">" + e.id + "<"), e.id);
});
