"use strict";
// Lecture des pièces de l'enquête (arrêté d'ouverture, décision du TA) : documents FICTIFS.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const D = require("../js/documents-enquete.js");

const lire = (nom) => D.texteDocument(fs.readFileSync(path.join(__dirname, "fixtures", nom)), nom);

test("arrêté d'ouverture fictif : Word et PDF produisent les mêmes informations", async () => {
  const word = D.reperer(await lire("arrete-fictif.docx"));
  const pdf = D.reperer(await lire("arrete-fictif-word.pdf"));
  assert.strictEqual(word.type, "arrete");
  assert.deepStrictEqual(pdf.valeurs, word.valeurs);
  const v = word.valeurs;
  assert.strictEqual(v.arreteNumero, "DDTM-SE-2024-0457");
  assert.strictEqual(v.arreteDate, "2024-10-15");
  assert.strictEqual(v.autorite, "Préfecture de l’Aude");
  assert.strictEqual(v.dateDebut, "2024-11-12");
  assert.strictEqual(v.dateFin, "2024-12-11");
  assert.strictEqual(v.decisionNumero, "E24000123/34");
  assert.strictEqual(v.decisionDate, "2024-09-30");
  assert.strictEqual(v.tribunal, "Montpellier");
  assert.strictEqual(v.communes, "Villeneuve-Exemple");
  assert.strictEqual(v.maitreOuvrage, "Soleil de Démonstration SAS");
  assert.match(v.siege, /^Mairie de Villeneuve-Exemple/);
  assert.strictEqual(v.permanences.split("\n").length, 3);
  assert.match(v.registreElectronique, /^https:\/\/www\.registre-demonstration\.fr\/parc-villeneuve ; courriel : enquete-parc-villeneuve@/);
});

test("décision fictive du TA (PDF du navigateur) : désignation du titulaire, pas du suppléant", async () => {
  const r = D.reperer(await lire("decision-fictive-edge.pdf"));
  assert.strictEqual(r.type, "decision");
  assert.strictEqual(r.valeurs.decisionNumero, "E24000123/34");
  assert.strictEqual(r.valeurs.decisionDate, "2024-09-30");
  assert.strictEqual(r.valeurs.tribunal, "Montpellier");
  assert.strictEqual(r.valeurs.civilite, "Monsieur");
  assert.strictEqual(r.valeurs.commissaire, "Jean Exemple");
  assert.strictEqual(r.valeurs.qualite, "ingénieur agronome retraité");
});

test("dates en lettres et en chiffres", () => {
  assert.strictEqual(D.dateIso("le 1er février 2025"), "2025-02-01");
  assert.strictEqual(D.dateIso("du 03/07/2024"), "2024-07-03");
  assert.strictEqual(D.dateIso("sans date"), "");
});

test("document sans texte (numérisé) : message clair", async () => {
  await assert.rejects(D.texteDocument(new TextEncoder().encode("%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] >> endobj\n3 0 obj << /Type /Page >> endobj\n"), "scan.pdf"), /numérisé|aucun texte/);
});

test("courrier fictif du CE au maître d'ouvrage : permanences et réunion publique, sans confusion", async () => {
  const r = D.reperer(await lire("courrier-fictif.docx"));
  assert.strictEqual(r.type, "courrier");
  assert.strictEqual(r.valeurs.permanences.split("\n").length, 3);
  assert.doesNotMatch(r.valeurs.permanences, /réunion/i);
  assert.match(r.valeurs.reunionsPubliques, /^Une réunion publique d’information et d’échange se tiendra le jeudi 21 novembre 2024 à 18 h 30, salle des fêtes de Villeneuve-Exemple\.$/);
  assert.strictEqual(r.valeurs.arreteDate, "2024-10-15"); // date citée de l'arrêté, pas celle du courrier
  assert.strictEqual(r.valeurs.dateDebut, "2024-11-12");
  assert.ok(D.CHAMPS_IA.courrier.includes("reunionsPubliques"));
});
