<#
  Démarre la transcription locale (Whisper, programme whisper-server de whisper.cpp) intégrée au kit.
  Appelé par demarrer.ps1, par installer-transcription.ps1 et par le serveur local du kit.
  - écoute uniquement sur ce poste : 127.0.0.1, port 8910 ; le son ne quitte jamais l'ordinateur ;
  - ne fait rien si la transcription n'est pas installée ou si elle répond déjà.
  Code de sortie : 0 = prête, 1 = non installée, 2 = ne répond pas.
#>
param([int]$Port = 8910, [int]$Attente = 90)
$ErrorActionPreference = "Stop"
$Racine = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
$Dossier = Join-Path $Racine "outils-integres\whisper"
$Exe = Join-Path $Dossier "bin\whisper-server.exe"
$Modele = Join-Path $Dossier "modeles\ggml-large-v3-turbo-q5_0.bin"

function Port-Ouvert([int]$p) {
  $c = New-Object Net.Sockets.TcpClient
  try {
    $a = $c.BeginConnect("127.0.0.1", $p, $null, $null)
    if (-not $a.AsyncWaitHandle.WaitOne(400)) { return $false }
    $c.EndConnect($a)
    return $true
  } catch { return $false } finally { $c.Close() }
}

if (-not ((Test-Path -LiteralPath $Exe) -and (Test-Path -LiteralPath $Modele))) { exit 1 }
if (Port-Ouvert $Port) { exit 0 }

# Moitié des processeurs logiques (≈ cœurs physiques), entre 2 et 8.
$fils = [Math]::Min(8, [Math]::Max(2, [int]([Environment]::ProcessorCount / 2)))
$arguments = @("-m", "`"$Modele`"", "-l", "fr", "-t", "$fils", "--host", "127.0.0.1", "--port", "$Port")
Start-Process -FilePath $Exe -ArgumentList $arguments -WindowStyle Hidden -WorkingDirectory (Split-Path $Exe)
for ($i = 0; $i -lt ($Attente * 2); $i++) {
  if (Port-Ouvert $Port) { exit 0 }
  Start-Sleep -Milliseconds 500
}
exit 2
