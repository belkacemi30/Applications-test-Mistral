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
