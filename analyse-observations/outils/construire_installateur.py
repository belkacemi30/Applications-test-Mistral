#!/usr/bin/env python3
"""Construit l'installateur Windows du kit : un seul fichier « Installer-Kit-Campus-IAles-<VERSION>.exe ».

Usage : python outils/construire_installateur.py [--sortie DOSSIER]

1. construit le paquet léger de l'application (outils/construire_kit.py) et le décompresse ;
2. vérifie que la fenêtre d'installation télécharge les mêmes logiciels, aux mêmes sommes SHA-256,
   que le kit complet (outils/construire_kit_complet.py) ;
3. compile installateur/kit-campus-iales.iss avec Inno Setup 6 (ISCC.exe) ;
4. écrit la somme SHA-256 de l'installateur.

L'installateur contient l'application (quelques dizaines de Mo). Le reste (Ollama, modèle d'IA, transcription)
est téléchargé pendant l'installation, depuis les sites officiels, et contrôlé par somme SHA-256.
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "outils"))
import construire_kit_complet as complet  # noqa: E402

VERSION = (RACINE / "VERSION").read_text(encoding="utf-8").strip()
SORTIE = Path(sys.argv[sys.argv.index("--sortie") + 1]) if "--sortie" in sys.argv else RACINE.parent / "dist"
# Dossier court : Inno Setup refuse les chemins de plus de 260 caractères (icône de l'installateur).
PREPA = Path(tempfile.gettempdir()) / "kit-iales-installateur"


def iscc():
    for d in (Path(os.environ.get("LOCALAPPDATA", "")) / "Programs/Inno Setup 6",
              Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)")) / "Inno Setup 6",
              Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Inno Setup 6"):
        if (d / "ISCC.exe").exists():
            return d / "ISCC.exe"
    sys.exit("✗ Inno Setup 6 introuvable (ISCC.exe) : installez-le depuis https://jrsoftware.org/isinfo.php")


def construire():
    fenetre = (RACINE / "installateur/fenetre-installation.ps1").read_text(encoding="utf-8-sig")
    for nom, l in complet.LOGICIELS.items():
        if l["url"] not in fenetre or l["sha256"] not in fenetre:
            sys.exit(f"✗ installateur/fenetre-installation.ps1 : adresse ou somme SHA-256 de {nom} différente de construire_kit_complet.py")
    for f in ("fenetre-installation.ps1", "desinstaller.ps1"):
        if not (RACINE / "installateur" / f).read_bytes().startswith(b"\xef\xbb\xbf"):
            sys.exit(f"✗ installateur/{f} doit être en UTF-8 avec BOM (Windows PowerShell 5.1)")

    subprocess.run([sys.executable, str(RACINE / "outils/construire_kit.py"), "--sortie", str(SORTIE)], check=True)
    nom = f"kit-campus-iales-v{VERSION}"
    if PREPA.exists():
        shutil.rmtree(PREPA)
    PREPA.mkdir(parents=True)
    with zipfile.ZipFile(SORTIE / f"{nom}-application.zip") as z:
        z.extractall(PREPA)
    (PREPA / f"{nom}-application").rename(PREPA / nom)
    print(f"✓ Kit préparé : {PREPA / nom}")

    commande = [str(iscc()), "/Qp", f"/DKitVersion={VERSION}", f"/DPrepa={PREPA}", f"/DSortie={SORTIE}",
                str(RACINE / "installateur/kit-campus-iales.iss")]
    subprocess.run(commande, check=True)
    exe = SORTIE / f"Installer-Kit-Campus-IAles-{VERSION}.exe"
    empreinte = hashlib.sha256(exe.read_bytes()).hexdigest()
    (SORTIE / f"{exe.name}.sha256").write_text(f"{empreinte}  {exe.name}\n", encoding="utf-8")
    shutil.rmtree(PREPA)
    print(f"✓ {exe} ({exe.stat().st_size / 1024 / 1024:.1f} Mo)")
    print(f"✓ SHA-256 : {empreinte}")


if __name__ == "__main__":
    construire()
