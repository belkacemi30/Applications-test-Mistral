@echo off
rem Campus IAlès — Met le kit à jour depuis le site officiel (Internet nécessaire).
rem Depuis la version 3.5.0 : la nouvelle version est installée dans un NOUVEAU dossier
rem « kit-campus-iales-v<version> », à côté de l'ancien, qui n'est pas supprimé.
rem Vos données y sont copiées et l'IA intégrée (outils-integres) y est déplacée.
chcp 65001 >nul
title Campus IAlès - Mise à jour du kit
rem Ce fichier peut se trouver à la racine du kit ou dans son sous-dossier « autres-outils ».
set "KIT=%~dp0"
if not exist "%KIT%application\index.html" set "KIT=%~dp0..\"
rem Le script est copié dans le dossier temporaire : il ne dépend pas du dossier en cours de mise à jour.
copy /y "%KIT%application\kit\mettre-a-jour.ps1" "%TEMP%\campus-iales-mise-a-jour.ps1" >nul || (echo Fichier application\kit\mettre-a-jour.ps1 introuvable. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\campus-iales-mise-a-jour.ps1" -Kit "%KIT%." & exit /b
