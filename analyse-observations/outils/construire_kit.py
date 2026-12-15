#!/usr/bin/env python3
"""Construit le kit distribuable « Analyse des observations ».

Usage : python3 outils/construire_kit.py [--sortie DOSSIER]
Produit : dist/kit-analyse-observations-v<VERSION>.zip et son fichier .sha256

Étapes :
  1. vérifie la cohérence de version (VERSION, js/version.js, CHANGELOG.md) ;
  2. génère les guides HTML autonomes et imprimables (docs/*.html, HTML statique sans script) ;
  3. assemble l'arborescence : demarrer.bat, arreter.bat, LISEZMOI.txt, CHANGELOG.md, VERSION, autres-outils/, application/, donnees/ ;
  4. contrôles bloquants : aucune ressource distante chargée par l'application, aucune donnée
     nominative (courriels / téléphones hors plages fictives), scripts PowerShell en UTF-8 avec BOM ;
  5. crée l'archive ZIP (droits d'exécution pour les scripts Unix) et sa somme SHA-256.
"""
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

RACINE = Path(__file__).resolve().parent.parent
VERSION = (RACINE / "VERSION").read_text(encoding="utf-8").strip()
SORTIE = Path(sys.argv[sys.argv.index("--sortie") + 1]) if "--sortie" in sys.argv else RACINE.parent / "dist"
NOM = f"kit-campus-iales-v{VERSION}-application"  # paquet léger : application seule (mise à jour)

# Fichiers et dossiers de l'application livrés dans application/
APPLICATION = ["index.html", "styles.css", "styles-kit.css", "charte-iales.css", "app.js", "VERSION", "CHANGELOG.md", "assets", "js", "registre", "exemples", "kit", "docs"]
# kit/racine est inclus dans application/ : la mise à jour (3.5.0+) y prend les fichiers de la racine du nouveau dossier.
EXCLUS = {"docs/PROMPT_KIT_COMPLETE.md"}
GUIDES = ["GUIDE_INSTALLATION", "GUIDE_USAGE_ANONYMISATION", "GRILLE_MODELES", "RAPPORT_ANONYMISATION"]
# Domaines d'IA externe : n'apparaissent que dans le code d'appel optionnel (Exigence G), jamais chargés au démarrage.
DOMAINES_IA_EXTERNE = {"api.mistral.ai", "api.openai.com", "api.anthropic.com"}

erreurs = []


# ------------------------------------------------------------------ 1. version
def verifier_version():
    v_js = re.search(r'numero:\s*"([^"]+)"', (RACINE / "js/version.js").read_text(encoding="utf-8")).group(1)
    if v_js != VERSION:
        erreurs.append(f"js/version.js ({v_js}) ≠ VERSION ({VERSION})")
    if f"## {VERSION} " not in (RACINE / "CHANGELOG.md").read_text(encoding="utf-8"):
        erreurs.append(f"CHANGELOG.md ne décrit pas la version {VERSION}")


# ------------------------------------------------------------------ 2. guides HTML statiques
from guides_html import generer_guides  # noqa: E402  guides HTML autonomes (charte Campus IAlès)


# ------------------------------------------------------------------ 3. assemblage
def fichiers_application():
    for element in APPLICATION:
        p = RACINE / element
        candidats = [p] if p.is_file() else sorted(x for x in p.rglob("*") if x.is_file())
        for f in candidats:
            rel = f.relative_to(RACINE).as_posix()
            if any(rel == e or rel.startswith(e + "/") for e in EXCLUS) or "/." in "/" + rel or rel.endswith((".tmp", ".pyc")):
                continue
            yield f, "application/" + rel


# ------------------------------------------------------------------ 4. contrôles
RE_RESSOURCE_DISTANTE = [
    re.compile(r"""<(?:script|link|img|iframe|source|track|video|audio)[^>]+(?:src|href)\s*=\s*["']\s*(?:https?:)?//""", re.I),
    re.compile(r"""@import\s+(?:url\()?["']?\s*(?:https?:)?//""", re.I),
    re.compile(r"""url\(\s*["']?\s*(?:https?:)?//""", re.I),
]
RE_URL = re.compile(r"""["'`](https?://[^"'`\s]+)""")
RE_COURRIEL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
RE_TEL = re.compile(r"(?<!\d)(?:(?:\+|00)33[\s.-]?[1-9]|0[1-9])(?:[\s.-]?\d{2}){4}(?!\d)")


# Manifeste de mise à jour publié avec le site (seule URL externe lue par le kit lui-même).
URL_MISE_A_JOUR = "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/manifeste.json"
# Sites de consultation juridique : simples liens ouverts par un clic du commissaire enquêteur
# (onglet « Questions juridiques »), jamais lus par le kit (la politique de sécurité l'interdit).
LIENS_CONSULTATION = {
    "js/juridique.js": ("www.legifrance.gouv.fr", "eur-lex.europa.eu", "www.cada.fr"),
    "js/territoire.js": ("cartes.gouv.fr", "www.geoportail-urbanisme.gouv.fr", "www.projets-environnement.gouv.fr", "www.mrae.developpement-durable.gouv.fr", "www.georisques.gouv.fr", "www.cadastre.gouv.fr", "www.data.gouv.fr"),
}


def controler(fichiers):
    for source, cible in fichiers:
        if source.suffix not in (".html", ".css", ".js", ".csv", ".json", ".md", ".txt", ".vtt"):
            continue
        texte = source.read_text(encoding="utf-8", errors="replace")
        rel = source.relative_to(RACINE).as_posix()
        if source.suffix in (".html", ".css", ".js") and not rel.startswith("docs/"):
            for motif in RE_RESSOURCE_DISTANTE:
                if motif.search(texte):
                    erreurs.append(f"ressource distante chargée dans {rel}")
        if source.suffix == ".js" and rel != "kit/serveur.js":
            for url in RE_URL.findall(texte):
                hote = re.sub(r"^https?://([^/:]+).*$", r"\1", url)
                if hote in ("localhost", "127.0.0.1") or hote in DOMAINES_IA_EXTERNE or url.startswith(URL_MISE_A_JOUR) or hote.endswith(("openxmlformats.org", "w3.org", "purl.org", "schemas.microsoft.com")):  # espaces de noms XML (jamais consultés)
                    continue
                if hote in LIENS_CONSULTATION.get(rel, ()):
                    continue
                if "/library/" in url or rel == "js/markdown.js":
                    continue
                erreurs.append(f"URL externe inattendue dans {rel} : {url}")
        # Données nominatives : seuls les domaines réservés (RFC 2606) et numéros de fiction ARCEP sont admis.
        for c in RE_COURRIEL.findall(texte):
            if not re.search(r"@(example\.(org|com|net)|exemple\.invalid)$", c, re.I) and not c.startswith("noreply@"):
                erreurs.append(f"adresse courriel réelle possible dans {rel} : {c[:3]}…")
        for t in RE_TEL.findall(texte):
            chiffres = re.sub(r"\D", "", t)
            if not re.match(r"^(33)?0?(19900|63998)", chiffres):
                erreurs.append(f"numéro de téléphone possible dans {rel} : {t[:4]}…")
        if source.suffix == ".ps1" or rel.endswith(".ps1"):
            pass
    for source, _ in fichiers:
        if source.suffix == ".ps1" and not source.read_bytes().startswith(b"\xef\xbb\xbf"):
            erreurs.append(f"{source.name} doit être en UTF-8 avec BOM (PowerShell 5.1)")


# ------------------------------------------------------------------ 5. archive
def construire():
    verifier_version()
    generer_guides()
    fichiers = list(fichiers_application())
    # Racine simplifiée : deux raccourcis visibles (démarrer, arrêter) ; les autres outils dans « autres-outils ».
    racine_kit = [(RACINE / "kit/racine" / n, n) for n in ("demarrer.bat", "arreter.bat", "LISEZMOI.txt")]
    racine_kit += [(RACINE / "kit/racine" / n, "autres-outils/" + n) for n in ("mettre-a-jour.bat", "demarrer.command", "demarrer.sh")]
    racine_kit += [(RACINE / "CHANGELOG.md", "CHANGELOG.md"), (RACINE / "VERSION", "VERSION")]
    tout = racine_kit + fichiers
    controler(tout)
    if erreurs:
        print("✗ Construction refusée :")
        for e in erreurs:
            print("  - " + e)
        sys.exit(1)
    SORTIE.mkdir(parents=True, exist_ok=True)
    archive = SORTIE / f"{NOM}.zip"
    executables = (".sh", ".command")
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for source, cible in sorted(tout, key=lambda x: x[1]):
            info = zipfile.ZipInfo(f"{NOM}/{cible}", date_time=(2026, 11, 15, 12, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = ((0o100755 if cible.endswith(executables) else 0o100644) << 16)
            z.writestr(info, source.read_bytes())
        dossier = zipfile.ZipInfo(f"{NOM}/donnees/", date_time=(2026, 11, 15, 12, 0, 0))
        dossier.external_attr = (0o40755 << 16) | 0x10
        z.writestr(dossier, b"")
        info = zipfile.ZipInfo(f"{NOM}/donnees/A_PROPOS.txt", date_time=(2026, 11, 15, 12, 0, 0))
        info.external_attr = 0o100644 << 16
        z.writestr(info, ("Ce dossier contient VOS données (dossier de travail, journal, analyses, tableau de correspondance chiffré, "
                          "diagnostic). Il est conservé lors des mises à jour. Il peut contenir des données personnelles : "
                          "ne le partagez pas et purgez-le à la clôture du dossier.\r\n").encode("utf-8"))
    empreinte = hashlib.sha256(archive.read_bytes()).hexdigest()
    (SORTIE / f"{NOM}.zip.sha256").write_text(f"{empreinte}  {archive.name}\n", encoding="utf-8")
    taille = archive.stat().st_size / 1024 / 1024
    print(f"✓ {archive} ({taille:.1f} Mo, {len(tout) + 2} entrées)")
    print(f"✓ SHA-256 : {empreinte}")
    print("✓ Contrôles : aucune ressource distante, aucune donnée nominative, scripts PowerShell en UTF-8 avec BOM")


if __name__ == "__main__":
    construire()
