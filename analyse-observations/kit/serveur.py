#!/usr/bin/env python3
"""Serveur local minimal du kit « Analyse des observations » — version Python 3 (bibliothèque standard).

Même API et mêmes règles de sécurité que kit/serveur.js et kit/serveur.ps1 :
écoute sur 127.0.0.1 uniquement, contrôle de l'en-tête Host, écritures limitées au dossier
« donnees » (liste blanche de noms), politique de sécurité (CSP) interdisant toute connexion
hors du poste sauf IA externe explicitement autorisée, aucune requête sortante.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

PORT = int(os.environ.get("KIT_PORT", "3030"))
RACINE = Path(__file__).resolve().parent.parent


def arreter_kit():
    """Arrête l'IA intégrée (programmes du dossier outils-integres de CE kit), puis le serveur."""
    outils = (RACINE.parent / "outils-integres").resolve()
    if os.name == "nt" and outils.is_dir():
        k = str(outils).replace("'", "''")
        script = ("$k=[IO.Path]::GetFullPath('" + k + "'); Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne " + str(os.getpid()) +
                  " -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($k, [StringComparison]::OrdinalIgnoreCase) } | "
                  "ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }")
        try:
            subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], timeout=15,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except (OSError, subprocess.SubprocessError):
            pass
    os._exit(0)
DONNEES = Path(os.environ.get("KIT_DONNEES", RACINE.parent / "donnees")).resolve()
try:
    VERSION = (RACINE / "VERSION").read_text(encoding="utf-8").strip()
except OSError:
    VERSION = "inconnue"
OLLAMA_URL = os.environ.get("KIT_OLLAMA_URL", "")
if not re.match(r"^http://(localhost|127\.0\.0\.1):\d{2,5}$", OLLAMA_URL):
    OLLAMA_URL = ""
NOM_DONNEE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}\.(json|log|enc)$")
HOTE_EXTERNE = re.compile(r"^https://[a-z0-9.-]+(:\d{1,5})?$")
TAILLE_MAX = 50 * 1024 * 1024
MORCEAU_MAX = 4 * 1024 * 1024  # taille maximale d'une réponse partielle (Range)
TYPES = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8",
    ".csv": "text/csv; charset=utf-8", ".vtt": "text/vtt; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
    ".ico": "image/x-icon", ".mp4": "video/mp4", ".woff2": "font/woff2", ".pdf": "application/pdf",
}

DONNEES.mkdir(parents=True, exist_ok=True)


def service_synchronisation(dossier):
    """Dossier synchronisé avec un service en ligne (OneDrive, Dropbox, iCloud Drive, Google Drive…) :
    les données y seraient copiées dans le cloud, et la synchronisation verrouille les fichiers."""
    d = str(dossier).lower()
    m = re.search(r"[\\/](onedrive|dropbox|google ?drive|mon drive|my drive|icloud ?drive|mobile documents|nextcloud|pcloud)( - [^\\/]+)?[\\/]", d)
    if not m:
        return ""
    return {"onedrive": "OneDrive", "dropbox": "Dropbox", "nextcloud": "Nextcloud", "pcloud": "pCloud", "mobile documents": "iCloud Drive"}.get(
        m.group(1), "iCloud Drive" if "icloud" in m.group(1) else "Google Drive")


DOSSIER_SYNCHRONISE = service_synchronisation(DONNEES)
if DOSSIER_SYNCHRONISE:
    print("ATTENTION : le kit est dans un dossier synchronisé (" + DOSSIER_SYNCHRONISE + ") : déplacez-le hors de ce dossier.", flush=True)
# Fichiers temporaires laissés par une écriture interrompue (arrêt brutal) : supprimés au démarrage.
for _f in DONNEES.iterdir():
    if re.search(r"\.tmp-\d+(-[0-9a-z]+)?$", _f.name):
        _f.unlink(missing_ok=True)


def lire_config():
    try:
        c = json.loads((DONNEES / "config.json").read_text(encoding="utf-8"))
        hotes = [h for h in c.get("hotes_externes", []) if isinstance(h, str) and HOTE_EXTERNE.match(h)][:10]
        return {"ia_externe": bool(c.get("ia_externe")) and bool(hotes), "hotes_externes": hotes}
    except (OSError, ValueError, AttributeError):
        return {"ia_externe": False, "hotes_externes": []}


# Seul fichier public lu pour savoir si une nouvelle version existe (aucune donnée envoyée).
URL_MISE_A_JOUR = "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/manifeste.json"


def politique():
    c = lire_config()
    connect = ["'self'", "http://localhost:*", "http://127.0.0.1:*", URL_MISE_A_JOUR] + (c["hotes_externes"] if c["ia_externe"] else [])
    return "; ".join([
        "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
        "media-src 'self' blob:", "font-src 'self'", "connect-src " + " ".join(connect), "object-src 'none'",
        "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    ])


def navigateur_pdf():
    """Navigateur Chromium (Edge, Chrome, Chromium) présent sur le poste, pour produire les PDF."""
    if os.environ.get("KIT_NAVIGATEUR_PDF"):
        candidats = [os.environ["KIT_NAVIGATEUR_PDF"]]
    else:
        candidats = []
    if os.name == "nt":
        for b in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LOCALAPPDATA")):
            if b:
                candidats += [os.path.join(b, "Microsoft", "Edge", "Application", "msedge.exe"), os.path.join(b, "Google", "Chrome", "Application", "chrome.exe")]
    elif sys.platform == "darwin":
        candidats += ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
    else:
        candidats += [shutil.which(n) or "" for n in ("microsoft-edge", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser")]
    return next((c for c in candidats if c and os.path.isfile(c)), None)


def produire_pdf(html):
    """HTML → PDF : fichier temporaire, navigateur sans interface, profil jetable, tout script refusé."""
    nav = navigateur_pdf()
    if not nav:
        return None
    with tempfile.TemporaryDirectory(prefix="kit-pdf-") as dossier:
        source = Path(dossier) / "rapport.html"
        sortie = Path(dossier) / "rapport.pdf"
        source.write_bytes(html)
        args = [nav, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
                "--disable-background-networking", "--disable-component-update", "--disable-sync",
                "--user-data-dir=" + str(Path(dossier) / "profil"), "--no-pdf-header-footer", "--generate-pdf-document-outline", "--print-to-pdf=" + str(sortie), source.as_uri()]
        try:
            subprocess.run(args, timeout=180, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except (OSError, subprocess.TimeoutExpired):
            pass
        pdf = sortie.read_bytes() if sortie.is_file() else b""
    return pdf if pdf.startswith(b"%PDF") else b""


def ecrire_atomique(fichier, contenu):
    """Écriture atomique (fichier temporaire unique puis remplacement). Sous Windows, le remplacement
    échoue tant qu'un autre programme lit le fichier (lecture simultanée, antivirus) : nouvelles
    tentatives pendant 5 secondes au plus."""
    tmp = fichier.with_name(fichier.name + ".tmp-" + str(os.getpid()) + "-" + uuid.uuid4().hex[:8])
    tmp.write_bytes(contenu)
    for essai in range(41):
        try:
            os.replace(tmp, fichier)
            return
        except PermissionError:
            if essai == 40:
                # Dernier recours (lecture seule, fichier verrouillé par une synchronisation) : écriture sur place.
                try:
                    if fichier.exists():
                        os.chmod(fichier, 0o666)
                    fichier.write_bytes(contenu)
                    tmp.unlink(missing_ok=True)
                    return
                except OSError:
                    tmp.unlink(missing_ok=True)
                    raise
            time.sleep(0.025 + essai * 0.01)


class Gestionnaire(BaseHTTPRequestHandler):
    server_version = "KitAnalyse"
    sys_version = ""

    def log_message(self, fmt, *args):  # journal console minimal, sans contenu
        pass

    def envoyer(self, code, corps, type_, extra=None):
        self.send_response(code)
        self.send_header("Content-Type", type_)
        self.send_header("Content-Security-Policy", politique())
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-cache")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(corps)

    def json(self, code, obj):
        self.envoyer(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8", {"Cache-Control": "no-store"})

    def hote_ok(self):
        h = (self.headers.get("Host") or "").lower()
        return h in ("localhost:%d" % PORT, "127.0.0.1:%d" % PORT)

    def ecriture_ok(self):
        if self.headers.get("X-Kit") != "1":
            return False
        o = self.headers.get("Origin")
        return o in (None, "http://localhost:%d" % PORT, "http://127.0.0.1:%d" % PORT)

    def corps(self):
        if "chunked" in (self.headers.get("Transfer-Encoding") or "").lower():
            morceaux, total = [], 0
            while True:
                taille = int(self.rfile.readline().split(b";")[0].strip() or b"0", 16)
                if taille == 0:
                    self.rfile.readline()
                    break
                total += taille
                if total > TAILLE_MAX:
                    raise ValueError("trop volumineux")
                morceaux.append(self.rfile.read(taille))
                self.rfile.readline()
            return b"".join(morceaux)
        n = int(self.headers.get("Content-Length") or 0)
        if n > TAILLE_MAX:
            raise ValueError("trop volumineux")
        return self.rfile.read(n) if n else b""

    def chemin(self):
        try:
            return unquote(urlsplit(self.path).path)
        except ValueError:
            return None

    def traiter(self):
        if not self.hote_ok():
            return self.json(403, {"erreur": "hôte non autorisé"})
        chemin = self.chemin()
        if chemin is None:
            return self.json(400, {"erreur": "adresse invalide"})
        if chemin.startswith("/api/"):
            return self.api(chemin)
        if self.command not in ("GET", "HEAD"):
            return self.json(405, {"erreur": "méthode non autorisée"})
        return self.statique(chemin)

    do_GET = do_HEAD = do_PUT = do_DELETE = do_POST = lambda self: self.traiter()

    def api(self, chemin):
        if chemin == "/api/etat" and self.command == "GET":
            c = lire_config()
            return self.json(200, {"kit": True, "version": VERSION, "serveur": "Python " + sys.version.split()[0], "ollama_url": OLLAMA_URL, "dossier_synchronise": DOSSIER_SYNCHRONISE, "dossier_kit": str(DONNEES.parent), "plateforme": sys.platform, **c})
        if chemin == "/api/config":
            if self.command == "GET":
                return self.json(200, lire_config())
            if self.command == "PUT":
                if not self.ecriture_ok():
                    return self.json(403, {"erreur": "écriture refusée"})
                try:
                    c = json.loads(self.corps().decode("utf-8"))
                except (ValueError, UnicodeDecodeError):
                    return self.json(400, {"erreur": "JSON invalide"})
                hotes = [h for h in (c.get("hotes_externes") or []) if isinstance(h, str) and HOTE_EXTERNE.match(h)][:10]
                config = {"ia_externe": bool(c.get("ia_externe")) and bool(hotes), "hotes_externes": hotes if c.get("ia_externe") else [],
                          "modifie": datetime.now(timezone.utc).isoformat()}
                ecrire_atomique(DONNEES / "config.json", json.dumps(config, indent=2).encode("utf-8"))
                return self.json(200, config)
            return self.json(405, {"erreur": "méthode non autorisée"})
        if chemin == "/api/arreter":
            if self.command != "POST":
                return self.json(405, {"erreur": "méthode non autorisée"})
            if not self.ecriture_ok():
                return self.json(403, {"erreur": "requête refusée"})
            self.json(200, {"arret": True})
            print("Arrêt demandé depuis l'application.", flush=True)
            threading.Timer(0.3, arreter_kit).start()
            return None
        if chemin == "/api/raccourci" and self.command == "GET":
            return self.json(501, {"erreur": "raccourci disponible avec le serveur principal du kit (Windows)", "possible": False})
        if chemin in ("/api/maj/installer", "/api/raccourci"):
            if self.command != "POST":
                return self.json(405, {"erreur": "méthode non autorisée"})
            if not self.ecriture_ok():
                return self.json(403, {"erreur": "requête refusée"})
            return self.json(501, {"erreur": "disponible avec le serveur principal du kit (Windows)", "possible": False})
        if chemin in ("/api/transcription/installer", "/api/transcription/demarrer"):
            if self.command != "POST":
                return self.json(405, {"erreur": "méthode non autorisée"})
            if not self.ecriture_ok():
                return self.json(403, {"erreur": "requête refusée"})
            return self.json(501, {"erreur": "installation automatique disponible sous Windows uniquement"})
        if chemin == "/api/pdf":
            if self.command == "GET":
                return self.json(200, {"disponible": navigateur_pdf() is not None})
            if self.command != "POST":
                return self.json(405, {"erreur": "méthode non autorisée"})
            if not self.ecriture_ok():
                return self.json(403, {"erreur": "requête refusée"})
            try:
                html = self.corps()
            except ValueError:
                return self.json(413, {"erreur": "document trop volumineux"})
            if not re.match(rb"^\s*<!DOCTYPE html>", html[:200], re.I):
                return self.json(400, {"erreur": "document HTML attendu"})
            if re.search(rb"<script", html, re.I):
                return self.json(400, {"erreur": "document avec script refusé"})
            pdf = produire_pdf(html)
            if pdf is None:
                return self.json(501, {"erreur": "ni Edge ni Chrome sur ce poste"})
            if not pdf:
                return self.json(500, {"erreur": "conversion en PDF impossible"})
            return self.envoyer(200, pdf, "application/pdf", {"Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="rapport.pdf"'})
        if chemin == "/api/transcription" and self.command == "GET":
            # Installation automatique de Whisper : Windows uniquement (voir le guide pour macOS / Linux).
            return self.json(200, {"possible": False, "installe": False, "actif": False, "port": 8910, "installation": None})
        if chemin == "/api/diagnostic" and self.command == "GET":
            return self.donnee("diagnostic.json")
        m = re.match(r"^/api/donnees/([^/]+)$", chemin)
        if m:
            nom = m.group(1)
            if not NOM_DONNEE.match(nom) or nom == "config.json":
                return self.json(400, {"erreur": "nom de fichier refusé"})
            if self.command == "GET":
                return self.donnee(nom, self.headers.get("X-Kit-Absent") == "vide")
            if not self.ecriture_ok():
                return self.json(403, {"erreur": "écriture refusée"})
            fichier = DONNEES / nom
            if self.command == "PUT":
                try:
                    contenu = self.corps()
                except ValueError:
                    return self.json(413, {"erreur": "fichier trop volumineux"})
                try:
                    ecrire_atomique(fichier, contenu)
                except OSError:
                    msg = "fichier " + nom + " verrouillé par un autre programme"
                    if DOSSIER_SYNCHRONISE:
                        msg += " — le kit est dans un dossier synchronisé (" + DOSSIER_SYNCHRONISE + ")"
                    return self.json(503, {"erreur": msg})
                return self.json(200, {"ok": True, "taille": len(contenu)})
            if self.command == "DELETE":
                try:
                    fichier.unlink()
                except OSError:
                    return self.json(404, {"erreur": "absent"})
                return self.json(200, {"ok": True})
            return self.json(405, {"erreur": "méthode non autorisée"})
        return self.json(404, {"erreur": "inconnu"})

    def donnee(self, nom, absent_vide=False):
        # Fichier absent : 404, ou 204 (« pas encore créé ») si l'application le demande.
        try:
            contenu = (DONNEES / nom).read_bytes()
        except OSError:
            if absent_vide:
                return self.envoyer(204, b"", "text/plain; charset=utf-8", {"Cache-Control": "no-store"})
            return self.json(404, {"erreur": "absent"})
        type_ = "text/plain; charset=utf-8" if nom.endswith(".log") else "application/json; charset=utf-8"
        return self.envoyer(200, contenu, type_, {"Cache-Control": "no-store"})

    def statique(self, chemin):
        if chemin == "/":
            chemin = "/index.html"
        if any(p.startswith(".") for p in chemin.split("/")):
            return self.json(403, {"erreur": "accès interdit"})
        fichier = (RACINE / chemin.lstrip("/")).resolve()
        if RACINE not in fichier.parents:
            return self.json(403, {"erreur": "accès interdit"})
        if not fichier.is_file():
            return self.json(404, {"erreur": "introuvable"})
        type_ = TYPES.get(fichier.suffix.lower(), "application/octet-stream")
        taille = fichier.stat().st_size
        plage = re.match(r"^bytes=(\d*)-(\d*)$", (self.headers.get("Range") or "").strip())
        debut, fin, code, extra = 0, taille - 1, 200, {"Accept-Ranges": "bytes"}
        if self.headers.get("Range") and plage and taille > 0:
            debut = max(0, taille - int(plage.group(2) or 0)) if plage.group(1) == "" else int(plage.group(1))
            fin = int(plage.group(2)) if plage.group(1) != "" and plage.group(2) != "" else taille - 1
            fin = min(fin, taille - 1, debut + MORCEAU_MAX - 1)
            if debut > fin or debut >= taille:
                return self.envoyer(416, b"", type_, {"Content-Range": "bytes */%d" % taille})
            code = 206
            extra["Content-Range"] = "bytes %d-%d/%d" % (debut, fin, taille)
        return self.envoyer_fichier(code, fichier, debut, fin, type_, extra)

    def envoyer_fichier(self, code, fichier, debut, fin, type_, extra):
        """Envoi progressif (par blocs de 1 Mo) d'une portion de fichier."""
        longueur = max(0, fin - debut + 1)
        self.send_response(code)
        self.send_header("Content-Type", type_)
        self.send_header("Content-Security-Policy", politique())
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-cache")
        for k, v in extra.items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(longueur))
        self.end_headers()
        if self.command == "HEAD":
            return
        with open(fichier, "rb") as f:
            f.seek(debut)
            reste = longueur
            while reste > 0:
                bloc = f.read(min(1024 * 1024, reste))
                if not bloc:
                    break
                self.wfile.write(bloc)
                reste -= len(bloc)


def main():
    try:
        serveur = ThreadingHTTPServer(("127.0.0.1", PORT), Gestionnaire)
    except OSError:
        print("Le port %d est déjà utilisé. Le kit est peut-être déjà ouvert : http://localhost:%d/" % (PORT, PORT))
        sys.exit(2)
    print("Kit « Analyse des observations » %s — http://localhost:%d/" % (VERSION, PORT))
    print("Données de l'utilisateur : %s" % DONNEES)
    print("Laissez cette fenêtre ouverte pendant l'utilisation (Ctrl+C pour arrêter).")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
