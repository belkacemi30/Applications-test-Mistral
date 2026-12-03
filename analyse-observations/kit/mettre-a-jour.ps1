<#
  Campus IAlès — Mise à jour du kit « Analyse des observations ».
  Lancé par mettre-a-jour.bat (copié dans %TEMP% pour ne pas se remplacer lui-même).

  1. Lit le manifeste publié (version, nouveautés, liste des fichiers avec leur somme SHA-256).
  2. Si une version plus récente existe et que l'utilisateur confirme : arrête le kit,
     télécharge uniquement les fichiers modifiés, contrôle chaque somme SHA-256.
  3. Remplace le dossier « application » et les fichiers de la racine ; en cas d'échec,
     l'ancienne version est remise en place. Les dossiers « donnees » et « outils-integres »
     (IA intégrée, modèles, Node.js, Python) ne sont jamais modifiés.
#>
param(
  [Parameter(Mandatory = $true)][string]$Kit,
  [string]$Base = "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/",
  [switch]$Oui
)

$ErrorActionPreference = "Stop"
$Kit = [IO.Path]::GetFullPath($Kit.TrimEnd('\', '"') + "\")
if (-not $Base.EndsWith("/")) { $Base += "/" }
$Racines = @("demarrer.bat", "arreter.bat", "verifier-integrite.bat", "mettre-a-jour.bat", "LISEZMOI.txt", "CHANGELOG.md", "VERSION")

function Titre($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Fin($code) {
  if (-not $Oui) { Write-Host ""; Read-Host "Appuyez sur Entrée pour fermer" | Out-Null }
  exit $code
}
function Hash($chemin) { (Get-FileHash -Algorithm SHA256 -LiteralPath $chemin).Hash.ToLowerInvariant() }

Titre "Mise à jour du kit Campus IAlès"
if (-not (Test-Path -LiteralPath (Join-Path $Kit "application\index.html"))) {
  Write-Host "Dossier de kit introuvable : $Kit" -ForegroundColor Red
  Fin 2
}
$locale = "0.0.0"
if (Test-Path -LiteralPath (Join-Path $Kit "VERSION")) { $locale = (Get-Content -LiteralPath (Join-Path $Kit "VERSION") -Raw).Trim() }
Write-Host "Version installée : $locale"

# ---------------------------------------------------------------- 1. manifeste
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch { }
$wc = New-Object Net.WebClient
try {
  $wc.Proxy = [Net.WebRequest]::GetSystemWebProxy()
  $wc.Proxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials
} catch { }
$wc.Headers.Add("Cache-Control", "no-cache")
try {
  $octets = $wc.DownloadData($Base + "manifeste.json?t=" + [DateTime]::UtcNow.Ticks)
  $manifeste = [Text.Encoding]::UTF8.GetString($octets) | ConvertFrom-Json
} catch {
  Write-Host "Impossible de joindre le site de mise à jour ($($_.Exception.Message))." -ForegroundColor Red
  Write-Host "Vérifiez la connexion Internet du poste, ou demandez le paquet de mise à jour au référent."
  Fin 3
}
if ("$($manifeste.version)" -notmatch '^\d+(\.\d+){1,3}$' -or -not $manifeste.fichiers) {
  Write-Host "Manifeste de mise à jour invalide : opération annulée." -ForegroundColor Red
  Fin 4
}
Write-Host "Dernière version publiée : $($manifeste.version) ($($manifeste.date))"
if ([version]$manifeste.version -le [version]$locale) {
  Write-Host "Votre kit est déjà à jour." -ForegroundColor Green
  Fin 0
}
if ($manifeste.nouveautes) {
  Titre "Nouveautés de la version $($manifeste.version)"
  Write-Host $manifeste.nouveautes
}

# Contrôle des chemins annoncés (aucune écriture hors du kit, aucun fichier inattendu à la racine).
$liste = @()
foreach ($f in $manifeste.fichiers) {
  $cible = "$($f.cible)"; $source = "$($f.source)"
  $ok = ($cible -notmatch '\.\.|^[\\/]|:') -and ($source -notmatch '\.\.|^[\\/]|:') -and ("$($f.sha256)" -match '^[0-9a-f]{64}$') -and
        (($cible -like "application/*") -or ($Racines -contains $cible))
  if (-not $ok) { Write-Host "Entrée refusée dans le manifeste : $cible" -ForegroundColor Red; Fin 4 }
  $liste += $f
}

if (-not $Oui) {
  Write-Host ""
  $r = Read-Host "Installer la version $($manifeste.version) maintenant ? Le kit sera arrêté pendant l'opération. (O/N)"
  if ($r -notmatch '^[oOyY]') { Write-Host "Mise à jour annulée."; Fin 0 }
}

# ---------------------------------------------------------------- 2. arrêt du kit
Titre "Arrêt du kit"
Get-CimInstance Win32_Process | Where-Object {
  $_.ProcessId -ne $PID -and (
    ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($Kit, [StringComparison]::OrdinalIgnoreCase)) -or
    ($_.Name -eq "powershell.exe" -and $_.CommandLine -like ("*" + $Kit + "application\kit\*")))
} | ForEach-Object {
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  Write-Host ("Arrêté : " + $_.Name)
}
Start-Sleep -Seconds 2

# ---------------------------------------------------------------- 3. téléchargement contrôlé
Titre "Téléchargement des fichiers modifiés"
$attente = Join-Path $Kit "mise-a-jour-en-cours"
if (Test-Path -LiteralPath $attente) { Remove-Item -LiteralPath $attente -Recurse -Force }
New-Item -ItemType Directory -Path $attente | Out-Null
$n = 0; $telecharges = 0; $octetsTotal = 0
try {
  foreach ($f in $liste) {
    $n++
    $dest = Join-Path $attente ($f.cible -replace '/', '\')
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    $actuel = Join-Path $Kit ($f.cible -replace '/', '\')
    if ((Test-Path -LiteralPath $actuel) -and (Hash $actuel) -eq $f.sha256) {
      Copy-Item -LiteralPath $actuel -Destination $dest
    } else {
      $url = $Base + ((($f.source -split '/') | ForEach-Object { [Uri]::EscapeDataString($_) }) -join '/')
      Write-Progress -Activity "Téléchargement" -Status $f.cible -PercentComplete ([int](100 * $n / $liste.Count))
      $wc.DownloadFile($url, $dest)
      if ((Hash $dest) -ne $f.sha256) { throw "somme SHA-256 incorrecte pour $($f.cible)" }
      $telecharges++; $octetsTotal += (Get-Item -LiteralPath $dest).Length
    }
    # Fichiers de commandes Windows : fins de ligne CRLF obligatoires.
    if ($dest.EndsWith(".bat")) {
      $texte = [IO.File]::ReadAllText($dest) -replace "`r?`n", "`r`n"
      [IO.File]::WriteAllText($dest, $texte, (New-Object Text.UTF8Encoding($false)))
    }
  }
  Write-Progress -Activity "Téléchargement" -Completed
} catch {
  Write-Host "Échec du téléchargement : $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Aucun fichier du kit n'a été modifié."
  Remove-Item -LiteralPath $attente -Recurse -Force -ErrorAction SilentlyContinue
  Fin 5
}
Write-Host ("{0} fichier(s) téléchargé(s) ({1:N1} Mo), {2} inchangé(s), toutes les sommes SHA-256 sont correctes." -f $telecharges, ($octetsTotal / 1MB), ($liste.Count - $telecharges)) -ForegroundColor Green

# ---------------------------------------------------------------- 4. remplacement
Titre "Installation"
$app = Join-Path $Kit "application"
$ancienne = Join-Path $Kit "application-ancienne"
if (Test-Path -LiteralPath $ancienne) { Remove-Item -LiteralPath $ancienne -Recurse -Force }
try {
  Move-Item -LiteralPath $app -Destination $ancienne
} catch {
  Write-Host "Le dossier « application » est utilisé par un programme (fenêtre du kit, explorateur…). Fermez-le puis relancez mettre-a-jour.bat." -ForegroundColor Red
  Remove-Item -LiteralPath $attente -Recurse -Force -ErrorAction SilentlyContinue
  Fin 6
}
$sauvegardeRacine = Join-Path $ancienne "_racine"
try {
  Move-Item -LiteralPath (Join-Path $attente "application") -Destination $app
  New-Item -ItemType Directory -Path $sauvegardeRacine | Out-Null
  foreach ($nom in $Racines) {
    $nouveau = Join-Path $attente $nom
    if (-not (Test-Path -LiteralPath $nouveau)) { continue }
    $existant = Join-Path $Kit $nom
    if (Test-Path -LiteralPath $existant) { Copy-Item -LiteralPath $existant -Destination $sauvegardeRacine }
    Copy-Item -LiteralPath $nouveau -Destination $existant -Force
  }
} catch {
  Write-Host "Échec de l'installation : $($_.Exception.Message). Retour à la version précédente…" -ForegroundColor Red
  if (Test-Path -LiteralPath $app) { Remove-Item -LiteralPath $app -Recurse -Force -ErrorAction SilentlyContinue }
  Move-Item -LiteralPath $ancienne -Destination $app
  $retour = Join-Path $app "_racine"
  if (Test-Path -LiteralPath $retour) {
    Get-ChildItem -LiteralPath $retour | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $Kit -Force }
    Remove-Item -LiteralPath $retour -Recurse -Force
  }
  Write-Host "La version $locale a été remise en place."
  Fin 7
}

# ---------------------------------------------------------------- 5. sommes de contrôle
$sommes = Join-Path $Kit "SOMMES-SHA256.txt"
if (Test-Path -LiteralPath $sommes) {
  $gardees = @(Get-Content -LiteralPath $sommes -Encoding UTF8 | Where-Object {
    $rel = if ($_ -match '^[0-9a-f]{64}  (.+)$') { $Matches[1] } else { $null }
    -not $rel -or -not ($rel -like "application/*" -or $Racines -contains $rel)
  })
  $nouvelles = foreach ($f in $liste) { (Hash (Join-Path $Kit ($f.cible -replace '/', '\'))) + "  " + $f.cible }
  $lignes = @($gardees | Where-Object { $_ -like "#*" }) + @(@($gardees | Where-Object { $_ -notlike "#*" }) + @($nouvelles) | Sort-Object { ($_ -split '  ', 2)[1] })
  [IO.File]::WriteAllText($sommes, (($lignes -join "`n") + "`n"), (New-Object Text.UTF8Encoding($false)))
}

Remove-Item -LiteralPath $ancienne -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $attente -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "✓ Le kit est passé de la version $locale à la version $($manifeste.version)." -ForegroundColor Green
Write-Host "  Vos données (dossier « donnees ») et l'IA intégrée n'ont pas été modifiées."
Write-Host "  Relancez le kit : double-cliquez sur demarrer.bat."
Fin 0
