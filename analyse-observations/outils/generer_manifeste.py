"""Génère manifeste.json : la liste des fichiers de la version publiée, utilisée par l'onglet
« Mise à jour » (comparaison de version) et par mettre-a-jour.bat (téléchargement contrôlé).

Les sommes SHA-256 sont calculées sur le contenu ENREGISTRÉ DANS GIT (index) après les conversions
de .gitattributes, c'est-à-dire exactement ce que GitHub Pages servira (vérifié le 03/12/2026) : à lancer après `git add`, juste avant le commit.

Usage : python outils/generer_manifeste.py
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import construire_kit as base  # noqa: E402

RACINE = base.RACINE
RACINE_KIT = ["demarrer.bat", "arreter.bat", "verifier-integrite.bat", "mettre-a-jour.bat", "LISEZMOI.txt"]


def contenu_git(rel):
    """Contenu tel que GitHub Pages le servira : fichier indexé par git, avec les seules conversions
    imposées par .gitattributes (CRLF pour .bat et .ps1), indépendamment du réglage core.autocrlf du poste."""
    r = subprocess.run(["git", "-c", "core.autocrlf=false", "-c", "core.eol=lf", "cat-file", "--filters", ":./" + rel],
                       cwd=RACINE, capture_output=True)
    if r.returncode != 0:
        sys.exit(f"✗ {rel} n'est pas indexé par git : faites `git add` avant de générer le manifeste.")
    return r.stdout


def nouveautes():
    texte = (RACINE / "CHANGELOG.md").read_text(encoding="utf-8")
    m = re.search(r"^## " + re.escape(base.VERSION) + r" .*?$\n(.*?)(?=^## |\Z)", texte, re.S | re.M)
    return m.group(1).strip() if m else ""


def generer():
    base.verifier_version()
    if base.erreurs:
        sys.exit("✗ " + "\n✗ ".join(base.erreurs))
    fichiers = []
    sources = [(f"kit/racine/{n}", n) for n in RACINE_KIT] + [("CHANGELOG.md", "CHANGELOG.md"), ("VERSION", "VERSION")]
    sources += [(f.relative_to(RACINE).as_posix(), cible) for f, cible in base.fichiers_application()]
    for source, cible in sources:
        donnees = contenu_git(source)
        fichiers.append({"source": source, "cible": cible, "sha256": hashlib.sha256(donnees).hexdigest(), "taille": len(donnees)})
    date = re.search(r'date:\s*"([^"]+)"', (RACINE / "js/version.js").read_text(encoding="utf-8")).group(1)
    manifeste = {
        "application": "Kit « Analyse des observations » — Campus IAlès",
        "version": base.VERSION,
        "date": date,
        "nouveautes": nouveautes(),
        "base": "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/",
        "fichiers": fichiers,
    }
    (RACINE / "manifeste.json").write_text(json.dumps(manifeste, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    taille = sum(f["taille"] for f in fichiers) / 1e6
    print(f"✓ manifeste.json : version {base.VERSION}, {len(fichiers)} fichiers ({taille:.1f} Mo)")


if __name__ == "__main__":
    generer()
