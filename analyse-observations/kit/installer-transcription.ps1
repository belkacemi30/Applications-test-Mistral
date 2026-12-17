<#
  Installation de la transcription locale des réunions publiques (Whisper) — Campus IAlès.
  Lancé par le bouton « Installer la transcription » de l'application (ou à la main).
  1. télécharge le programme officiel whisper.cpp pour Windows (GitHub ggml-org/whisper.cpp)
     et le modèle « large-v3-turbo » quantifié (Hugging Face ggerganov/whisper.cpp) ;
  2. contrôle chaque fichier par sa somme SHA-256 (fichier refusé s'il diffère) ;
  3. installe le tout dans outils-integres\whisper (conservé par les mises à jour du kit) ;
  4. démarre la transcription sur ce poste (127.0.0.1:8910).
  Seuls ces deux fichiers publics sont téléchargés : aucune donnée n'est envoyée.
  L'avancement est écrit dans donnees\transcription-installation.json (lu par l'application).
#>
$ErrorActionPreference = "Stop"
# Lancé depuis PowerShell 7, Windows PowerShell 5.1 hériterait de ses modules (incompatibles) : on ne garde que ceux de Windows PowerShell.
if ($PSVersionTable.PSVersion.Major -le 5 -and $env:PSModulePath) { $env:PSModulePath = (($env:PSModulePath -split ";") | Where-Object { $_ -match "WindowsPowerShell" }) -join ";" }
$Application = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ".."))
$Racine = [IO.Path]::GetFullPath((Join-Path $Application ".."))
$Donnees = Join-Path $Racine "donnees"
$Dossier = Join-Path $Racine "outils-integres\whisper"
$FichierEtat = Join-Path $Donnees "transcription-installation.json"
New-Item -ItemType Directory -Force -Path $Donnees | Out-Null

$Programme = @{
  Nom = "whisper-blas-bin-x64.zip"
  Url = "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-blas-bin-x64.zip"
  Sha256 = "98a4691eb23a3a2afe91b0773bea5b2b4bcd5e7432a49e588724e84268711f11"
  Taille = 21955392
}
$Modele = @{
  Nom = "ggml-large-v3-turbo-q5_0.bin"
  Url = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin"
  Sha256 = "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2"
  Taille = 574041195
}

function Ecrire-Etat([string]$etat, [string]$message, [long]$fait = 0, [long]$total = 0) {
  $o = [ordered]@{ etat = $etat; message = $message; fait = $fait; total = $total; pid = $PID; date = (Get-Date).ToString("o") }
  $tmp = "$FichierEtat.tmp-$PID"
  [IO.File]::WriteAllText($tmp, ($o | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
  Move-Item -LiteralPath $tmp -Destination $FichierEtat -Force
}

function Hash($chemin) { $s = [IO.File]::OpenRead($chemin); try { $a = [Security.Cryptography.SHA256]::Create(); -join ($a.ComputeHash($s) | ForEach-Object { $_.ToString("x2") }) } finally { $s.Dispose() } }

$Total = [long]$Programme.Taille + [long]$Modele.Taille
$script:Deja = [long]0

function Telecharger($f, [string]$cible) {
  if ((Test-Path -LiteralPath $cible) -and (Hash $cible) -eq $f.Sha256) { $script:Deja += $f.Taille; return }
  $part = "$cible.part"
  $req = [Net.HttpWebRequest]::Create($f.Url)
  $req.Proxy = [Net.WebRequest]::GetSystemWebProxy()
  $req.Proxy.Credentials = [Net.CredentialCache]::DefaultNetworkCredentials
  $req.UserAgent = "kit-campus-iales"
  $req.Timeout = 60000
  $req.ReadWriteTimeout = 120000
  $rep = $req.GetResponse()
  $flux = $rep.GetResponseStream()
  $sortie = [IO.File]::Create($part)
  try {
    $tampon = New-Object byte[] (1MB)
    $n = 0; $lu = [long]0; $dernier = [DateTime]::MinValue
    while (($n = $flux.Read($tampon, 0, $tampon.Length)) -gt 0) {
      $sortie.Write($tampon, 0, $n)
      $lu += $n
      if (((Get-Date) - $dernier).TotalMilliseconds -gt 1000) {
        Ecrire-Etat "telechargement" "Téléchargement de $($f.Nom)…" ($script:Deja + $lu) $Total
        $dernier = Get-Date
      }
    }
  } finally { $sortie.Close(); $flux.Close(); $rep.Close() }
  Ecrire-Etat "verification" "Contrôle de $($f.Nom)…" ($script:Deja + $lu) $Total
  if ((Hash $part) -ne $f.Sha256) {
    Remove-Item -LiteralPath $part -Force
    throw "le fichier $($f.Nom) téléchargé n'est pas celui attendu (somme SHA-256 différente) : il a été supprimé. Réessayez plus tard."
  }
  Move-Item -LiteralPath $part -Destination $cible -Force
  $script:Deja += $f.Taille
}

$verrou = New-Object Threading.Mutex($false, "Local\CampusIAlesInstallationTranscription")
if (-not $verrou.WaitOne(0)) { Write-Host "Une installation est déjà en cours."; exit 3 }
try {
  Ecrire-Etat "preparation" "Préparation de l'installation…" 0 $Total
  $lecteur = New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($Racine))
  if ($lecteur.AvailableFreeSpace -lt ($Total * 2 + 200MB)) {
    throw ("espace disque insuffisant : il faut environ {0:N0} Mo libres." -f (($Total * 2 + 200MB) / 1MB))
  }
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $telech = Join-Path $Dossier "telechargements"
  $modeles = Join-Path $Dossier "modeles"
  New-Item -ItemType Directory -Force -Path $telech, $modeles | Out-Null

  $zip = Join-Path $telech $Programme.Nom
  Telecharger $Programme $zip
  Telecharger $Modele (Join-Path $modeles $Modele.Nom)

  Ecrire-Etat "installation" "Installation du programme…" $Total $Total
  # Arrête une transcription du kit déjà lancée (fichiers du programme en cours d'utilisation).
  Get-CimInstance Win32_Process -Filter "Name='whisper-server.exe'" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($Dossier, [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  $extrait = Join-Path $telech "extrait"
  if (Test-Path -LiteralPath $extrait) { Remove-Item -LiteralPath $extrait -Recurse -Force }
  Expand-Archive -LiteralPath $zip -DestinationPath $extrait -Force
  $serveur = Get-ChildItem -LiteralPath $extrait -Recurse -Filter "whisper-server.exe" | Select-Object -First 1
  if (-not $serveur) { throw "le programme whisper-server.exe est absent de l'archive téléchargée." }
  $bin = Join-Path $Dossier "bin"
  if (Test-Path -LiteralPath $bin) { Remove-Item -LiteralPath $bin -Recurse -Force }
  Copy-Item -LiteralPath $serveur.DirectoryName -Destination $bin -Recurse
  Remove-Item -LiteralPath $telech -Recurse -Force

  Ecrire-Etat "demarrage" "Démarrage de la transcription (chargement du modèle)…" $Total $Total
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "demarrer-transcription.ps1")
  if ($LASTEXITCODE -ne 0) { throw "la transcription est installée mais ne démarre pas (code $LASTEXITCODE). Redémarrez le kit." }
  Ecrire-Etat "termine" "Transcription installée et prête." $Total $Total
  Write-Host "Transcription installée et prête." -ForegroundColor Green
  exit 0
} catch {
  Ecrire-Etat "erreur" ("Installation interrompue : " + $_.Exception.Message) $script:Deja $Total
  Write-Host $_.Exception.Message -ForegroundColor Red
  exit 1
} finally { $verrou.ReleaseMutex() }
