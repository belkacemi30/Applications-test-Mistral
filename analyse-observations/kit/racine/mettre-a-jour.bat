@echo off
rem Campus IAlès — Met le kit à jour depuis le site officiel (Internet nécessaire).
rem Seuls les fichiers modifiés sont téléchargés et chacun est contrôlé (SHA-256).
rem Le dossier « donnees » (votre travail) et « outils-integres » (IA, modèles) ne sont jamais modifiés.
chcp 65001 >nul
title Campus IAlès - Mise à jour du kit
set "KIT=%~dp0"
rem Le script est copié dans le dossier temporaire : il peut ainsi remplacer le dossier « application ».
copy /y "%KIT%application\kit\mettre-a-jour.ps1" "%TEMP%\campus-iales-mise-a-jour.ps1" >nul || (echo Fichier application\kit\mettre-a-jour.ps1 introuvable. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\campus-iales-mise-a-jour.ps1" -Kit "%KIT%." & exit /b
