"use strict";
/* Tests unitaires de la logique du kit (sans réseau). Usage : node --test tests/ */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const F = require("../js/formats.js");
const A = require("../js/anonymisation.js");
const C = require("../js/chiffrement.js");
const M = require("../js/markdown.js");
const L = require("../app.js");
const VERSION = require("../js/version.js");

/* ------------------------------ Formats ------------------------------ */
test("CSV : BOM UTF-8, séparateur ;, échappement des guillemets, ; et retours à la ligne", () => {
  const csv = F.versCSV([{ cle: "a", titre: "Réf." }, { cle: "b", titre: "Texte" }], [{ a: "O1", b: 'Il a dit "non" ; puis\nrevenu' }]);
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.includes('"Il a dit ""non"" ; puis\nrevenu"'));
  const relu = F.lireCSV(csv);
  assert.strictEqual(relu.separateur, ";");
  assert.strictEqual(relu.lignes[0].Texte, 'Il a dit "non" ; puis\nrevenu');
});

test("CSV : lecture avec virgule et détection des colonnes françaises", () => {
  const obs = F.importerObservations("x.csv", "N°,Date de dépôt,Nom,Sujet,Observation\n1,01/12/2024,A B,Objet,\"Texte, avec virgule\"\n");
  assert.strictEqual(obs.length, 1);
  assert.deepStrictEqual([obs[0].reference, obs[0].date, obs[0].auteur, obs[0].objet, obs[0].texte], ["1", "01/12/2024", "A B", "Objet", "Texte, avec virgule"]);
});

test("Import : jeu fictif, JSON et TXT", () => {
  const csv = fs.readFileSync(path.join(__dirname, "../exemples/observations-fictives.csv"), "utf8");
  const obs = F.importerObservations("f.csv", csv);
  assert.strictEqual(obs.length, 6);
  assert.strictEqual(obs[0].reference, "FIC-001");
  const json = F.importerObservations("f.json", JSON.stringify({ observations: [{ id: "X1", texte: "a" }, { id: "X1", texte: "b" }] }));
  assert.deepStrictEqual(json.map((o) => o.reference), ["X1", "X1-bis"]);
  const txt = F.importerObservations("f.txt", "Référence : T1\nPremier texte.\n\nSecond texte sans référence.");
  assert.deepStrictEqual(txt.map((o) => o.reference), ["T1", "OBS-002"]);
});

const ENTETE_PUBLILEGAL =
  "ID Unique;Registre papier;Provenance;Nom;Prénom;Organisme;Date de dépôt;Anonymat;Adresse;Ville;Code postal;Département;Région;Pays;Objet de la contribution;" +
  "Texte de la contribution;Pièce(s) jointes;Référence parcellaire;Emplacement (déposant);Thématique(s) (déposant);Pétition;Nombre de pétitionnaires;" +
  "Doublon de;Doublonné par;Projet;Typologie du déposant;Orientation;Argumenté ?;Proposition ?;Question au MO;Envoi au MO;Réponse du MO;Avis CE;Intérêt;" +
  "Attributaire;Etat;Adresse IP;IP ville;IP région;IP pays";

test("Import Publilégal : toutes les colonnes utiles reconnues, adresse IP jamais importée", () => {
  const cols = ENTETE_PUBLILEGAL.split(";");
  const map = F.correspondreColonnes(cols);
  assert.deepStrictEqual(map.reference, ["ID Unique"]);
  assert.deepStrictEqual(map.auteur, ["Nom", "Prénom"]);
  assert.deepStrictEqual(map.lieu, ["Adresse", "Ville", "Code postal"]);
  assert.deepStrictEqual(map.texte, ["Texte de la contribution"]);
  assert.deepStrictEqual(map.objet, ["Objet de la contribution"]);
  assert.deepStrictEqual(map.date, ["Date de dépôt"]);
  assert.deepStrictEqual(map.organisme, ["Organisme"]);
  assert.deepStrictEqual(map.parcelle, ["Référence parcellaire"]);
  assert.deepStrictEqual(map.emplacement, ["Emplacement (déposant)"]);
  assert.deepStrictEqual(map.themeDeclare, ["Thématique(s) (déposant)"]);
  assert.deepStrictEqual(map.pieces, ["Pièce(s) jointes"]);
  assert.deepStrictEqual(map.canal, ["Provenance"]);
  assert.deepStrictEqual(map.typologie, ["Typologie du déposant"]);
  assert.ok(!JSON.stringify(map).includes("IP"), "colonne IP retenue");
  const valeurs = cols.map((c) => ({ "ID Unique": "42", Nom: "Martin", "Prénom": "Léa", "Texte de la contribution": "Texte A", "Pièce(s) jointes": "plan-martin.pdf, photo.jpg", "Adresse IP": "192.0.2.1", Ville: "Alès", "Code postal": "30100" })[c] || "");
  const obs = F.importerObservations("p.csv", ENTETE_PUBLILEGAL + "\n" + valeurs.join(";") + "\n");
  assert.strictEqual(obs[0].reference, "42");
  assert.strictEqual(obs[0].auteur, "Martin Léa");
  assert.strictEqual(obs[0].lieu, "Alès, 30100");
  assert.strictEqual(obs[0].pieces, "2 pièces jointes");
  assert.ok(!JSON.stringify(obs).includes("192.0.2.1") && !JSON.stringify(obs).includes("plan-martin"));
});

test("Import : seul le texte est obligatoire ; correspondance manuelle prise en compte", () => {
  assert.throws(() => F.importerObservations("x.csv", "A;B\n1;2\n"), /seul champ obligatoire/);
  const obs = F.importerObservations("x.csv", "A;B\n1;Mon texte\n", { texte: ["B"], reference: ["A"] });
  assert.deepStrictEqual([obs[0].reference, obs[0].texte], ["1", "Mon texte"]);
});

test("Import : CSV enregistré en ANSI (Windows-1252) décodé sans perte", () => {
  const ansi = Buffer.from([0x52, 0xe9, 0x66, 0xe9, 0x72, 0x65, 0x6e, 0x63, 0x65, 0x3b, 0x54, 0x65, 0x78, 0x74, 0x65, 0x0a, 0x31, 0x3b, 0x64, 0xe9, 0x70, 0xf4, 0x74, 0x0a]);
  const d = F.decoderTexte(ansi);
  assert.match(d.encodage, /1252/);
  const obs = F.importerObservations("a.csv", d.texte);
  assert.deepStrictEqual([obs[0].reference, obs[0].texte], ["1", "dépôt"]);
  const utf8 = F.decoderTexte(Buffer.from("﻿Référence;Texte\n1;été\n", "utf8"));
  assert.strictEqual(utf8.encodage, "UTF-8");
  assert.ok(utf8.texte.startsWith("Référence"));
});

/** Archive ZIP compressée (deflate) minimale, comme celles produites par Excel. */
function zipDeflate(fichiers) {
  const morceaux = [];
  const central = [];
  let pos = 0;
  for (const [nom, contenu] of Object.entries(fichiers)) {
    const n = Buffer.from(nom);
    const brut = Buffer.from(contenu);
    const c = zlib.deflateRawSync(brut);
    const crc = F.crc32(brut);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc >>> 0, 14); local.writeUInt32LE(c.length, 18); local.writeUInt32LE(brut.length, 22); local.writeUInt16LE(n.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(crc >>> 0, 16); cd.writeUInt32LE(c.length, 20); cd.writeUInt32LE(brut.length, 24); cd.writeUInt16LE(n.length, 28); cd.writeUInt32LE(pos, 42);
    morceaux.push(local, n, c);
    central.push(cd, n);
    pos += 30 + n.length + c.length;
  }
  const cdBuf = Buffer.concat(central);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(Object.keys(fichiers).length, 8); fin.writeUInt16LE(Object.keys(fichiers).length, 10);
  fin.writeUInt32LE(cdBuf.length, 12); fin.writeUInt32LE(pos, 16);
  return new Uint8Array(Buffer.concat(morceaux.concat([cdBuf, fin])));
}

test("Import XLSX : classeur du kit (stocké) et classeur Excel (compressé, chaînes partagées, dates)", async () => {
  const xlsx = F.versXLSX([{ cle: "r", titre: "Référence" }, { cle: "texte", titre: "Texte" }], [{ r: "X1", texte: "Été & <hiver>" }]);
  const t1 = await F.lireXLSX(xlsx);
  assert.deepStrictEqual(t1.colonnes, ["Référence", "Texte"]);
  assert.strictEqual(F.importerObservations("c.xlsx", t1)[0].texte, "Été & <hiver>");
  const excel = zipDeflate({
    "xl/workbook.xml": '<workbook><sheets><sheet name="Contributions" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": "<sst><si><t>ID Unique</t></si><si><t>Date de dépôt</t></si><si><t>Texte de la contribution</t></si><si><r><t>Texte </t></r><r><t>riche</t></r></si></sst>",
    "xl/worksheets/sheet1.xml":
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
      '<row r="2"><c r="A2"><v>7</v></c><c r="B2"><v>45608</v></c><c r="C2" t="s"><v>3</v></c></row>' +
      '<row r="3"><c r="A3"><v>8</v></c><c r="C3" t="inlineStr"><is><t>Sans date</t></is></c></row></sheetData></worksheet>'
  });
  const t2 = await F.lireXLSX(excel);
  const obs = F.importerObservations("e.xlsx", t2);
  assert.deepStrictEqual(obs.map((o) => [o.reference, o.date, o.texte]), [["7", "12/11/2024", "Texte riche"], ["8", "", "Sans date"]]);
});

/** Lit une archive ZIP « stockée » (et vérifie les CRC). */
function lireZip(octets) {
  const b = Buffer.from(octets);
  const fichiers = {};
  let p = 0;
  while (b.readUInt32LE(p) === 0x04034b50) {
    const crc = b.readUInt32LE(p + 14);
    const taille = b.readUInt32LE(p + 18);
    const lnom = b.readUInt16LE(p + 26);
    const nom = b.slice(p + 30, p + 30 + lnom).toString("utf8");
    const donnees = b.slice(p + 30 + lnom, p + 30 + lnom + taille);
    assert.strictEqual(zlib.crc32 ? zlib.crc32(donnees) : F.crc32(donnees), crc, "CRC " + nom);
    fichiers[nom] = donnees.toString("utf8");
    p += 30 + lnom + taille;
  }
  assert.strictEqual(b.readUInt32LE(b.length - 22), 0x06054b50, "fin de répertoire central");
  return fichiers;
}

test("XLSX : archive valide, XML bien formé, texte échappé", () => {
  const x = F.versXLSX([{ cle: "reference", titre: "Réf." }, { cle: "texte", titre: "Texte" }], [{ reference: "O1", texte: "a < b & c > d \"e\"" }], "Contributions");
  const f = lireZip(x);
  assert.ok(f["[Content_Types].xml"] && f["xl/workbook.xml"] && f["xl/worksheets/sheet1.xml"] && f["xl/styles.xml"]);
  assert.ok(f["xl/worksheets/sheet1.xml"].includes("a &lt; b &amp; c &gt; d &quot;e&quot;"));
  assert.ok(f["xl/worksheets/sheet1.xml"].includes('<c r="B2" t="inlineStr"'));
});

test("TXT : fichier unique numéroté et ZIP un fichier par contribution", () => {
  const col = [{ cle: "reference", titre: "Référence" }, { cle: "date", titre: "Date" }, { cle: "texte", titre: "Texte" }];
  const lignes = [{ reference: "O1", date: "d1", texte: "t1" }, { reference: "O/2", date: "d2", texte: "t2" }];
  const unique = F.versTXTUnique(col, lignes, "Titre");
  assert.ok(unique.includes("1. O1") && unique.includes("2. O/2"));
  const z = lireZip(F.versTXTMultiples(col, lignes));
  assert.deepStrictEqual(Object.keys(z), ["001_O1.txt", "002_O_2.txt"]);
});

test("JSON : structure d’export", () => {
  const j = JSON.parse(F.versJSON([{ cle: "reference", titre: "R" }], [{ reference: "O1", autre: "x" }], { source: "s" }));
  assert.strictEqual(j.contributions[0].reference, "O1");
  assert.strictEqual(j.contributions[0].autre, undefined);
  assert.strictEqual(j.source, "s");
});

/* ------------------------------ Anonymisation ------------------------------ */
test("Détection par règles : courriel, téléphones, adresse, parcelle, date, âge, NIR", () => {
  const t =
    "Écrire à jean.dupont@example.org ou au 01 99 00 12 34 / +33 6 39 98 45 67. J’habite 14 chemin des Aulnes, 11999 Saint-Exemple-sur-Aude, près de la parcelle ZB 117. " +
    "Le 3 octobre 2024 ; né le 12/05/1950 ; âgée de 72 ans ; NIR 1 85 05 78 006 084 36.";
  const types = A.detecterParRegles(t).map((e) => e.type);
  for (const attendu of ["COURRIEL", "TELEPHONE", "ADRESSE", "PARCELLE", "DATE", "AGE", "IDENTIFIANT"]) assert.ok(types.includes(attendu), attendu);
  assert.ok(A.contientIdentifiantsDirects("Contact : 06 39 98 45 67").length);
  assert.strictEqual(A.contientIdentifiantsDirects("Le paysage sera défiguré par les panneaux.").length, 0);
});

test("Validation des entités du modèle : rejette inventions, balises et pronoms", () => {
  const e = A.validerEntitesModele(
    { entites: [{ type: "NOM", valeur: "Durand" }, { type: "PERSONNE", valeur: "Inventé" }, { type: "PERSONNE", valeur: "[PERSONNE]" }, { type: "PERSONNE", valeur: "Je" }, { type: "XYZ", valeur: "lieu-dit" }] },
    "Je suis Durand, au lieu-dit, et [PERSONNE] aussi."
  );
  assert.deepStrictEqual(e.map((x) => x.valeur + ":" + x.type), ["Durand:PERSONNE", "lieu-dit:AUTRE"]);
});

test("Pseudonymes stables et rapprochement des variantes de noms", () => {
  const t = new A.Correspondance();
  const p1 = t.obtenir("PERSONNE", "M. Ferrand");
  assert.strictEqual(t.obtenir("PERSONNE", "Paul Ferrand"), p1);
  assert.notStrictEqual(t.obtenir("PERSONNE", "Camille Delorme"), t.obtenir("PERSONNE", "Marc Delorme"));
  assert.strictEqual(t.obtenir("COURRIEL", "a@example.org"), t.obtenir("COURRIEL", "A@example.org"));
  const reprise = new A.Correspondance(JSON.parse(JSON.stringify(t.toJSON())));
  assert.strictEqual(reprise.obtenir("PERSONNE", "Paul Ferrand"), p1);
  assert.strictEqual(A.reidentifier("Signé " + p1, t.toJSON()), "Signé M. Ferrand");
});

test("Généralisations : dates, âges", () => {
  assert.strictEqual(A.generaliserDate("12/05/2024"), "mai 2024");
  assert.strictEqual(A.generaliserDate("le 3 octobre 2024"), "courant octobre 2024");
  assert.strictEqual(A.generaliserDate("hier"), "[DATE]");
  assert.strictEqual(A.generaliserAge("âgés de 72 ans"), "âgés de [70-79 ANS]");
  assert.strictEqual(A.generaliserAge("j'ai 15 ans"), "j'ai [MINEUR]");
});

test("Application : remplacements, balises existantes protégées, mode pseudo conserve les quasi-identifiants", () => {
  const entites = [
    { type: "PERSONNE", valeur: "Jean Dupont", categorie: "direct", source: "test" },
    { type: "FONCTION", valeur: "adjoint au maire", categorie: "quasi", source: "test" }
  ];
  const texte = "Jean Dupont, adjoint au maire, et [PERSONNE]. JEAN  DUPONT confirme.";
  const pseudo = A.appliquer(texte, entites, "pseudonymisation", new A.Correspondance());
  assert.strictEqual(pseudo.texte, "[PSEUDO-01], adjoint au maire, et [PERSONNE]. [PSEUDO-01] confirme.");
  const anon = A.appliquer(texte, entites, "anonymisation", new A.Correspondance());
  assert.strictEqual(anon.texte, "[PERSONNE], [FONCTION], et [PERSONNE]. [PERSONNE] confirme.");
});

test("Pipeline complet avec un faux modèle : 3 étapes, rapport sans valeur personnelle", async () => {
  const appels = [];
  const fauxModele = async (messages) => {
    appels.push(messages[0].content.slice(0, 30));
    if (/contrôleur qualité/.test(messages[0].content)) return { residus: [{ valeur: "Crozes", type: "LIEU", raison: "lieu-dit" }] };
    return { entites: [{ type: "PERSONNE", valeur: "Paul Ferrand", categorie: "direct" }, { type: "FONCTION", valeur: "adjoint au maire", categorie: "quasi" }] };
  };
  const obs = { reference: "T1", auteur: "Paul Ferrand", date: "13/11/2024", objet: "", texte: "Je suis Paul Ferrand, adjoint au maire, éleveur aux Crozes. Tél. 01 99 00 11 22." };
  const r = await A.traiterObservation(obs, { mode: "anonymisation", appelModele: fauxModele, table: new A.Correspondance() });
  assert.strictEqual(appels.length, 2);
  assert.strictEqual(r.texte, "Je suis [PERSONNE], [FONCTION], éleveur aux Crozes. Tél. [TÉLÉPHONE].");
  assert.strictEqual(r.auteur, "[PERSONNE]");
  assert.strictEqual(r.date, "novembre 2024");
  assert.strictEqual(r.statut, "a_verifier");
  assert.strictEqual(r.residus[0].valeur, "Crozes");
  A.masquerTerme(r, "Crozes", "LIEU", new A.Correspondance());
  assert.ok(r.texte.includes("aux [LIEU]"));
  assert.strictEqual(r.statut, "traitee");
  const rap = A.rapport([r], { mode: "anonymisation", nbImportees: 1 });
  const texteRapport = JSON.stringify(rap);
  for (const interdit of ["Ferrand", "Crozes", "01 99"]) assert.ok(!texteRapport.includes(interdit), interdit);
  assert.strictEqual(rap.entitesRemplacees, 4);
});

test("Pseudonymisation : quasi-identifiants conservés et comptés, auteur pseudonymisé", async () => {
  const faux = async (m) => (/contrôleur/.test(m[0].content) ? { residus: [] } : { entites: [{ type: "FONCTION", valeur: "infirmière", categorie: "quasi" }] });
  const r = await A.traiterObservation({ reference: "T2", auteur: "Lucie Martin", texte: "Lucie Martin, infirmière." }, { mode: "pseudonymisation", appelModele: faux, table: new A.Correspondance() });
  assert.strictEqual(r.texte, "[PSEUDO-01], infirmière.");
  assert.strictEqual(r.auteur, "[PSEUDO-01]");
  assert.strictEqual(r.nbQuasiConserves, 1);
  assert.strictEqual(r.statut, "traitee");
});

test("Anonymisation : personnes morales conservées et localisation ramenée à la voie (sans numéro)", async () => {
  const faux = async (m) =>
    /contrôleur/.test(m[0].content)
      ? { residus: [{ valeur: "Gardon Vivant", type: "ORGANISATION" }] }
      : { entites: [{ type: "ORGANISATION", valeur: "Association Gardon Vivant", categorie: "quasi" }, { type: "PERSONNE", valeur: "Paul Durand", categorie: "direct" }] };
  const obs = {
    reference: "T3", auteur: "Paul Durand", organisme: "Association Gardon Vivant", lieu: "3 bis chemin des Vignes, 30100 Alès",
    emplacement: "12 route de Nîmes", parcelle: "AB 123", texte: "Paul Durand, président de l’Association Gardon Vivant, habite 3 bis chemin des Vignes."
  };
  const r = await A.traiterObservation(obs, { mode: "anonymisation", appelModele: faux, table: new A.Correspondance(), conserverPersonnesMorales: true, localisationRue: true });
  assert.strictEqual(r.organisme, "Association Gardon Vivant");
  assert.ok(r.texte.includes("Association Gardon Vivant") && r.texte.includes("habite chemin des Vignes") && !r.texte.includes("Paul"), r.texte);
  assert.strictEqual(r.lieu, "chemin des Vignes, Alès");
  assert.strictEqual(r.emplacement, "route de Nîmes");
  assert.strictEqual(r.parcelle, "[PARCELLE]");
  assert.strictEqual(r.statut, "traitee");
  // Sans les options : organisme et adresse masqués.
  const r2 = await A.traiterObservation(obs, { mode: "anonymisation", appelModele: faux, table: new A.Correspondance() });
  assert.strictEqual(r2.organisme, "[ORGANISATION]");
  assert.ok(r2.texte.includes("[ADRESSE]") && !r2.texte.includes("Vignes"), r2.texte);
  assert.strictEqual(A.localisationSansNumero("12"), null);
});

test("Avis institutionnel (mairie) : reconnu à l’import et conservé tel quel, sans appel au modèle", async () => {
  assert.ok(A.estAvisInstitutionnel({ organisme: "Mairie de Saint-Christol-lez-Alès" }));
  assert.ok(A.estAvisInstitutionnel({ typologie: "Collectivité territoriale" }));
  assert.ok(A.estAvisInstitutionnel({ organisme: "DDTM du Gard" }));
  assert.ok(A.estAvisInstitutionnel({ auteur: "Communauté d’agglomération Alès Agglomération" }));
  assert.ok(!A.estAvisInstitutionnel({ organisme: "Association Gardon Vivant", auteur: "Paul Durand", typologie: "Association" }));
  assert.ok(!A.estAvisInstitutionnel({ auteur: "Marie Martin", typologie: "Particulier" }));
  let appels = 0;
  const faux = async () => {
    appels += 1;
    return { entites: [], residus: [] };
  };
  const obs = {
    reference: "M1", auteur: "Jean Dupont", organisme: "Mairie de Saint-Christol-lez-Alès", institutionnel: true, date: "12/11/2024",
    texte: "Le conseil municipal émet un avis favorable. Le maire, Jean Dupont — mairie@exemple.fr — 04 66 00 00 00."
  };
  const r = await A.traiterObservation(obs, { mode: "anonymisation", appelModele: faux, table: new A.Correspondance(), conserverAvisInstitutionnels: true });
  assert.strictEqual(appels, 0);
  assert.strictEqual(r.texte, obs.texte);
  assert.strictEqual(r.auteur, "Jean Dupont");
  assert.strictEqual(r.date, "12/11/2024");
  assert.ok(r.institutionnel && r.statut === "traitee");
  assert.strictEqual(A.rapport([r], { mode: "anonymisation", nbImportees: 1 }).avisInstitutionnelsConserves, 1);
  // Option décochée, ou contribution décochée dans la liste : traitement ordinaire.
  const r2 = await A.traiterObservation(obs, { mode: "anonymisation", appelModele: faux, table: new A.Correspondance() });
  assert.ok(!r2.institutionnel && r2.auteur === "[PERSONNE]" && !r2.texte.includes("mairie@exemple.fr"), r2.texte);
  const r3 = await A.traiterObservation(Object.assign({}, obs, { institutionnel: false }), { mode: "pseudonymisation", appelModele: faux, table: new A.Correspondance(), conserverAvisInstitutionnels: true });
  assert.ok(!r3.institutionnel && !r3.texte.includes("04 66 00 00 00"));
});

test("Regroupement par contributeur et fusion manuelle de deux pseudonymes", () => {
  const table = new A.Correspondance();
  const p1 = table.obtenir("PERSONNE", "Jean Dupont");
  const p2 = table.obtenir("PERSONNE", "Marc Leroy");
  const p3 = table.obtenir("PERSONNE", "J. Dupond");
  const res = [
    { reference: "R1", auteur: p1, canal: "Web", texte: "Avis de " + p1 + ".", entites: [{ valeur: "Jean Dupont" }] },
    { reference: "R2", auteur: p2, canal: "Registre papier", texte: "Texte." },
    { reference: "R3", auteur: p3, canal: "Courriel", texte: "Je confirme, " + p3 + "." },
    { reference: "R4", auteur: p1, canal: "Courriel", texte: "Complément." },
    { reference: "R5", auteur: "", texte: "Anonyme." }
  ];
  const g = A.regrouperParContributeur(res);
  assert.deepStrictEqual(g.map((x) => [x.pseudo, x.references.length]), [[p1, 2], [p2, 1], [p3, 1], ["", 1]]);
  assert.deepStrictEqual(g[0].canaux, ["Web", "Courriel"]);
  const modifiees = A.fusionnerPseudonymes(res, p1, p3, table);
  assert.deepStrictEqual(modifiees, ["R3"]);
  assert.strictEqual(res[2].texte, "Je confirme, " + p1 + ".");
  assert.strictEqual(res[0].entites[0].valeur, "Jean Dupont");
  assert.strictEqual(A.regrouperParContributeur(res)[0].references.length, 3);
  assert.ok(!table.entrees[p3] && table.entrees[p1].valeurs.includes("J. Dupond"));
  assert.strictEqual(table.obtenir("PERSONNE", "J. Dupond"), p1);
  assert.throws(() => A.fusionnerPseudonymes(res, p1, p1, table));
});

test("Profil enquête parcellaire : noms et parcelles conservés, coordonnées masquées, aucun appel au modèle", async () => {
  let appels = 0;
  const faux = async () => { appels += 1; return { entites: [] }; };
  const r = await A.traiterObservation(
    { reference: "P1", auteur: "Marie Roux", parcelle: "section AB n° 12", texte: "Propriétaire de la parcelle AB n° 12, joignable au 06 12 34 56 78 ou marie.roux@exemple.invalid." },
    { mode: "parcellaire", appelModele: faux, table: new A.Correspondance() }
  );
  assert.strictEqual(appels, 0);
  assert.strictEqual(r.mode, "parcellaire");
  assert.strictEqual(r.auteur, "Marie Roux");
  assert.strictEqual(r.parcelle, "section AB n° 12");
  assert.ok(r.texte.includes("AB n° 12") && r.texte.includes("[TÉLÉPHONE]") && r.texte.includes("[COURRIEL]"), r.texte);
  assert.match(A.AVERTISSEMENTS.parcellaire, /JAMAIS en ligne/);
});

/* ------------------------------ Chiffrement ------------------------------ */
test("Chiffrement du tableau de correspondance : aller-retour, mauvaise phrase, phrase trop courte", async () => {
  const donnees = { compteur: 1, entrees: { "[PSEUDO-01]": { type: "PERSONNE", valeurs: ["Jeanne Martinet"] } } };
  const env = await C.chiffrer(donnees, "une phrase de passe solide");
  assert.ok(!JSON.stringify(env).includes("Martinet"));
  assert.strictEqual(env.iterations, 600000);
  assert.deepStrictEqual(await C.dechiffrer(env, "une phrase de passe solide"), donnees);
  await assert.rejects(C.dechiffrer(env, "mauvaise phrase de passe"), /incorrecte/);
  await assert.rejects(C.chiffrer(donnees, "court"), /12 caractères/);
});

/* ------------------------------ Markdown ------------------------------ */
test("Markdown : structure et absence d’interprétation HTML", () => {
  const blocs = M.analyser("# Titre\n\nTexte **gras** et [lien](https://ollama.com).\n\n- a\n- b\n\n| x | y |\n|---|---|\n| 1 | 2 |\n\n<script>alert(1)</script>");
  assert.deepStrictEqual(blocs.map((b) => b.type), ["titre", "paragraphe", "liste", "tableau", "paragraphe"]);
  assert.strictEqual(blocs[4].texte, "<script>alert(1)</script>"); // rendu en texte (textContent), jamais en HTML
  const seg = M.segments("voir [ici](javascript:alert(1)) et `code`");
  assert.ok(seg.some((s) => s.t === "lien" && s.href.startsWith("javascript")));
});

/* ------------------------------ Analyse (logique existante) ------------------------------ */
test("Analyse : lot pour abonnement et texte à coller", () => {
  const m = L.construireMessagesAnalyseLot([{ reference: "O1", texte: "t1" }, { reference: "O2", texte: "t2" }]);
  assert.match(m[0].content, /CHACUNE/);
  assert.match(m[0].content, /"analyses"/);
  assert.match(m[1].content, /### Référence : O2/);
  const t = L.texteAbonnement(m);
  assert.ok(t.startsWith("CONSIGNES") && t.includes("DONNÉES (déjà anonymisées)"));
  assert.deepStrictEqual(L.extraireJSON('Voici :\n```json\n{"analyses":[{"reference":"O1"}]}\n```'), { analyses: [{ reference: "O1" }] });
});

test("JSON de l’IA mal formé : réparation (virgule manquante ou en trop, guillemets, retour à la ligne, troncature)", () => {
  assert.deepStrictEqual(L.extraireJSON('{"points":["p1",\n"p2"\n"p3"],"q":["q1"]}'), { points: ["p1", "p2", "p3"], q: ["q1"] });
  assert.deepStrictEqual(L.extraireJSON('{"a":"il a dit "non" hier","b":[1,2,]}'), { a: 'il a dit "non" hier', b: [1, 2] });
  assert.deepStrictEqual(L.extraireJSON('{"a":"ligne1\nligne2"}'), { a: "ligne1\nligne2" });
  assert.deepStrictEqual(L.extraireJSON('{"t":[{"n":2}{"n":3}],"s":"abc'), { t: [{ n: 2 }, { n: 3 }], s: "abc" });
  assert.throws(() => L.extraireJSON("pas de JSON"), /JSON/);
});

test("Analyse : normalisation tolérante (gras Markdown, objets, positions)", () => {
  const a = L.normaliserAnalyse({ position: "plutôt contre", synthese: { a: "Texte **important**." }, themes: "a; b" }, "O1");
  assert.strictEqual(a.position, "défavorable");
  assert.strictEqual(a.synthese, "Texte important.");
  assert.deepStrictEqual(a.themes, ["a", "b"]);
});

test("Analyse : variantes de noms de champs acceptées (accents, majuscules, enveloppe)", () => {
  const a = L.normaliserAnalyse({ "Synthèse": "Résumé neutre.", "Thèmes": ["eau"], "Points à vérifier": ["p"], "Position": "favorable" }, "O2");
  assert.strictEqual(a.synthese, "Résumé neutre.");
  assert.deepStrictEqual(a.themes, ["eau"]);
  assert.deepStrictEqual(a.points, ["p"]);
  assert.strictEqual(a.position, "favorable");
  assert.strictEqual(L.normaliserAnalyse({ analyse: { "résumé": "R.", themes: [] } }, "O3").synthese, "R.");
});

test("Analyse : fiche lisible avec texte traité et thème déclaré", () => {
  const l = L.ficheAnalyse({ position: "réservé", themes: ["eau", "bruit"], demandes: [], themeDeclare: "Environnement" }, "O4", "Texte [PERSONNE_1].");
  const rubriques = l.map((x) => x[0]);
  assert.ok(rubriques.includes("Thème déclaré par le contributeur"));
  assert.match(l.find((x) => x[0] === "Synthèse neutre")[1], /pas fourni de synthèse/);
  assert.strictEqual(l[l.length - 1][1], "Texte [PERSONNE_1].");
  const t = L.ficheEnTexte("Analyse IA — O4", l, "À vérifier.");
  assert.match(t, /THÈMES\n {2}• eau\n {2}• bruit/);
  assert.match(t, /DEMANDES EXPLICITES\n {2}Aucune/);
});

/* ------------------------------ Cohérence ------------------------------ */
test("Version cohérente : VERSION, js/version.js, CHANGELOG.md", () => {
  const v = fs.readFileSync(path.join(__dirname, "../VERSION"), "utf8").trim();
  assert.strictEqual(VERSION.numero, v);
  assert.match(fs.readFileSync(path.join(__dirname, "../CHANGELOG.md"), "utf8"), new RegExp("## " + v.replace(/\./g, "\\.") + " "));
});

test("Registre de démonstration : 204 entrées, aucun courriel ni téléphone en clair", () => {
  const R = require("../registre/observations.js");
  const tout = JSON.stringify(R);
  assert.strictEqual(R.observations.length + R.contributions.length, 204);
  assert.strictEqual((tout.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).length, 0);
  assert.strictEqual(A.detecterParRegles(tout).filter((e) => e.type === "TELEPHONE" || e.type === "COURRIEL").length, 0);
});

test("index.html : chaque onglet (panneau-…) est au premier niveau de <main>, balises équilibrées", () => {
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8");
  const corps = html.slice(html.indexOf('<main id="contenu"'), html.indexOf("</main>"));
  const pile = [];
  const panneaux = [];
  for (const m of corps.matchAll(/<(\/?)(section|div|details)\b([^>]*)>/g)) {
    if (m[1]) {
      const haut = pile.pop();
      assert.ok(haut && haut.tag === m[2], `balise </${m[2]}> sans ouverture correspondante (dans ${haut && (haut.id || haut.tag)})`);
    } else {
      const id = (/\bid="([^"]+)"/.exec(m[3]) || [])[1] || "";
      if (/^panneau-/.test(id)) panneaux.push({ id, profondeur: pile.length });
      pile.push({ tag: m[2], id });
    }
  }
  assert.equal(pile.length, 0, "balises non fermées : " + pile.map((p) => p.id || p.tag).join(", "));
  assert.ok(panneaux.length >= 10, "onglets trouvés : " + panneaux.length);
  for (const p of panneaux) assert.equal(p.profondeur, 0, `${p.id} est imbriqué dans un autre onglet`);
});

