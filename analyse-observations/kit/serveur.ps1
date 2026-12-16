<#
  Serveur local minimal du kit « Analyse des observations » — version PowerShell (Windows 10/11).
  Aucune installation ni droit administrateur : utilise HttpListener, intégré à Windows (PowerShell 5.1 ou 7).
  Même API et mêmes règles de sécurité que kit/serveur.js et kit/serveur.py :
    - écoute sur http://localhost:<port>/ et n'accepte que les requêtes provenant de ce poste ;
    - écritures limitées au dossier « donnees » (liste blanche de noms, en-tête X-Kit: 1) ;
    - politique de sécurité (CSP) interdisant toute connexion hors du poste, sauf IA externe autorisée ;
    - aucune requête sortante, aucune clé d'API.
#>
param(
  [int]$Port = 3030,
  [string]$Donnees = "",
  [string]$OllamaUrl = "",
  [switch]$OuvrirNavigateur
)

$ErrorActionPreference = "Stop"
$Racine = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
if (-not $Donnees) { $Donnees = if ($env:KIT_DONNEES) { $env:KIT_DONNEES } else { Join-Path $Racine "..\donnees" } }
$Donnees = [IO.Path]::GetFullPath($Donnees)
# Dossier synchronisé avec un service en ligne (OneDrive, Dropbox, Google Drive…) : données copiées dans le cloud,
# fichiers verrouillés pendant la synchronisation.
$DossierSynchronise = ""
foreach ($v in @($env:OneDrive, $env:OneDriveCommercial, $env:OneDriveConsumer)) {
  if ($v -and ($Donnees + "\").StartsWith(([IO.Path]::GetFullPath($v)).TrimEnd("\") + "\", [StringComparison]::OrdinalIgnoreCase)) { $DossierSynchronise = "OneDrive" }
}
if (-not $DossierSynchronise -and $Donnees -match '(?i)\\(onedrive|dropbox|google ?drive|mon drive|my drive|icloud ?drive|nextcloud|pcloud)( - [^\\]+)?\\') {
  $DossierSynchronise = @{ onedrive = "OneDrive"; dropbox = "Dropbox"; nextcloud = "Nextcloud"; pcloud = "pCloud" }[$Matches[1].ToLower()]
  if (-not $DossierSynchronise) { $DossierSynchronise = if ($Matches[1] -match '(?i)icloud') { "iCloud Drive" } else { "Google Drive" } }
}
if ($DossierSynchronise) { Write-Host "ATTENTION : le kit est dans un dossier synchronisé ($DossierSynchronise) : déplacez-le, par exemple vers C:\Kit Campus IAles." -ForegroundColor Yellow }
New-Item -ItemType Directory -Force -Path $Donnees | Out-Null
# Fichiers temporaires laissés par une écriture interrompue : supprimés au démarrage.
Get-ChildItem -LiteralPath $Donnees -File | Where-Object { $_.Name -match '\.tmp-\d+(-[0-9a-z]+)?$' } | Remove-Item -Force -ErrorAction SilentlyContinue
$Version = "inconnue"
try { $Version = (Get-Content -Raw -Encoding UTF8 (Join-Path $Racine "VERSION")).Trim() } catch { }

if (-not $OllamaUrl -and $env:KIT_OLLAMA_URL) { $OllamaUrl = $env:KIT_OLLAMA_URL }
if ($OllamaUrl -notmatch '^http://(localhost|127\.0\.0\.1):\d{2,5}$') { $OllamaUrl = "" }
$NomDonnee = '^[a-z0-9][a-z0-9_-]{0,63}\.(json|log|enc)$'
$HoteExterne = '^https://[a-z0-9.-]+(:\d{1,5})?$'
$TailleMax = 50MB
$MorceauMax = 4MB  # taille maximale d'une réponse partielle (Range)
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$Types = @{
  ".html" = "text/html; charset=utf-8"; ".css" = "text/css; charset=utf-8"; ".js" = "text/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"; ".md" = "text/markdown; charset=utf-8"; ".txt" = "text/plain; charset=utf-8"
  ".csv" = "text/csv; charset=utf-8"; ".vtt" = "text/vtt; charset=utf-8"; ".svg" = "image/svg+xml"; ".png" = "image/png"
  ".ico" = "image/x-icon"; ".mp4" = "video/mp4"; ".woff2" = "font/woff2"; ".pdf" = "application/pdf"
}

function Lire-Config {
  $f = Join-Path $Donnees "config.json"
  try {
    $c = Get-Content -Raw -Encoding UTF8 $f | ConvertFrom-Json
    $hotes = @(@($c.hotes_externes) | Where-Object { $_ -is [string] -and $_ -cmatch $HoteExterne } | Select-Object -First 10)
    return @{ ia_externe = ([bool]$c.ia_externe -and $hotes.Count -gt 0); hotes_externes = $hotes }
  } catch {
    return @{ ia_externe = $false; hotes_externes = @() }
  }
}

function Politique {
  $c = Lire-Config
  # Seul fichier public lu pour savoir si une nouvelle version existe (aucune donnée envoyée).
  $connect = @("'self'", "http://localhost:*", "http://127.0.0.1:*", "https://belkacemi30.github.io/Applications-test-Mistral/analyse-observations/manifeste.json")
  if ($c.ia_externe) { $connect += $c.hotes_externes }
  return (@(
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    "media-src 'self' blob:", "font-src 'self'", ("connect-src " + ($connect -join " ")), "object-src 'none'",
    "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"
  ) -join "; ")
}

function Envoyer($ctx, [int]$code, [byte[]]$corps, [string]$type, [string]$cache = "no-cache") {
  $r = $ctx.Response
  $r.StatusCode = $code
  $r.ContentType = $type
  $r.Headers["Content-Security-Policy"] = Politique
  $r.Headers["X-Content-Type-Options"] = "nosniff"
  $r.Headers["Referrer-Policy"] = "no-referrer"
  $r.Headers["X-Frame-Options"] = "DENY"
  $r.Headers["Cache-Control"] = $cache
  $r.ContentLength64 = $corps.Length
  if ($ctx.Request.HttpMethod -ne "HEAD" -and $corps.Length -gt 0) { $r.OutputStream.Write($corps, 0, $corps.Length) }
}

function Json($ctx, [int]$code, $obj) {
  $texte = ConvertTo-Json -InputObject $obj -Compress -Depth 5
  Envoyer $ctx $code ($Utf8.GetBytes($texte)) "application/json; charset=utf-8" "no-store"
}

function Ecriture-Autorisee($req) {
  if ($req.Headers["X-Kit"] -ne "1") { return $false }
  $o = $req.Headers["Origin"]
  return (-not $o) -or $o -eq "http://localhost:$Port" -or $o -eq "http://127.0.0.1:$Port"
}

function Lire-Corps($req) {
  if ($req.ContentLength64 -gt $TailleMax) { throw "trop volumineux" }
  $ms = New-Object System.IO.MemoryStream
  $req.InputStream.CopyTo($ms)
  if ($ms.Length -gt $TailleMax) { throw "trop volumineux" }
  return $ms.ToArray()
}

# Navigateur Chromium (Edge, Chrome) présent sur le poste, pour produire les PDF.
function Trouver-NavigateurPdf {
  $candidats = @()
  if ($env:KIT_NAVIGATEUR_PDF) { $candidats += $env:KIT_NAVIGATEUR_PDF }
  foreach ($b in @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA)) {
    if ($b) { $candidats += (Join-Path $b "Microsoft\Edge\Application\msedge.exe"), (Join-Path $b "Google\Chrome\Application\chrome.exe") }
  }
  return $candidats | Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
}

# HTML → PDF : fichier temporaire, navigateur sans interface, profil jetable, tout script refusé.
function Produire-Pdf([byte[]]$html) {
  $nav = Trouver-NavigateurPdf
  if (-not $nav) { return $null }
  $dossier = Join-Path ([IO.Path]::GetTempPath()) ("kit-pdf-" + [Guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Path $dossier | Out-Null
  try {
    $source = Join-Path $dossier "rapport.html"
    $sortie = Join-Path $dossier "rapport.pdf"
    [IO.File]::WriteAllBytes($source, $html)
    $url = ([Uri]$source).AbsoluteUri
    $arguments = @("--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync",
      "`"--user-data-dir=$(Join-Path $dossier 'profil')`"", "--no-pdf-header-footer", "--generate-pdf-document-outline", "`"--print-to-pdf=$sortie`"", $url)
    $p = Start-Process -FilePath $nav -ArgumentList $arguments -WindowStyle Hidden -PassThru
    if (-not $p.WaitForExit(180000)) { try { $p.Kill() } catch {} }
    Start-Sleep -Milliseconds 200
    if (-not (Test-Path -LiteralPath $sortie)) { return ,([byte[]]@()) }
    $pdf = [IO.File]::ReadAllBytes($sortie)
    if ($pdf.Length -gt 4 -and [Text.Encoding]::ASCII.GetString($pdf, 0, 4) -eq "%PDF") { return ,$pdf }
    return ,([byte[]]@())
  } finally {
    Remove-Item -LiteralPath $dossier -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# Écriture atomique ; sous Windows, le remplacement échoue tant qu'un autre programme (antivirus,
# indexation) lit le fichier : nouvelles tentatives pendant 5 secondes au plus.
function Ecrire-Atomique([string]$fichier, [byte[]]$contenu) {
  $tmp = "$fichier.tmp-$PID-" + [Guid]::NewGuid().ToString("N").Substring(0, 8)
  [IO.File]::WriteAllBytes($tmp, $contenu)
  for ($essai = 0; ; $essai++) {
    try { Move-Item -LiteralPath $tmp -Destination $fichier -Force -ErrorAction Stop; return }
    catch {
      if ($essai -ge 8) {
        # Remplacement refusé avec insistance (lecture seule, fichier verrouillé par OneDrive ou un antivirus) : écriture sur place.
        try {
          if (Test-Path -LiteralPath $fichier) { (Get-Item -LiteralPath $fichier).IsReadOnly = $false }
          [IO.File]::WriteAllBytes($fichier, $contenu)
          Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
          Write-Host "Écriture de $([IO.Path]::GetFileName($fichier)) : remplacement refusé, écrit sur place."
          return
        } catch { }
      }
      if ($essai -ge 40) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue; throw }
      Start-Sleep -Milliseconds (25 + $essai * 10)
    }
  }
}

function Envoyer-Donnee($ctx, [string]$nom) {
  $f = Join-Path $Donnees $nom
  if (-not (Test-Path -LiteralPath $f -PathType Leaf)) {
    # Fichier absent : 204 (« pas encore créé ») si l'application le demande, sinon 404.
    if ($ctx.Request.Headers["X-Kit-Absent"] -eq "vide") { return Envoyer $ctx 204 ([byte[]]@()) "text/plain; charset=utf-8" "no-store" }
    return Json $ctx 404 @{ erreur = "absent" }
  }
  $type = if ($nom.EndsWith(".log")) { "text/plain; charset=utf-8" } else { "application/json; charset=utf-8" }
  Envoyer $ctx 200 ([IO.File]::ReadAllBytes($f)) $type "no-store"
}

$script:ArretDemande = $false

function Arreter-OutilsIntegres {
  # Arrête l'IA intégrée : programmes lancés depuis le dossier outils-integres de CE kit uniquement.
  $outils = [IO.Path]::GetFullPath((Join-Path $Racine "..\outils-integres"))
  if (-not (Test-Path -LiteralPath $outils)) { return }
  Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($outils, [StringComparison]::OrdinalIgnoreCase) } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

# Transcription locale des réunions (Whisper intégré au kit) : uniquement sur ce poste, port 8910.
$Whisper = [IO.Path]::GetFullPath((Join-Path $Racine "..\outils-integres\whisper"))
$PortTranscription = 8910

function Port-Ouvert([int]$p) {
  $c = New-Object Net.Sockets.TcpClient
  try {
    $a = $c.BeginConnect("127.0.0.1", $p, $null, $null)
    if (-not $a.AsyncWaitHandle.WaitOne(400)) { return $false }
    $c.EndConnect($a)
    return $true
  } catch { return $false } finally { $c.Close() }
}

function Etat-Transcription {
  $installe = (Test-Path -LiteralPath (Join-Path $Whisper "bin\whisper-server.exe")) -and (Test-Path -LiteralPath (Join-Path $Whisper "modeles\ggml-large-v3-turbo-q5_0.bin"))
  $installation = $null
  $f = Join-Path $Donnees "transcription-installation.json"
  if (Test-Path -LiteralPath $f) {
    try {
      $installation = [IO.File]::ReadAllText($f) | ConvertFrom-Json
      if ($installation.etat -notin @("termine", "erreur") -and -not (Get-Process -Id ([int]$installation.pid) -ErrorAction SilentlyContinue)) {
        $installation.etat = "erreur"
        $installation.message = "Installation interrompue (kit ou ordinateur arrêté). Relancez-la : les fichiers déjà téléchargés et contrôlés sont conservés."
      }
    } catch { $installation = $null }
  }
  return @{ possible = $true; installe = $installe; actif = (Port-Ouvert $PortTranscription); port = $PortTranscription; installation = $installation }
}

function Lancer-Script([string]$nom) {
  Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot $nom)`"") -WindowStyle Hidden
}

function Script-Json([string]$nom, [string[]]$arguments) {
  $sortie = & powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot $nom) @arguments 2>$null
  $ligne = @($sortie | Where-Object { "$_".Trim().StartsWith("{") }) | Select-Object -Last 1
  if (-not $ligne) { throw "script sans réponse" }
  return ($ligne | ConvertFrom-Json)
}

function Traiter-Api($ctx, [string]$chemin) {
  $req = $ctx.Request
  $m = $req.HttpMethod
  if ($chemin -eq "/api/maj/installer") {
    if ($m -ne "POST") { return Json $ctx 405 @{ erreur = "méthode non autorisée" } }
    if (-not (Ecriture-Autorisee $req)) { return Json $ctx 403 @{ erreur = "requête refusée" } }
    try { $null = Script-Json "lancer-mise-a-jour.ps1" @(); Write-Host "Mise à jour lancée depuis l'application."; return Json $ctx 200 @{ lance = $true } }
    catch { return Json $ctx 500 @{ erreur = "lancement de la mise à jour impossible : " + $_.Exception.Message } }
  }
  if ($chemin -eq "/api/raccourci") {
    if ($m -ne "GET" -and $m -ne "POST") { return Json $ctx 405 @{ erreur = "méthode non autorisée" } }
    if ($m -eq "POST" -and -not (Ecriture-Autorisee $req)) { return Json $ctx 403 @{ erreur = "requête refusée" } }
    try {
      $r = Script-Json "raccourci-bureau.ps1" $(if ($m -eq "GET") { @("-Etat") } else { @() })
      $o = @{ possible = $true; ok = [bool]$r.ok; existe = [bool]$r.existe; chemin = "$($r.chemin)"; cible = "$($r.cible)"; a_jour = [bool]$r.a_jour; message = "$($r.message)" }
      return Json $ctx $(if ($r.ok) { 200 } else { 500 }) $o
    } catch { return Json $ctx 500 @{ erreur = $_.Exception.Message; possible = $true } }
  }
  if ($chemin -eq "/api/arreter") {
    if ($m -ne "POST") { return Json $ctx 405 @{ erreur = "méthode non autorisée" } }
    if (-not (Ecriture-Autorisee $req)) { return Json $ctx 403 @{ erreur = "requête refusée" } }
    $script:ArretDemande = $true
    Write-Host "Arrêt demandé depuis l'application."
    return Json $ctx 200 @{ arret = $true }
  }
  if ($chemin -eq "/api/etat" -and $m -eq "GET") {
    $c = Lire-Config
    return Json $ctx 200 @{ kit = $true; version = $Version; serveur = "PowerShell " + $PSVersionTable.PSVersion.ToString(); ia_externe = $c.ia_externe; hotes_externes = @($c.hotes_externes); ollama_url = $OllamaUrl; dossier_synchronise = $DossierSynchronise; dossier_kit = [IO.Path]::GetDirectoryName($Donnees); plateforme = "win32" }
  }
  if ($chemin -eq "/api/config") {
    if ($m -eq "GET") { $c = Lire-Config; return Json $ctx 200 @{ ia_externe = $c.ia_externe; hotes_externes = @($c.hotes_externes) } }
    if ($m -eq "PUT") {
      if (-not (Ecriture-Autorisee $req)) { return Json $ctx 403 @{ erreur = "écriture refusée" } }
      try { $c = $Utf8.GetString((Lire-Corps $req)) | ConvertFrom-Json } catch { return Json $ctx 400 @{ erreur = "JSON invalide" } }
      $hotes = @(@($c.hotes_externes) | Where-Object { $_ -is [string] -and $_ -cmatch $HoteExterne } | Select-Object -First 10)
      $actif = [bool]$c.ia_externe -and $hotes.Count -gt 0
      if (-not $c.ia_externe) { $hotes = @() }
      $config = @{ ia_externe = $actif; hotes_externes = $hotes; modifie = (Get-Date).ToUniversalTime().ToString("o") }
      Ecrire-Atomique (Join-Path $Donnees "config.json") ($Utf8.GetBytes((ConvertTo-Json -InputObject $config -Depth 5)))
      return Json $ctx 200 $config
    }
    return Json $ctx 405 @{ erreur = "méthode non autorisée" }
  }
  if ($chemin -eq "/api/pdf") {
    if ($m -eq "GET") { return Json $ctx 200 @{ disponible = [bool](Trouver-NavigateurPdf) } }
    if ($m -ne "POST") { return Json $ctx 405 @{ erreur = "méthode non autorisée" } }
    if (-not (Ecriture-Autorisee $req)) { return Json $ctx 403 @{ erreur = "requête refusée" } }
    try { $html = Lire-Corps $req } catch { return Json $ctx 413 @{ erreur = "document trop volumineux" } }
    $debut = $Utf8.GetString($html, 0, [Math]::Min(200, $html.Length))
    if ($debut -notmatch '^\s*<!DOCTYPE html>') { return Json $ctx 400 @{ erreur = "document HTML attendu" } }
    if ($Utf8.GetString($html) -match '(?i)<script') { return Json $ctx 400 @{ erreur = "document avec script refusé" } }
    $pdf = Produire-Pdf $html
    if ($null -eq $pdf) { return Json $ctx 501 @{ erreur = "ni Edge ni Chrome sur ce poste" } }
    if ($pdf.Length -eq 0) { return Json $ctx 500 @{ erreur = "conversion en PDF impossible" } }
    $ctx.Response.Headers["Content-Disposition"] = 'attachment; filename="rapport.pdf"'
    return Envoyer $ctx 200 $pdf "application/pdf" "no-store"
  }
  if ($chemin -eq "/api/transcription" -and $m -eq "GET") { return Json $ctx 200 (Etat-Transcription) }
  if ($chemin -eq "/api/transcription/installer" -or $chemin -eq "/api/transcription/demarrer") {
    if ($m -ne "POST") { return Json $ctx 405 @{ erreur = "méthode non autorisée" } }
    if (-not (Ecriture-Autorisee $req)) { return Json $ctx 403 @{ erreur = "requête refusée" } }
    $e = Etat-Transcription
    if ($e.installation -and $e.installation.etat -notin @("termine", "erreur")) { return Json $ctx 409 @{ erreur = "installation déjà en cours" } }
    if ($chemin.EndsWith("/installer")) { Lancer-Script "installer-transcription.ps1" }
    else {
      if (-not $e.installe) { return Json $ctx 409 @{ erreur = "transcription non installée" } }
      Lancer-Script "demarrer-transcription.ps1"
    }
    return Json $ctx 202 @{ lance = $true }
  }
  if ($chemin -eq "/api/diagnostic" -and $m -eq "GET") { return Envoyer-Donnee $ctx "diagnostic.json" }
  if ($chemin -match '^/api/donnees/([^/]+)$') {
    $nom = $Matches[1]
    if ($nom -cnotmatch $NomDonnee -or $nom -eq "config.json") { return Json $ctx 400 @{ erreur = "nom de fichier refusé" } }
    if ($m -eq "GET" -or $m -eq "HEAD") { return Envoyer-Donnee $ctx $nom }
    if (-not (Ecriture-Autorisee $req)) { return Json $ctx 403 @{ erreur = "écriture refusée" } }
    $f = Join-Path $Donnees $nom
    if ($m -eq "PUT") {
      try { $contenu = Lire-Corps $req } catch { return Json $ctx 413 @{ erreur = "fichier trop volumineux" } }
      try { Ecrire-Atomique $f $contenu }
      catch {
        $msg = "fichier $nom verrouillé par un autre programme"
        if ($DossierSynchronise) { $msg += " — le kit est dans un dossier synchronisé ($DossierSynchronise)" }
        return Json $ctx 503 @{ erreur = $msg }
      }
      return Json $ctx 200 @{ ok = $true; taille = $contenu.Length }
    }
    if ($m -eq "DELETE") {
      if (-not (Test-Path -LiteralPath $f)) { return Json $ctx 404 @{ erreur = "absent" } }
      Remove-Item -LiteralPath $f -Force
      return Json $ctx 200 @{ ok = $true }
    }
    return Json $ctx 405 @{ erreur = "méthode non autorisée" }
  }
  return Json $ctx 404 @{ erreur = "inconnu" }
}

function Traiter-Statique($ctx, [string]$chemin) {
  $m = $ctx.Request.HttpMethod
  if ($m -ne "GET" -and $m -ne "HEAD") { return Json $ctx 405 @{ erreur = "méthode non autorisée" } }
  if ($chemin -eq "/") { $chemin = "/index.html" }
  foreach ($s in $chemin.Split("/")) { if ($s.StartsWith(".")) { return Json $ctx 403 @{ erreur = "accès interdit" } } }
  $f = [IO.Path]::GetFullPath((Join-Path $Racine ($chemin.TrimStart("/").Replace("/", "\"))))
  if (-not $f.StartsWith($Racine.TrimEnd("\") + "\", [StringComparison]::OrdinalIgnoreCase)) { return Json $ctx 403 @{ erreur = "accès interdit" } }
  if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { return Json $ctx 404 @{ erreur = "introuvable" } }
  $ext = [IO.Path]::GetExtension($f).ToLowerInvariant()
  $type = if ($Types.ContainsKey($ext)) { $Types[$ext] } else { "application/octet-stream" }
  Envoyer-Fichier $ctx $f $type
}

# Envoi progressif d'un fichier, avec prise en charge des requêtes partielles (lecture vidéo).
# Les réponses partielles sont limitées à 4 Mo : le serveur (une requête à la fois) reste réactif.
function Envoyer-Fichier($ctx, [string]$f, [string]$type) {
  $taille = (Get-Item -LiteralPath $f).Length
  $debut = [int64]0
  $fin = [int64]($taille - 1)
  $code = 200
  $r = $ctx.Response
  $plage = "" + $ctx.Request.Headers["Range"]
  if ($plage -and $plage.Trim() -match '^bytes=(\d*)-(\d*)$' -and $taille -gt 0) {
    if ($Matches[1] -eq "") { $debut = [Math]::Max([int64]0, $taille - [int64]("0" + $Matches[2])) } else { $debut = [int64]$Matches[1] }
    if ($Matches[1] -ne "" -and $Matches[2] -ne "") { $fin = [int64]$Matches[2] }
    $fin = [Math]::Min([Math]::Min($fin, $taille - 1), $debut + $MorceauMax - 1)
    if ($debut -gt $fin -or $debut -ge $taille) {
      $r.Headers["Content-Range"] = "bytes */$taille"
      Envoyer $ctx 416 ([byte[]]@()) $type
      return
    }
    $code = 206
    $r.Headers["Content-Range"] = "bytes $debut-$fin/$taille"
  }
  $r.StatusCode = $code
  $r.ContentType = $type
  $r.Headers["Content-Security-Policy"] = Politique
  $r.Headers["X-Content-Type-Options"] = "nosniff"
  $r.Headers["Referrer-Policy"] = "no-referrer"
  $r.Headers["X-Frame-Options"] = "DENY"
  $r.Headers["Cache-Control"] = "no-cache"
  $r.Headers["Accept-Ranges"] = "bytes"
  $longueur = $fin - $debut + 1
  $r.ContentLength64 = $longueur
  if ($ctx.Request.HttpMethod -eq "HEAD" -or $longueur -le 0) { return }
  $fs = [IO.File]::Open($f, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
  try {
    [void]$fs.Seek($debut, [IO.SeekOrigin]::Begin)
    $tampon = New-Object byte[] (1MB)
    $reste = $longueur
    while ($reste -gt 0) {
      $lu = $fs.Read($tampon, 0, [int][Math]::Min($tampon.Length, $reste))
      if ($lu -le 0) { break }
      $r.OutputStream.Write($tampon, 0, $lu)
      $reste -= $lu
    }
  } finally { $fs.Close() }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try {
  $listener.Start()
} catch {
  Write-Host "Le port $Port est déjà utilisé ou indisponible. Le kit est peut-être déjà ouvert : http://localhost:$Port/" -ForegroundColor Yellow
  exit 2
}
Write-Host "Kit « Analyse des observations » $Version — http://localhost:$Port/" -ForegroundColor Green
Write-Host "Données de l'utilisateur : $Donnees"
Write-Host "Laissez cette fenêtre ouverte pendant l'utilisation (fermez-la pour arrêter le kit)."
if ($OuvrirNavigateur) { Start-Process "http://localhost:$Port/" }

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    try {
      $req = $ctx.Request
      $hote = ("" + $req.Headers["Host"]).ToLowerInvariant()
      if (-not $req.IsLocal -or ($hote -ne "localhost:$Port" -and $hote -ne "127.0.0.1:$Port")) {
        Json $ctx 403 @{ erreur = "hôte non autorisé" }
      } else {
        $chemin = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
        if ($chemin.StartsWith("/api/")) { Traiter-Api $ctx $chemin } else { Traiter-Statique $ctx $chemin }
      }
    } catch {
      try { Json $ctx 500 @{ erreur = "erreur interne" } } catch { }
    } finally {
      try { $ctx.Response.OutputStream.Close() } catch { }
    }
    if ($script:ArretDemande) {
      Start-Sleep -Milliseconds 300
      Arreter-OutilsIntegres
      break
    }
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
