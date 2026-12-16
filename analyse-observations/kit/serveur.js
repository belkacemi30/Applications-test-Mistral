"use strict";
/*
 * Serveur local minimal du kit « Analyse des observations » — version Node.js.
 * (Même API que kit/serveur.ps1 et kit/serveur.py ; voir docs/GUIDE_INSTALLATION.md.)
 *
 *  - écoute uniquement sur 127.0.0.1 (port 3030 par défaut, variable KIT_PORT) ;
 *  - sert l’application (dossier parent de kit/) en lecture seule ;
 *  - lit / écrit les données de l’utilisateur dans le dossier « donnees » (variable KIT_DONNEES,
 *    par défaut ../../donnees à côté du dossier application/), noms de fichiers sur liste blanche ;
 *  - envoie une politique de sécurité (CSP) qui interdit toute connexion hors de ce poste,
 *    sauf IA externe explicitement autorisée par l’utilisateur (donnees/config.json) ;
 *  - aucune clé d’API, aucune télémétrie, aucune requête sortante.
 *
 * API :
 *   GET  /api/etat                     → { kit, version, serveur, ia_externe, hotes_externes }
 *   GET  /api/config  | PUT /api/config → autorisation de l’IA externe
 *   GET  /api/diagnostic               → donnees/diagnostic.json
 *   GET|PUT|DELETE /api/donnees/<nom>  → fichiers de données (PUT/DELETE : en-tête X-Kit: 1)
 *   GET  /api/pdf | POST /api/pdf      → conversion du rapport HTML en PDF par Edge / Chrome
 *                                         installé sur le poste (mode sans interface, tout script refusé)
 *   POST /api/arreter                  → arrêt du kit depuis l’application (serveur + IA intégrée au kit)
 *   POST /api/maj/installer            → lance la mise à jour du kit dans une fenêtre visible (Windows)
 *   GET  /api/raccourci | POST         → état / création du raccourci « Analyse des observations — IAlès » sur le Bureau (Windows)
 *   GET  /api/transcription            → état de la transcription locale (Whisper intégré au kit)
 *   POST /api/transcription/installer  → installation de Whisper dans outils-integres (Windows)
 *   POST /api/transcription/demarrer   → démarrage de Whisper intégré (127.0.0.1:8910)
 */
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { execFile, spawn, spawnSync } = require("child_process");

const PORT = Number(process.env.KIT_PORT || 3030);
const RACINE = path.resolve(__dirname, "..");
const DONNEES = path.resolve(process.env.KIT_DONNEES || path.join(RACINE, "..", "donnees"));
const VERSION = (() => {
  try {
    return fs.readFileSync(path.join(RACINE, "VERSION"), "utf8").trim();
  } catch (e) {
    return "inconnue";
  }
})();
// Adresse de l’Ollama intégré au kit (fournie par le script de démarrage), uniquement si locale.
const OLLAMA_URL = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}$/.test(process.env.KIT_OLLAMA_URL || "") ? process.env.KIT_OLLAMA_URL : "";
// Dossier synchronisé avec un service en ligne (OneDrive, Dropbox, Google Drive…) : les données personnelles
// y seraient copiées dans le cloud, et la synchronisation verrouille les fichiers (écritures refusées).
function serviceSynchronisation(dossier) {
  const d = path.resolve(dossier).toLowerCase();
  for (const v of ["OneDrive", "OneDriveCommercial", "OneDriveConsumer"]) {
    const r = process.env[v];
    if (r && (d + path.sep).startsWith(path.resolve(r).toLowerCase() + path.sep)) return "OneDrive";
  }
  const m = d.match(/[\\/](onedrive|dropbox|google ?drive|mon drive|my drive|icloud ?drive|nextcloud|pcloud)( - [^\\/]+)?[\\/]/);
  const noms = { onedrive: "OneDrive", dropbox: "Dropbox", "icloud drive": "iCloud Drive", icloudrive: "iCloud Drive", nextcloud: "Nextcloud", pcloud: "pCloud" };
  return m ? noms[m[1]] || "Google Drive" : "";
}
const NOM_DONNEE = /^[a-z0-9][a-z0-9_-]{0,63}\.(json|log|enc)$/;
const HOTE_EXTERNE = /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/;
const TAILLE_MAX = 50 * 1024 * 1024;
const MORCEAU_MAX = 4 * 1024 * 1024; // taille maximale d’une réponse partielle (Range)
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".vtt": "text/vtt; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf"
};

fs.mkdirSync(DONNEES, { recursive: true });
const DOSSIER_SYNCHRONISE = serviceSynchronisation(DONNEES);
if (DOSSIER_SYNCHRONISE) console.log("ATTENTION : le kit est dans un dossier synchronisé (" + DOSSIER_SYNCHRONISE + ") : déplacez-le, par exemple vers C:\\Kit Campus IAles.");
// Fichiers temporaires laissés par une écriture interrompue (arrêt brutal) : supprimés au démarrage.
for (const f of fs.readdirSync(DONNEES)) if (/\.tmp-\d+(-[0-9a-z]+)?$/.test(f)) fs.rmSync(path.join(DONNEES, f), { force: true });

function lireConfig() {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(DONNEES, "config.json"), "utf8"));
    const hotes = Array.isArray(c.hotes_externes) ? c.hotes_externes.filter((h) => HOTE_EXTERNE.test(h)).slice(0, 10) : [];
    return { ia_externe: Boolean(c.ia_externe) && hotes.length > 0, hotes_externes: hotes };
  } catch (e) {
    return { ia_externe: false, hotes_externes: [] };
  }
}

const URL_MISE_A_JOUR = "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/manifeste.json";

function politiqueSecurite() {
  const c = lireConfig();
  // URL_MISE_A_JOUR : seul fichier public lu pour savoir si une nouvelle version existe (aucune donnée envoyée).
  const connect = ["'self'", "http://localhost:*", "http://127.0.0.1:*", URL_MISE_A_JOUR].concat(c.ia_externe ? c.hotes_externes : []);
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self'",
    "connect-src " + connect.join(" "),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'"
  ].join("; ");
}

function entetes(type, extra) {
  return Object.assign(
    {
      "Content-Type": type,
      "Content-Security-Policy": politiqueSecurite(),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Cache-Control": "no-cache"
    },
    extra || {}
  );
}

function json(res, code, obj) {
  res.writeHead(code, entetes("application/json; charset=utf-8", { "Cache-Control": "no-store" }));
  res.end(JSON.stringify(obj));
}

function hoteAutorise(req) {
  const h = String(req.headers.host || "").toLowerCase();
  return h === "localhost:" + PORT || h === "127.0.0.1:" + PORT;
}

function ecritureAutorisee(req) {
  if (req.headers["x-kit"] !== "1") return false; // impose une requête « pré-vérifiée » côté navigateur
  const o = req.headers.origin;
  return !o || o === "http://localhost:" + PORT || o === "http://127.0.0.1:" + PORT;
}

function lireCorps(req) {
  return new Promise((resoudre, rejeter) => {
    const morceaux = [];
    let taille = 0;
    req.on("data", (c) => {
      taille += c.length;
      if (taille > TAILLE_MAX) {
        rejeter(new Error("trop volumineux"));
        req.destroy();
        return;
      }
      morceaux.push(c);
    });
    req.on("end", () => resoudre(Buffer.concat(morceaux)));
    req.on("error", rejeter);
  });
}

/** Navigateur Chromium (Edge, Chrome, Chromium) présent sur le poste, pour produire les PDF. */
function navigateurPDF() {
  const env = process.env;
  const candidats =
    process.platform === "win32"
      ? [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA]
          .filter(Boolean)
          .flatMap((b) => [path.join(b, "Microsoft", "Edge", "Application", "msedge.exe"), path.join(b, "Google", "Chrome", "Application", "chrome.exe")])
      : process.platform === "darwin"
        ? ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
        : ["/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium"];
  if (env.KIT_NAVIGATEUR_PDF) candidats.unshift(env.KIT_NAVIGATEUR_PDF);
  return candidats.find((c) => {
    try {
      return fs.statSync(c).isFile();
    } catch (e) {
      return false;
    }
  });
}
/** HTML → PDF : fichier temporaire, navigateur sans interface, profil jetable, tout script refusé. */
function produirePDF(html) {
  return new Promise((resoudre, rejeter) => {
    const nav = navigateurPDF();
    if (!nav) return rejeter(Object.assign(new Error("ni Edge ni Chrome sur ce poste"), { code: 501 }));
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "kit-pdf-"));
    const source = path.join(dossier, "rapport.html");
    const sortie = path.join(dossier, "rapport.pdf");
    fs.writeFileSync(source, html);
    const args = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync",
      "--user-data-dir=" + path.join(dossier, "profil"), "--no-pdf-header-footer", "--generate-pdf-document-outline", "--print-to-pdf=" + sortie, require("url").pathToFileURL(source).href];
    execFile(nav, args, { timeout: 180000, windowsHide: true }, () => {
      let pdf = null;
      try {
        pdf = fs.readFileSync(sortie);
      } catch (e) {
        /* absent */
      }
      fs.rm(dossier, { recursive: true, force: true }, () => {});
      if (pdf && pdf.length > 4 && pdf.slice(0, 4).toString() === "%PDF") resoudre(pdf);
      else rejeter(new Error("conversion en PDF impossible"));
    });
  });
}

/**
 * Écriture atomique (fichier temporaire unique puis remplacement). Sous Windows, le remplacement
 * échoue (EPERM, EBUSY, EACCES) tant qu'un autre programme lit le fichier (lecture simultanée,
 * antivirus, indexation) : nouvelles tentatives pendant 5 secondes au plus.
 */
let compteurTmp = 0;
async function ecrireAtomique(fichier, contenu) {
  const tmp = fichier + ".tmp-" + process.pid + "-" + ++compteurTmp;
  fs.writeFileSync(tmp, contenu);
  const verrou = (e) => ["EPERM", "EBUSY", "EACCES"].includes(e.code);
  for (let essai = 0; ; essai++) {
    try {
      fs.renameSync(tmp, fichier);
      return;
    } catch (e) {
      if (verrou(e) && essai >= 8) {
        // Remplacement refusé avec insistance (fichier en lecture seule, ou verrouillé contre le remplacement
        // mais pas contre l’écriture : synchronisation OneDrive, antivirus) : lecture seule retirée, écriture sur place.
        try {
          fs.chmodSync(fichier, 0o666);
          fs.copyFileSync(tmp, fichier);
          fs.unlinkSync(tmp);
          console.log("Écriture de " + path.basename(fichier) + " : remplacement refusé (" + e.code + "), écrit sur place.");
          return;
        } catch (e3) {
          /* toujours verrouillé : nouvelle tentative */
        }
      }
      if (!verrou(e) || essai >= 40) {
        try {
          fs.unlinkSync(tmp);
        } catch (e2) {
          /* déjà absent */
        }
        throw e;
      }
      await new Promise((r) => setTimeout(r, 25 + essai * 10));
    }
  }
}


// Transcription locale des réunions (Whisper intégré au kit) : uniquement sur ce poste, port 8910.
const WHISPER = path.resolve(RACINE, "..", "outils-integres", "whisper");
const PORT_TRANSCRIPTION = 8910;

function portOuvert(port) {
  return new Promise((resoudre) => {
    const s = net.connect({ host: "127.0.0.1", port });
    const fin = (ok) => {
      s.destroy();
      resoudre(ok);
    };
    s.setTimeout(400, () => fin(false));
    s.once("connect", () => fin(true));
    s.once("error", () => fin(false));
  });
}

function processusVivant(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

async function etatTranscription() {
  const installe =
    fs.existsSync(path.join(WHISPER, "bin", "whisper-server.exe")) && fs.existsSync(path.join(WHISPER, "modeles", "ggml-large-v3-turbo-q5_0.bin"));
  let installation = null;
  try {
    installation = JSON.parse(fs.readFileSync(path.join(DONNEES, "transcription-installation.json"), "utf8"));
    const enCours = !["termine", "erreur"].includes(installation.etat);
    if (enCours && !(Number.isInteger(installation.pid) && processusVivant(installation.pid))) {
      installation.etat = "erreur";
      installation.message = "Installation interrompue (kit ou ordinateur arrêté). Relancez-la : les fichiers déjà téléchargés et contrôlés sont conservés.";
    }
  } catch (e) {}
  return { possible: process.platform === "win32", installe, actif: await portOuvert(PORT_TRANSCRIPTION), port: PORT_TRANSCRIPTION, installation };
}

function lancerScript(nom) {
  // Messages du script conservés dans donnees/transcription.log (diagnostic en cas d’échec).
  const journal = fs.openSync(path.join(DONNEES, "transcription.log"), "a");
  const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, nom)], {
    detached: false,
    stdio: ["ignore", journal, journal],
    windowsHide: true
  });
  p.on("error", (e) => fs.appendFileSync(path.join(DONNEES, "transcription.log"), "Lancement impossible : " + e.message + "\n"));
  p.unref();
  fs.closeSync(journal);
}

/** Arrête l’IA intégrée (programmes lancés depuis le dossier outils-integres de CE kit uniquement). */
function arreterOutilsIntegres() {
  const outils = path.resolve(RACINE, "..", "outils-integres");
  if (process.platform !== "win32" || !fs.existsSync(outils)) return;
  const k = outils.replace(/'/g, "''");
  const script =
    "$k=[IO.Path]::GetFullPath('" + k + "'); Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne " + process.pid +
    " -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($k, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
  try {
    spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 15000, windowsHide: true });
  } catch (e) {}
}

/** Exécute un script PowerShell du kit et lit la dernière ligne JSON qu’il écrit. */
function scriptJson(nom, args) {
  const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(__dirname, nom), ...(args || [])], {
    timeout: 30000, windowsHide: true, encoding: "utf8"
  });
  const lignes = String(r.stdout || "").trim().split(/\r?\n/).filter((l) => l.trim().startsWith("{"));
  if (!lignes.length) throw new Error((String(r.stderr || "").trim().split(/\r?\n/).pop()) || "script sans réponse");
  return JSON.parse(lignes[lignes.length - 1]);
}

async function api(req, res, chemin) {
  if (chemin === "/api/maj/installer") {
    if (req.method !== "POST") return json(res, 405, { erreur: "méthode non autorisée" });
    if (!ecritureAutorisee(req)) return json(res, 403, { erreur: "requête refusée" });
    if (process.platform !== "win32") return json(res, 501, { erreur: "mise à jour depuis l’application disponible sous Windows uniquement" });
    try {
      scriptJson("lancer-mise-a-jour.ps1");
      console.log("Mise à jour lancée depuis l’application.");
      return json(res, 200, { lance: true });
    } catch (e) {
      return json(res, 500, { erreur: "lancement de la mise à jour impossible : " + e.message });
    }
  }
  if (chemin === "/api/raccourci") {
    if (req.method !== "GET" && req.method !== "POST") return json(res, 405, { erreur: "méthode non autorisée" });
    if (req.method === "POST" && !ecritureAutorisee(req)) return json(res, 403, { erreur: "requête refusée" });
    if (process.platform !== "win32") return json(res, 501, { erreur: "raccourci disponible sous Windows uniquement", possible: false });
    try {
      const r = scriptJson("raccourci-bureau.ps1", req.method === "GET" ? ["-Etat"] : []);
      return json(res, r.ok ? 200 : 500, Object.assign({ possible: true }, r));
    } catch (e) {
      return json(res, 500, { erreur: e.message, possible: true });
    }
  }
  if (chemin === "/api/arreter") {
    if (req.method !== "POST") return json(res, 405, { erreur: "méthode non autorisée" });
    if (!ecritureAutorisee(req)) return json(res, 403, { erreur: "requête refusée" });
    json(res, 200, { arret: true });
    console.log("Arrêt demandé depuis l’application.");
    setTimeout(() => {
      arreterOutilsIntegres();
      process.exit(0);
    }, 300);
    return;
  }
  if (chemin === "/api/etat" && req.method === "GET") {
    const c = lireConfig();
    return json(res, 200, { kit: true, version: VERSION, serveur: "Node.js " + process.version, ia_externe: c.ia_externe, hotes_externes: c.hotes_externes, ollama_url: OLLAMA_URL, dossier_synchronise: DOSSIER_SYNCHRONISE, dossier_kit: path.dirname(DONNEES), plateforme: process.platform });
  }
  if (chemin === "/api/config") {
    if (req.method === "GET") return json(res, 200, lireConfig());
    if (req.method === "PUT") {
      if (!ecritureAutorisee(req)) return json(res, 403, { erreur: "écriture refusée" });
      let c;
      try {
        c = JSON.parse((await lireCorps(req)).toString("utf8"));
      } catch (e) {
        return json(res, 400, { erreur: "JSON invalide" });
      }
      const hotes = Array.isArray(c.hotes_externes) ? c.hotes_externes.filter((h) => typeof h === "string" && HOTE_EXTERNE.test(h)).slice(0, 10) : [];
      const config = { ia_externe: Boolean(c.ia_externe) && hotes.length > 0, hotes_externes: c.ia_externe ? hotes : [], modifie: new Date().toISOString() };
      await ecrireAtomique(path.join(DONNEES, "config.json"), JSON.stringify(config, null, 2));
      return json(res, 200, config);
    }
    return json(res, 405, { erreur: "méthode non autorisée" });
  }
  if (chemin === "/api/pdf") {
    if (req.method === "GET") return json(res, 200, { disponible: Boolean(navigateurPDF()) });
    if (req.method !== "POST") return json(res, 405, { erreur: "méthode non autorisée" });
    if (!ecritureAutorisee(req)) return json(res, 403, { erreur: "requête refusée" });
    let corps;
    try {
      corps = await lireCorps(req);
    } catch (e) {
      return json(res, 413, { erreur: "document trop volumineux" });
    }
    if (!/^\s*<!DOCTYPE html>/i.test(corps.slice(0, 200).toString("utf8"))) return json(res, 400, { erreur: "document HTML attendu" });
    if (/<script/i.test(corps.toString("utf8"))) return json(res, 400, { erreur: "document avec script refusé" });
    try {
      const pdf = await produirePDF(corps);
      res.writeHead(200, entetes("application/pdf", { "Cache-Control": "no-store", "Content-Length": pdf.length, "Content-Disposition": 'attachment; filename="rapport.pdf"' }));
      return res.end(pdf);
    } catch (e) {
      return json(res, e.code === 501 ? 501 : 500, { erreur: e.message });
    }
  }
  if (chemin === "/api/transcription" && req.method === "GET") {
    return json(res, 200, await etatTranscription());
  }
  if (chemin === "/api/transcription/installer" || chemin === "/api/transcription/demarrer") {
    if (req.method !== "POST") return json(res, 405, { erreur: "méthode non autorisée" });
    if (!ecritureAutorisee(req)) return json(res, 403, { erreur: "requête refusée" });
    if (process.platform !== "win32") return json(res, 501, { erreur: "installation automatique disponible sous Windows uniquement" });
    const e = await etatTranscription();
    if (e.installation && !["termine", "erreur"].includes(e.installation.etat)) return json(res, 409, { erreur: "installation déjà en cours" });
    if (chemin.endsWith("/installer")) {
      lancerScript("installer-transcription.ps1");
    } else {
      if (!e.installe) return json(res, 409, { erreur: "transcription non installée" });
      lancerScript("demarrer-transcription.ps1");
    }
    return json(res, 202, { lance: true });
  }
  if (chemin === "/api/diagnostic" && req.method === "GET") {
    return envoyerDonnee(res, "diagnostic.json");
  }
  const m = chemin.match(/^\/api\/donnees\/([^/]+)$/);
  if (m) {
    const nom = decodeURIComponent(m[1]);
    if (!NOM_DONNEE.test(nom) || nom === "config.json") return json(res, 400, { erreur: "nom de fichier refusé" });
    const fichier = path.join(DONNEES, nom);
    if (req.method === "GET") return envoyerDonnee(res, nom, req.headers["x-kit-absent"] === "vide");
    if (!ecritureAutorisee(req)) return json(res, 403, { erreur: "écriture refusée" });
    if (req.method === "PUT") {
      let corps;
      try {
        corps = await lireCorps(req);
      } catch (e) {
        return json(res, 413, { erreur: "fichier trop volumineux" });
      }
      try {
        await ecrireAtomique(fichier, corps);
      } catch (e) {
        console.log("Écriture impossible de " + nom + " : " + e.code + " (" + e.message + ")");
        return json(res, 503, { erreur: "fichier " + nom + " verrouillé par un autre programme (" + e.code + ")" + (DOSSIER_SYNCHRONISE ? " — le kit est dans un dossier synchronisé (" + DOSSIER_SYNCHRONISE + ")" : "") });
      }
      return json(res, 200, { ok: true, taille: corps.length });
    }
    if (req.method === "DELETE") {
      try {
        fs.unlinkSync(fichier);
      } catch (e) {
        return json(res, 404, { erreur: "absent" });
      }
      return json(res, 200, { ok: true });
    }
    return json(res, 405, { erreur: "méthode non autorisée" });
  }
  return json(res, 404, { erreur: "inconnu" });
}

// Fichier absent : 404, ou 204 (« pas encore créé », sans erreur dans la console) si l'application le demande.
function envoyerDonnee(res, nom, absentVide) {
  fs.readFile(path.join(DONNEES, nom), (err, contenu) => {
    if (err && absentVide) {
      res.writeHead(204, { "Cache-Control": "no-store" });
      return res.end();
    }
    if (err) return json(res, 404, { erreur: "absent" });
    res.writeHead(200, entetes(nom.endsWith(".log") ? "text/plain; charset=utf-8" : "application/json; charset=utf-8", { "Cache-Control": "no-store" }));
    res.end(contenu);
  });
}

function statique(req, res, chemin) {
  if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { erreur: "méthode non autorisée" });
  if (chemin === "/") chemin = "/index.html";
  if (chemin.split("/").some((s) => s.startsWith("."))) return json(res, 403, { erreur: "accès interdit" });
  const fichier = path.normalize(path.join(RACINE, chemin));
  if (!fichier.startsWith(RACINE + path.sep)) return json(res, 403, { erreur: "accès interdit" });
  fs.stat(fichier, (err, st) => {
    if (err || !st.isFile()) return json(res, 404, { erreur: "introuvable" });
    const type = TYPES[path.extname(fichier).toLowerCase()] || "application/octet-stream";
    // Requêtes partielles (lecture vidéo, avance rapide) : morceaux de 4 Mo au plus.
    const plage = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || "").trim());
    if (req.headers.range && plage && st.size > 0) {
      let debut = plage[1] === "" ? Math.max(0, st.size - Number(plage[2] || 0)) : Number(plage[1]);
      let fin = plage[1] !== "" && plage[2] !== "" ? Number(plage[2]) : st.size - 1;
      fin = Math.min(fin, st.size - 1, debut + MORCEAU_MAX - 1);
      if (!(debut <= fin) || debut >= st.size) {
        res.writeHead(416, entetes(type, { "Content-Range": "bytes */" + st.size }));
        return res.end();
      }
      res.writeHead(206, entetes(type, { "Content-Length": fin - debut + 1, "Content-Range": "bytes " + debut + "-" + fin + "/" + st.size, "Accept-Ranges": "bytes" }));
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(fichier, { start: debut, end: fin }).pipe(res);
    }
    res.writeHead(200, entetes(type, { "Content-Length": st.size, "Accept-Ranges": "bytes" }));
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(fichier).pipe(res);
  });
}

const serveur = http.createServer(async (req, res) => {
  try {
    if (!hoteAutorise(req)) return json(res, 403, { erreur: "hôte non autorisé" });
    let chemin;
    try {
      chemin = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch (e) {
      return json(res, 400, { erreur: "adresse invalide" });
    }
    if (chemin.startsWith("/api/")) return await api(req, res, chemin);
    return statique(req, res, chemin);
  } catch (e) {
    json(res, 500, { erreur: "erreur interne" });
  }
});

serveur.on("error", (e) => {
  if (e.code === "EADDRINUSE") {
    console.error("Le port " + PORT + " est déjà utilisé. Le kit est peut-être déjà ouvert : http://localhost:" + PORT + "/");
    process.exit(2);
  }
  throw e;
});

serveur.listen(PORT, "127.0.0.1", () => {
  console.log("Kit « Analyse des observations » " + VERSION + " — http://localhost:" + PORT + "/");
  console.log("Données de l’utilisateur : " + DONNEES);
  console.log("Laissez cette fenêtre ouverte pendant l’utilisation (Ctrl+C pour arrêter).");
});
