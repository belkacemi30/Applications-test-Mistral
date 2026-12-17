<#
  Campus IAlès — Mise à jour du kit Observ’IA.
  Lancé par mettre-a-jour.bat (copié dans %TEMP% pour ne pas dépendre du dossier en cours de mise à jour).

  Depuis la version 3.5.0, la mise à jour N'ÉCRASE PLUS l'ancienne version : elle crée, à côté d'elle,
  un nouveau dossier « kit-campus-iales-v<version> ».
  1. Lit le manifeste publié (version, nouveautés, liste des fichiers avec leur somme SHA-256).
  2. Si une version plus récente existe et que l'utilisateur confirme : arrête le kit, prépare le nouveau
     dossier (fichiers identiques recopiés depuis l'ancien kit, fichiers modifiés téléchargés et contrôlés).
  3. Copie le dossier « donnees » (vos données ; l'original reste dans l'ancien dossier) et DÉPLACE le
     dossier « outils-integres » (IA intégrée, modèles, Node.js, Python : plusieurs Go, déplacement
     instantané sur le même disque). Option -CopierOutils : copie au lieu de déplacer (plus long, double l'espace).
  4. L'ancien dossier n'est pas supprimé : vous le supprimerez vous-même après avoir vérifié la nouvelle version.
  En cas d'échec, rien n'est perdu : le dossier en préparation est retiré et « outils-integres » remis en place.
#>
param(
  [Parameter(Mandatory = $true)][string]$Kit,
  [string]$Base = "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/",
  [switch]$Oui,
  [switch]$CopierOutils,
  # Lancé par le bouton « Installer la mise à jour » de l'application : sans question, puis démarrage
  # de la nouvelle version (l'application ouverte dans le navigateur se recharge seule).
  [switch]$DepuisApplication
)
# Lancé depuis PowerShell 7, Windows PowerShell 5.1 hériterait de ses modules (incompatibles) : on ne garde que ceux de Windows PowerShell.
if ($PSVersionTable.PSVersion.Major -le 5 -and $env:PSModulePath) { $env:PSModulePath = (($env:PSModulePath -split ";") | Where-Object { $_ -match "WindowsPowerShell" }) -join ";" }
if ($DepuisApplication) { $Oui = $true }

$ErrorActionPreference = "Stop"
$Kit = [IO.Path]::GetFullPath($Kit.TrimEnd('\', '"') + "\")
if (-not $Base.EndsWith("/")) { $Base += "/" }
# Fichiers de racine acceptés dans le manifeste (liste inchangée : compatibilité avec les anciennes versions).
$Racines = @("demarrer.bat", "arreter.bat", "verifier-integrite.bat", "mettre-a-jour.bat", "LISEZMOI.txt", "CHANGELOG.md", "VERSION")
# Nouvelle racine simplifiée : deux raccourcis visibles, les autres outils dans « autres-outils ».
$Visibles = @("demarrer.bat", "arreter.bat", "LISEZMOI.txt")
$AutresOutils = @("mettre-a-jour.bat", "verifier-integrite.bat")

function Titre($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Cyan }
function Fin($code) {
  if ($DepuisApplication) {
    # En cas de problème, la fenêtre reste ouverte pour que le message puisse être lu.
    if ($code -ne 0) { Write-Host ""; Read-Host "Appuyez sur Entrée pour fermer" | Out-Null }
    else { Start-Sleep -Seconds 6 }
  } elseif (-not $Oui) { Write-Host ""; Read-Host "Appuyez sur Entrée pour fermer" | Out-Null }
  exit $code
}
function Hash($chemin) { $s = [IO.File]::OpenRead($chemin); try { $a = [Security.Cryptography.SHA256]::Create(); -join ($a.ComputeHash($s) | ForEach-Object { $_.ToString("x2") }) } finally { $s.Dispose() } }
function TailleDossier($d) {
  if (-not (Test-Path -LiteralPath $d)) { return 0 }
  $s = (Get-ChildItem -LiteralPath $d -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
  if ($s) { return [long]$s } else { return 0 }
}
function EnMo($o) { "{0:N0} Mo" -f ($o / 1MB) }

Titre "Mise à jour du kit Campus IAlès"
if (-not (Test-Path -LiteralPath (Join-Path $Kit "application\index.html"))) {
  Write-Host "Dossier de kit introuvable : $Kit" -ForegroundColor Red
  Fin 2
}
$locale = "0.0.0"
if (Test-Path -LiteralPath (Join-Path $Kit "VERSION")) { $locale = (Get-Content -LiteralPath (Join-Path $Kit "VERSION") -Raw).Trim() }
Write-Host "Version installée : $locale ($Kit)"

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
  if ($DepuisApplication) { $env:KIT_SANS_NAVIGATEUR = "1"; Start-Process -FilePath (Join-Path $Kit "demarrer.bat") -WorkingDirectory $Kit }
  Fin 0
}
if ($manifeste.nouveautes) {
  Titre "Nouveautés de la version $($manifeste.version)"
  Write-Host $manifeste.nouveautes
}

# Contrôle des chemins annoncés (aucune écriture hors du nouveau dossier, aucun fichier inattendu à la racine).
$liste = @()
foreach ($f in $manifeste.fichiers) {
  $cible = "$($f.cible)"; $source = "$($f.source)"
  $ok = ($cible -notmatch '\.\.|^[\\/]|:') -and ($source -notmatch '\.\.|^[\\/]|:') -and ("$($f.sha256)" -match '^[0-9a-f]{64}$') -and
        (($cible -like "application/*") -or ($Racines -contains $cible))
  if (-not $ok) { Write-Host "Entrée refusée dans le manifeste : $cible" -ForegroundColor Red; Fin 4 }
  $liste += $f
}

# ---------------------------------------------------------------- 2. nouveau dossier
$Parent = Split-Path -Parent $Kit.TrimEnd('\')
$NomNouveau = "kit-campus-iales-v" + $manifeste.version
$Nouveau = Join-Path $Parent $NomNouveau
$Prepa = $Nouveau + ".preparation"
if (Test-Path -LiteralPath $Nouveau) {
  Write-Host "Le dossier « $Nouveau » existe déjà : la version $($manifeste.version) semble déjà installée." -ForegroundColor Yellow
  Write-Host "Lancez-la depuis ce dossier, ou renommez-le / supprimez-le avant de relancer la mise à jour."
  Fin 8
}
$Outils = Join-Path $Kit "outils-integres"
$Donnees = Join-Path $Kit "donnees"
$aOutils = Test-Path -LiteralPath $Outils
$besoin = [long](($liste | Measure-Object -Property taille -Sum).Sum) + (TailleDossier $Donnees) + 50MB
if ($aOutils -and $CopierOutils) { Write-Host "Mesure du dossier outils-integres…"; $besoin += TailleDossier $Outils }
$libre = $null
try { $libre = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Parent))).AvailableFreeSpace } catch { }

Titre "Ce qui va se passer"
Write-Host "  Nouveau dossier    : $Nouveau"
Write-Host "  Ancienne version   : $Kit"
Write-Host "                       conservée telle quelle : vous la supprimerez vous-même après vérification."
Write-Host "  Vos données        : COPIÉES de l'ancien dossier vers le nouveau (l'original reste en place)."
if ($aOutils) {
  if ($CopierOutils) { Write-Host "  IA intégrée        : COPIÉE dans le nouveau dossier (peut être long : plusieurs Go)." }
  else { Write-Host "  IA intégrée        : DÉPLACÉE dans le nouveau dossier (instantané) ; l'ancienne version ne pourra plus utiliser l'IA intégrée." }
}
Write-Host ("  Espace nécessaire  : environ {0}{1}" -f (EnMo $besoin), $(if ($null -ne $libre) { " (disponible : " + (EnMo $libre) + ")" } else { "" }))
if ($null -ne $libre -and $libre -lt $besoin) {
  Write-Host "Espace disque insuffisant sur $([IO.Path]::GetPathRoot($Parent)) : libérez de la place puis relancez." -ForegroundColor Red
  Fin 9
}

if (-not $Oui) {
  Write-Host ""
  $r = Read-Host "Installer la version $($manifeste.version) dans ce nouveau dossier maintenant ? Le kit sera arrêté pendant l'opération. (O/N)"
  if ($r -notmatch '^[oOyY]') { Write-Host "Mise à jour annulée."; Fin 0 }
}

# ---------------------------------------------------------------- 3. arrêt du kit
Titre "Arrêt du kit"
Get-CimInstance Win32_Process | Where-Object {
  $_.ProcessId -ne $PID -and (
    ($_.ExecutablePath -and $_.ExecutablePath.StartsWith($Kit, [StringComparison]::OrdinalIgnoreCase)) -or
    ($_.Name -eq "powershell.exe" -and $_.CommandLine -like ("*" + $Kit + "application\kit\*")) -or
    # fenêtre noire du kit (demarrer.bat) : sinon elle resterait ouverte sur « Appuyez sur une touche »
    ($_.Name -eq "cmd.exe" -and $_.CommandLine -like ("*" + $Kit + "demarrer.bat*")))
} | ForEach-Object {
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  Write-Host ("Arrêté : " + $_.Name)
}
Start-Sleep -Seconds 2

# ---------------------------------------------------------------- 4. préparation (téléchargement contrôlé)
Titre "Préparation du nouveau dossier"
if (Test-Path -LiteralPath $Prepa) { Remove-Item -LiteralPath $Prepa -Recurse -Force }
New-Item -ItemType Directory -Path $Prepa | Out-Null
$n = 0; $telecharges = 0; $octetsTotal = 0
$outilsDeplaces = $false
try {
  foreach ($f in $liste) {
    $n++
    $dest = Join-Path $Prepa ($f.cible -replace '/', '\')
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
  Write-Host ("{0} fichier(s) téléchargé(s) ({1:N1} Mo), {2} repris de l'ancienne version ; toutes les sommes SHA-256 sont correctes." -f $telecharges, ($octetsTotal / 1MB), ($liste.Count - $telecharges)) -ForegroundColor Green

  # Racine simplifiée : deux raccourcis visibles, les autres outils dans « autres-outils ».
  $modeles = Join-Path $Prepa "application\kit\racine"
  $autres = Join-Path $Prepa "autres-outils"
  New-Item -ItemType Directory -Force -Path $autres | Out-Null
  foreach ($nom in ($Visibles + $AutresOutils)) {
    $source = Join-Path $modeles $nom
    if (-not (Test-Path -LiteralPath $source)) { $source = Join-Path $Prepa $nom }
    if (-not (Test-Path -LiteralPath $source)) { continue }
    $dest = if ($AutresOutils -contains $nom) { Join-Path $autres $nom } else { Join-Path $Prepa $nom }
    if ($source -ne $dest) { Copy-Item -LiteralPath $source -Destination $dest -Force }
    if ($dest.EndsWith(".bat")) {
      $texte = [IO.File]::ReadAllText($dest) -replace "`r?`n", "`r`n"
      [IO.File]::WriteAllText($dest, $texte, (New-Object Text.UTF8Encoding($false)))
    }
  }
  foreach ($nom in $AutresOutils) { Remove-Item -LiteralPath (Join-Path $Prepa $nom) -Force -ErrorAction SilentlyContinue }

  # Données : copie (l'original reste dans l'ancien dossier).
  Titre "Copie de vos données"
  $cibleDonnees = Join-Path $Prepa "donnees"
  New-Item -ItemType Directory -Force -Path $cibleDonnees | Out-Null
  if (Test-Path -LiteralPath $Donnees) {
    Get-ChildItem -LiteralPath $Donnees -Force | Where-Object { $_.Name -notmatch '\.tmp-\d+' } | ForEach-Object {
      Copy-Item -LiteralPath $_.FullName -Destination $cibleDonnees -Recurse -Force
    }
    Write-Host ("Données copiées ({0} élément(s))." -f @(Get-ChildItem -LiteralPath $cibleDonnees -Recurse -File -Force).Count) -ForegroundColor Green
  }

  # IA intégrée : déplacement (par défaut) ou copie.
  if ($aOutils) {
    Titre "IA intégrée (outils-integres)"
    $cibleOutils = Join-Path $Prepa "outils-integres"
    if ($CopierOutils) {
      Write-Host "Copie en cours (plusieurs Go, patientez)…"
      Copy-Item -LiteralPath $Outils -Destination $cibleOutils -Recurse -Force
    } else {
      try {
        Move-Item -LiteralPath $Outils -Destination $cibleOutils
        $outilsDeplaces = $true
      } catch {
        throw "le dossier outils-integres est utilisé par un programme (IA encore active, explorateur ouvert dedans…) : fermez-le puis relancez la mise à jour"
      }
    }
    Write-Host "✓ IA intégrée prête dans le nouveau dossier." -ForegroundColor Green
  }

  # Sommes de contrôle du nouveau dossier (vérifiables par autres-outils\verifier-integrite.bat).
  $anciennesSommes = Join-Path $Kit "SOMMES-SHA256.txt"
  $entete = @("# Sommes SHA-256 du kit Campus IAlès version $($manifeste.version)", "# Vérification : autres-outils\verifier-integrite.bat")
  $lignesOutils = @()
  if ($aOutils -and (Test-Path -LiteralPath $anciennesSommes)) {
    $lignesOutils = @(Get-Content -LiteralPath $anciennesSommes -Encoding UTF8 | Where-Object { $_ -match '^[0-9a-f]{64}  outils-integres/' })
  }
  $lignes = @()
  Get-ChildItem -LiteralPath $Prepa -Recurse -File -Force | ForEach-Object {
    $rel = $_.FullName.Substring($Prepa.Length + 1).Replace('\', '/')
    if ($rel -like "donnees/*" -or $rel -like "outils-integres/*" -or $rel -eq "SOMMES-SHA256.txt") { return }
    $lignes += (Hash $_.FullName) + "  " + $rel
  }
  $tout = @($lignes + $lignesOutils | Sort-Object { ($_ -split '  ', 2)[1] })
  [IO.File]::WriteAllText((Join-Path $Prepa "SOMMES-SHA256.txt"), ((($entete + $tout) -join "`n") + "`n"), (New-Object Text.UTF8Encoding($false)))

  # Le dossier préparé devient la nouvelle version.
  Rename-Item -LiteralPath $Prepa -NewName $NomNouveau
} catch {
  Write-Host "Échec de la mise à jour : $($_.Exception.Message)" -ForegroundColor Red
  if ($outilsDeplaces -and -not (Test-Path -LiteralPath $Outils)) {
    try { Move-Item -LiteralPath (Join-Path $Prepa "outils-integres") -Destination $Outils; Write-Host "L'IA intégrée a été remise dans l'ancien dossier." }
    catch { Write-Host "ATTENTION : remettez vous-même « $Prepa\outils-integres » dans « $Kit »." -ForegroundColor Yellow }
  }
  if (Test-Path -LiteralPath $Prepa) { Remove-Item -LiteralPath $Prepa -Recurse -Force -ErrorAction SilentlyContinue }
  Write-Host "Votre version $locale est intacte dans : $Kit"
  if ($DepuisApplication) {
    Write-Host "Le kit $locale va redémarrer."
    $env:KIT_SANS_NAVIGATEUR = "1"
    Start-Process -FilePath (Join-Path $Kit "demarrer.bat") -WorkingDirectory $Kit
  }
  Fin 5
}

# Note laissée dans l'ancien dossier (seul fichier ajouté ; rien n'y est supprimé).
if ($outilsDeplaces) {
  $note = "Ce dossier contient l'ancienne version $locale du kit Campus IAlès.`r`n" +
          "La version $($manifeste.version) a été installée dans : $Nouveau`r`n" +
          "L'IA intégrée (outils-integres) y a été déplacée ; vos données y ont été copiées.`r`n" +
          "Après avoir vérifié la nouvelle version, vous pouvez supprimer ce dossier.`r`n"
  try { [IO.File]::WriteAllText((Join-Path $Kit "ANCIENNE-VERSION-LISEZMOI.txt"), $note, (New-Object Text.UTF8Encoding($true))) } catch { }
}

Write-Host ""
Write-Host "✓ La version $($manifeste.version) est installée dans un nouveau dossier :" -ForegroundColor Green
Write-Host "    $Nouveau"
Write-Host "  Lancez-la : double-cliquez sur « demarrer.bat » dans ce dossier."
Write-Host "  L'ancienne version ($locale) n'a pas été supprimée : $Kit"
Write-Host "  Après vérification, vous pourrez la supprimer vous-même (vos données ont été copiées)."
# Raccourci du Bureau : s'il existe, il pointe désormais vers la nouvelle version.
$racc = Join-Path $Nouveau "application\kit\raccourci-bureau.ps1"
if (Test-Path -LiteralPath $racc) {
  try {
    $r = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $racc -Auto -Kit $Nouveau | Select-Object -Last 1 | ConvertFrom-Json
    if ($r.existe) { Write-Host "  Le raccourci « Observ’IA » du Bureau lance désormais la nouvelle version." }
  } catch { }
}
if ($DepuisApplication) {
  Titre "Démarrage de la nouvelle version"
  Write-Host "La version $($manifeste.version) démarre ; l'application ouverte dans votre navigateur va se recharger."
  $env:KIT_SANS_NAVIGATEUR = "1"
  Start-Process -FilePath (Join-Path $Nouveau "demarrer.bat") -WorkingDirectory $Nouveau
} elseif (-not $Oui) { try { Start-Process explorer.exe -ArgumentList "`"$Nouveau`"" } catch { } }
Fin 0
