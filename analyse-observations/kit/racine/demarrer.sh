#!/bin/sh
# Démarrage du kit « Analyse des observations » (Linux) — double-cliquez (« Exécuter ») ou lancez ./demarrer.sh
cd "$(dirname "$0")" || exit 1
# Lanceur placé à la racine du kit ou dans son sous-dossier « autres-outils ».
[ -f application/index.html ] || cd .. || exit 1
exec sh "./application/kit/demarrer-unix.sh"
