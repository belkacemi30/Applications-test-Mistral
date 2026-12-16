; Installateur du kit « Analyse des observations » — Campus IAlès en Occitanie
; Ne pas compiler à la main : « python outils/construire_installateur.py » prépare le kit puis appelle ISCC.exe
; avec KitVersion, Prepa (dossier du kit préparé) et Sortie (dossier de l'installateur produit).
;
; Principe (repris d'AssurProspect Local) : l'assistant Windows standard est réduit à la barre de copie de
; l'application (quelques secondes, aucune question), puis la fenêtre animée IAlès s'ouvre : elle télécharge et
; installe le reste (IA locale, modèle, transcription) et pose l'icône du Bureau.
; (Pas de relance de l'installateur par lui-même : certains postes la refusent, « Accès refusé ».)
; Aucun droit d'administrateur : tout va dans le profil de l'utilisateur (hors OneDrive).

#ifndef KitVersion
  #error KitVersion manquant : utilisez outils/construire_installateur.py
#endif
#define KitDir "kit-campus-iales-v" + KitVersion

[Setup]
AppId={{9C3E5A71-2B4D-4E8F-A1C6-3D7B5E9F0A24}
AppName=Kit Campus IAlès — Analyse des observations
AppVersion={#KitVersion}
AppVerName=Kit Campus IAlès — Analyse des observations {#KitVersion}
AppPublisher=Campus IAlès en Occitanie
AppComments=Poste de travail du commissaire enquêteur : analyse des observations du public, 100 % sur ce poste.
DefaultDirName={localappdata}\Kit Campus IAles
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableWelcomePage=yes
DisableReadyPage=yes
DisableFinishedPage=yes
WizardSizePercent=100
PrivilegesRequired=lowest
OutputDir={#Sortie}
OutputBaseFilename=Installer-Kit-Campus-IAles-{#KitVersion}
SetupIconFile={#Prepa}\{#KitDir}\application\assets\iales.ico
UninstallDisplayIcon={app}\installation\iales.ico
UninstallDisplayName=Kit Campus IAlès — Analyse des observations
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=no

[Code]
// Inno Setup affiche toujours la page « Prêt à installer » quand toutes les autres sont masquées :
// elle est validée d'office (la confirmation se fait dans la fenêtre IAlès).
procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpReady then PostMessage(WizardForm.NextButton.Handle, $00F5 { BM_CLICK }, 0, 0);
end;

// /NOUI=1 : copie seule, sans fenêtre (essais automatisés)
function AvecFenetre(): Boolean;
begin
  Result := ExpandConstant('{param:NOUI|0}') = '0';
end;

[Languages]
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"

[Files]
Source: "{#Prepa}\{#KitDir}\*"; DestDir: "{app}\{#KitDir}"; Excludes: "\donnees"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{#Prepa}\{#KitDir}\donnees\*"; DestDir: "{app}\{#KitDir}\donnees"; Flags: onlyifdoesntexist uninsneveruninstall
Source: "fenetre-installation.ps1"; DestDir: "{app}\installation"; Flags: ignoreversion
Source: "desinstaller.ps1"; DestDir: "{app}\installation"; Flags: ignoreversion
Source: "{#Prepa}\{#KitDir}\application\assets\iales.ico"; DestDir: "{app}\installation"; Flags: ignoreversion

[Run]
; Tout le reste se fait dans la fenêtre animée IAlès, sans console visible.
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File ""{app}\installation\fenetre-installation.ps1"" -Kit ""{app}\{#KitDir}"" -Cache ""{param:CACHE|}"" -Modele ""{param:MODELE|}"""; \
  WorkingDir: "{app}"; Flags: nowait runhidden; Check: AvecFenetre

[UninstallRun]
; Arrête le kit et retire les programmes téléchargés (IA, modèles, transcription) de toutes les versions.
; Le dossier « donnees » de chaque version (vos dossiers de travail) est CONSERVÉ.
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""{app}\installation\desinstaller.ps1"" -Racine ""{app}"""; \
  Flags: runhidden waituntilterminated; RunOnceId: "RetirerKit"

[UninstallDelete]
Type: filesandordirs; Name: "{app}\installation"
