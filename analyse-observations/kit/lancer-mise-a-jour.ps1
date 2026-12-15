<#
  Campus IAlès — Lance la mise à jour du kit depuis l'application (bouton « Installer la mise à jour »).
  Copie mettre-a-jour.ps1 dans le dossier temporaire (il ne dépend pas du dossier mis à jour) et l'ouvre dans
  une fenêtre visible « Mise à jour du kit », en mode automatique : le kit est arrêté, la nouvelle version est
  préparée dans un nouveau dossier, puis démarrée ; l'application ouverte dans le navigateur se recharge seule.
#>
$ErrorActionPreference = "Stop"
$Kit = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\..")).TrimEnd('\')
$Script = Join-Path $env:TEMP "campus-iales-mise-a-jour.ps1"
Copy-Item -LiteralPath (Join-Path $PSScriptRoot "mettre-a-jour.ps1") -Destination $Script -Force
$Arguments = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$Script`"", "-Kit", "`"$Kit\.`"", "-DepuisApplication")
if ($env:KIT_URL_MAJ_ESSAI) { $Arguments += @("-Base", "`"$env:KIT_URL_MAJ_ESSAI`"") }  # variable : essais automatisés
Start-Process -FilePath "powershell.exe" -WindowStyle Normal -ArgumentList $Arguments
Write-Output '{"ok":true}'
