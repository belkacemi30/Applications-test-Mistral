# Observ’IA — désinstallation : arrête le kit, retire les programmes et l'icône du Bureau.
# Le dossier « donnees » de chaque version du kit (dossiers de travail, journal) est conservé.
param([Parameter(Mandatory = $true)][string]$Racine)
$ErrorActionPreference = "Continue"
$Racine = [IO.Path]::GetFullPath($Racine).TrimEnd('\')

# 1. Programmes lancés depuis ce dossier (serveur, IA, transcription) — et eux seuls
Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($Racine + '\', [StringComparison]::OrdinalIgnoreCase) } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like "*$Racine\kit-campus-iales-v*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1

# 2. Icône du Bureau, seulement si elle ouvre un kit de ce dossier
try {
  foreach ($n in "Observ'IA.lnk", "Analyse des observations — IAlès.lnk") {
    $lnk = Join-Path ([Environment]::GetFolderPath("Desktop")) $n
    if (Test-Path -LiteralPath $lnk) {
      $cible = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk).TargetPath
      if ($cible -and $cible.StartsWith($Racine + '\', [StringComparison]::OrdinalIgnoreCase)) { Remove-Item -LiteralPath $lnk -Force }
    }
  }
} catch { }

# 3. Contenu de chaque version du kit, sauf « donnees »
Get-ChildItem -LiteralPath $Racine -Directory -Filter "kit-campus-iales-v*" -ErrorAction SilentlyContinue | ForEach-Object {
  Get-ChildItem -LiteralPath $_.FullName -Force | Where-Object { $_.Name -ne "donnees" } |
    ForEach-Object { Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue }
}
