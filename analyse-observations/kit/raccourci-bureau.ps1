<#
  Campus IAlès — Raccourci « Observ’IA » sur le Bureau (Windows).
  Le raccourci lance demarrer.bat du kit qui contient ce script.
    -Etat      : indique seulement si le raccourci existe et vers quel kit il pointe (JSON).
    -Auto      : appelé au démarrage du kit. Crée le raccourci s'il manque (y compris s'il a été effacé)
                 et, s'il existe, le fait pointer vers ce kit (après une mise à jour).
    (aucun)    : crée ou recrée le raccourci (bouton de l'application).
  Écrit une ligne JSON sur la sortie : { ok, existe, chemin, cible, a_jour, message }.
#>
param([switch]$Etat, [switch]$Auto, [string]$Kit = "")

$ErrorActionPreference = "Stop"
if (-not $Kit) { $Kit = Join-Path $PSScriptRoot "..\.." }
$Kit = [IO.Path]::GetFullPath($Kit).TrimEnd('\')
$Demarrer = Join-Path $Kit "demarrer.bat"
$Nom = "Observ'IA.lnk"
$Drapeau = Join-Path $Kit "donnees\raccourci-bureau.txt"

function Sortie($o) { [Console]::OutputEncoding = [Text.Encoding]::UTF8; Write-Output (ConvertTo-Json -InputObject $o -Compress) }

try {
  $Bureau = if ($env:KIT_BUREAU_ESSAI) { $env:KIT_BUREAU_ESSAI } else { [Environment]::GetFolderPath("Desktop") }  # variable : essais automatisés
  if (-not $Bureau) { throw "dossier Bureau introuvable" }
  $Lnk = Join-Path $Bureau $Nom
  $sh = New-Object -ComObject WScript.Shell
  $cible = $null
  if (Test-Path -LiteralPath $Lnk) { $cible = $sh.CreateShortcut($Lnk).TargetPath }
  $aJour = $cible -and ([IO.Path]::GetFullPath($cible) -ieq [IO.Path]::GetFullPath($Demarrer))

  if ($Etat) { Sortie @{ ok = $true; existe = [bool]$cible; chemin = $Lnk; cible = $cible; a_jour = [bool]$aJour }; exit 0 }
  if (-not (Test-Path -LiteralPath $Demarrer)) { throw "demarrer.bat introuvable dans $Kit" }
  if ($Auto) {
    if ($aJour) { Sortie @{ ok = $true; existe = $true; chemin = $Lnk; cible = $cible; a_jour = $true; message = "déjà à jour" }; exit 0 }
  }
  # Ancienne icône (avant le nom Observ'IA) : retirée si elle ouvre un kit Campus IAlès.
  $Ancien = Join-Path $Bureau "Analyse des observations — IAlès.lnk"
  if (Test-Path -LiteralPath $Ancien) {
    try { $c = $sh.CreateShortcut($Ancien).TargetPath; if ($c -match 'kit-campus-iales' -or $c -match 'demarrer\.bat$') { Remove-Item -LiteralPath $Ancien -Force } } catch { }
  }
  $s = $sh.CreateShortcut($Lnk)
  $s.TargetPath = $Demarrer
  $s.WorkingDirectory = $Kit
  $s.Description = "Ouvrir l’application Observ’IA du Campus IAlès (poste du commissaire enquêteur, 100 % local)"
  $ico = Join-Path $Kit "application\assets\iales.ico"
  $s.IconLocation = if (Test-Path -LiteralPath $ico) { "$ico,0" } else { "$env:SystemRoot\System32\shell32.dll,13" }
  $s.WindowStyle = 7
  $s.Save()
  try { New-Item -ItemType Directory -Force -Path (Split-Path $Drapeau) | Out-Null; Set-Content -LiteralPath $Drapeau -Value ("Raccourci créé le " + (Get-Date -Format "yyyy-MM-dd HH:mm") + " : " + $Lnk) -Encoding UTF8 } catch { }
  Sortie @{ ok = $true; existe = $true; chemin = $Lnk; cible = $Demarrer; a_jour = $true; message = $(if ($cible) { "raccourci mis à jour" } else { "raccourci créé" }) }
  exit 0
} catch {
  Sortie @{ ok = $false; existe = $false; message = $_.Exception.Message }
  exit 1
}
