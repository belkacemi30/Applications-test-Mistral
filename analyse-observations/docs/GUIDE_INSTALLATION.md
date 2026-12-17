# Guide d’installation du kit Observ’IA

> Campus IAlès — Université populaire de l’intelligence artificielle.
> Pour qui ? Le commissaire enquêteur, sans compétence technique particulière.
> Version du kit : 3.26.0 — informations techniques vérifiées le **17/12/2026**.

## 1. Ce qu’il faut savoir

Observ’IA fonctionne **entièrement sur votre ordinateur** : l’application s’affiche dans votre navigateur, mais **rien n’est en ligne**. Le kit comprend :

- l’application Observ’IA ;
- l’intelligence artificielle locale **Ollama** et un **modèle** adapté à votre ordinateur ;
- **Whisper**, pour transcrire les réunions publiques ;
- les programmes de secours **Node.js** et **Python**.

**Aucun droit d’administrateur** n’est nécessaire et aucun réglage de Windows n’est modifié. Une fois installé, le kit fonctionne **sans Internet** (Internet ne sert qu’à l’installation et aux mises à jour).

Il vous faut :
- Windows 10 ou 11 (64 bits) et un navigateur à jour (Edge, Chrome ou Firefox) ;
- environ **15 Go d’espace libre** ;
- une connexion Internet pour l’installation (3 à 9 Go téléchargés selon le modèle d’IA).

**Deux façons d’installer :** avec **l’installateur** (un seul fichier à télécharger, le plus simple : § 3) ou, à défaut, en copiant un **dossier du kit** reçu sur clé USB ou disque externe (§ 3 bis).

<!-- infographie: architecture-kit | Tout fonctionne sur votre ordinateur ; Internet est bloqué par défaut -->

## 2. Contenu du kit

| Élément | Rôle |
|---|---|
| `demarrer.bat` | Démarre le kit (au quotidien, utilisez plutôt l’icône « Observ’IA » du Bureau). |
| `arreter.bat` | Arrête complètement le kit et libère la mémoire (aussi : bouton **Arrêter le kit** de l’onglet Accueil). |
| `autres-outils/` | `mettre-a-jour.bat` (mise à jour) et `verifier-integrite.bat` (vérifie que le kit est complet et non modifié). |
| `application/` | Le logiciel, les guides, le registre de démonstration, la vidéo. |
| `outils-integres/` | L’IA locale (Ollama), les modèles, Node.js et Python. Ne pas modifier. |
| `donnees/` | **Vos** données : vos dossiers de travail (un par enquête), leurs analyses, le journal. Copié dans le nouveau dossier lors des mises à jour. |
| `LISEZMOI.txt`, `CHANGELOG.md`, `VERSION`, `SOMMES-SHA256.txt` | Informations et contrôle d’intégrité. |

## 3. Installer avec l’installateur (recommandé)

<!-- infographie: installation-etapes | Mettre le kit en place en quatre étapes -->

1. **Téléchargez l’installateur** `Installer-Kit-Campus-IAles-<version>.exe` (environ 75 Mo) à partir du lien envoyé par le référent du Campus IAlès, ou sur la page des **Sorties** du dépôt GitHub du kit (*Releases* en anglais) : https://github.com/belkacemi30/Applications-test-Mistral/releases — choisissez la plus récente, rubrique *Ressources*.
   - Si le navigateur affiche un avertissement au téléchargement (fichier non signé), choisissez **Conserver**.
2. **Double-cliquez** sur le fichier téléchargé.
   - Si Windows affiche « **Windows a protégé votre ordinateur** » : cliquez sur *Informations complémentaires*, puis sur **Exécuter quand même**.
3. Dans la fenêtre Observ’IA, cliquez sur **Installer**.
4. **Vos coordonnées de commissaire enquêteur** : civilité, prénom et nom (obligatoire), qualité, adresse, téléphone, courriel, et la case « Faire figurer mes coordonnées sur la page de garde ». Votre nom apparaîtra sur la page de garde et en **pied de page** de chaque procès-verbal ; vos coordonnées remplissent automatiquement la fiche de chaque nouvelle enquête (modifiables ensuite dans la fiche).
5. Cliquez sur **Lancer l’installation** et laissez faire : **20 à 60 minutes** selon votre connexion. La fenêtre montre les cinq étapes :
   1. l’application du kit ;
   2. l’IA locale (Ollama, avec Node.js et Python) ;
   3. le **modèle d’IA**, choisi selon votre ordinateur (voir § 4) ;
   4. la transcription des réunions (Whisper, 570 Mo) ;
   5. l’icône **« Observ’IA »** sur le Bureau.

   Chaque fichier téléchargé est contrôlé (somme SHA-256) avant d’être utilisé. **Si la connexion coupe**, relancez simplement l’installateur : il reprend là où il s’était arrêté.
6. À la fin, cliquez sur **Ouvrir Observ’IA**. Les fois suivantes, **double-cliquez sur l’icône « Observ’IA » du Bureau**.

Le kit s’installe dans **`%LOCALAPPDATA%\Kit Campus IAles`** (votre dossier personnel, hors OneDrive) : vos données ne sont pas copiées dans le cloud. Vous n’avez jamais besoin d’ouvrir ce dossier : tout se fait depuis l’application.

> N’ouvrez pas directement le fichier `index.html` : le navigateur bloquerait l’accès à l’IA locale et l’enregistrement de vos données. Utilisez toujours l’icône du Bureau (ou `demarrer.bat`).

## 3 bis. Installer sans installateur (dossier du kit sur clé USB ou disque)

Solution de secours, par exemple sans Internet sur le poste :

1. Copiez le dossier `kit-campus-iales-v<version>` reçu (clé USB ou disque externe) vers un dossier de votre ordinateur **qui n’est pas synchronisé** avec OneDrive, Dropbox ou Google Drive : par exemple `C:\Kit Campus IAles\`. Évitez « Documents » et « Bureau », souvent sauvegardés automatiquement par OneDrive : les observations (noms et adresses compris) seraient copiées dans le cloud, et la synchronisation bloque les enregistrements du kit (message « Impossible d’écrire… (503) »). Le kit vous prévient s’il détecte un tel dossier. Il est aussi possible de l’utiliser directement depuis la clé, mais plus lentement.
   - Évitez les dossiers synchronisés avec un service en ligne (OneDrive, Dropbox…) : le dossier `donnees/` contiendra des données personnelles.
2. **Vérifiez la copie** (recommandé, 5 à 10 minutes) : dans `autres-outils`, double-cliquez sur `verifier-integrite.bat`. Le message « Kit intègre » doit s’afficher.
3. **Démarrez** : double-cliquez sur `demarrer.bat`.
   - Si Windows affiche « Windows a protégé votre ordinateur » : *Informations complémentaires* → *Exécuter quand même*.
   - Si le pare-feu Windows pose une question pour « ollama » ou « node » : vous pouvez **refuser** ; le kit ne communique qu’avec votre propre ordinateur.
4. Une fenêtre noire s’ouvre : l’IA locale démarre (10 à 20 secondes), le diagnostic de votre ordinateur s’affiche, puis **le navigateur s’ouvre tout seul** sur l’application (`http://localhost:3030`).
   - Au premier démarrage, le kit place sur votre **Bureau** l’icône de l’application **« Observ’IA »** (logo IAlès) : les fois suivantes, **double-cliquez simplement sur cette icône** pour ouvrir l’application, sans passer par le dossier du kit ni par `demarrer.bat`. Si elle disparaît, elle est recréée au lancement suivant du kit ; le bouton *Mise à jour › Réglages › Mettre l’icône de l’application sur le Bureau* la remet aussi en place immédiatement.
5. **Laissez la fenêtre noire ouverte** pendant votre travail. Pour arrêter : bouton **Arrêter le kit** de l’onglet Accueil (ou fermez la fenêtre, puis double-cliquez sur `arreter.bat`) ; la mémoire utilisée par l’IA est libérée.

> N’ouvrez pas directement le fichier `index.html` : le navigateur bloquerait l’accès à l’IA locale et l’enregistrement de vos données. **Double-cliquez sur `demarrer.bat`, puis laissez le navigateur s’ouvrir.**

**Démarrage de secours.** Si votre poste interdit les scripts PowerShell (stratégie de votre service informatique), `demarrer.bat` bascule automatiquement sur un démarrage de secours avec Node.js ou Python inclus dans le kit. Le diagnostic de l’ordinateur n’est alors pas disponible ; tout le reste fonctionne.

## 4. Le modèle d’IA adapté à votre ordinateur

Au démarrage, le diagnostic détecte la mémoire vive, la carte graphique et **sa mémoire vidéo**, puis l’application **choisit automatiquement** le meilleur modèle disponible (vous pouvez en changer dans *Paramètres IA*). Le résultat s’affiche dans l’onglet **Installation**.

<!-- infographie: paliers-modeles | Le modèle d’IA est choisi selon la mémoire de la carte graphique -->

| Votre carte graphique | Modèle conseillé | Taille | Disponible | Durée par observation |
|---|---|---|---|---|
| Aucune carte dédiée, ou moins de 6 Go de mémoire vidéo | `ministral-3:3b` | 3,0 Go | inclus dans le kit | estimation : 30 s à 2 min |
| NVIDIA **8 Go** (6 à 11 Go) | `ministral-3:8b` | 6,0 Go | inclus dans le kit | **mesuré** : 10 à 20 s (RTX 3070 8 Go) |
| NVIDIA **16 Go** (12 à 19 Go) | `ministral-3:14b` | 9,1 Go | à télécharger (un clic) | estimation : 10 à 25 s |
| NVIDIA **24 Go** et plus | `mistral-small3.2:24b` | 15 Go | à télécharger (un clic) | estimation : 15 à 30 s |

**Télécharger le modèle adapté à votre carte graphique** : onglet **Installation** › **Modèles d’IA de ce poste**. Les modèles y sont classés par carte graphique ; celui qui correspond à votre poste porte l’étiquette « conseillé ». Cliquez sur **Télécharger** : une barre de progression s’affiche (compter 5 à 20 minutes selon la connexion), puis cliquez sur **Utiliser**. C’est la seule opération, avec la mise à jour, qui utilise Internet ; elle ne transmet aucune donnée. Le modèle est enregistré dans le kit (`outils-integres/modeles`) : il voyage avec la clé USB.

Alternatives proposées dans le même catalogue : `qwen3.5:9b`, `qwen2.5:7b-instruct` (inclus), `gemma3:12b` (16 Go), `gemma3:27b` (24 Go). Un modèle inutile peut être supprimé pour libérer de la place. Détails et sources : [GRILLE_MODELES.md](GRILLE_MODELES.md).

- L’IA intégrée exploite automatiquement les cartes graphiques **NVIDIA**. Avec une autre carte graphique, elle fonctionne sur le processeur (plus lentement) : restez alors sur `ministral-3:3b` ou `ministral-3:8b`.
- Choisir un modèle plus gros que la mémoire vidéo ne bloque rien, mais le traitement devient beaucoup plus lent.
- Le premier traitement après le démarrage est plus long : le modèle se charge en mémoire.

## 5. Vérifier que tout fonctionne

1. Onglet **Accueil**, carte « Votre IA locale » : l’IA est prête ; onglet **Installation** : « Ollama (IA locale) » indique **Détecté**, et l’en-tête **« 100 % local / hors ligne »**.
2. Onglet **Installation** → bouton **Tester Ollama** : un message confirme la version et le nombre de modèles.
3. Onglet **1 Importer et anonymiser** → **Charger le jeu d’exemple fictif** → **Lancer le traitement** : six observations fictives traitées en une à deux minutes.

## 6. IA externe (facultatif, désactivée par défaut)

Le kit peut, si vous l’autorisez, utiliser une IA en ligne (API Mistral, API compatible OpenAI, API Anthropic, ou votre abonnement Le Chat / ChatGPT / Claude par copier-coller) pour **analyser** uniquement des contributions **anonymisées de façon irréversible et validées**. Tout autre texte (original, pseudonymisé, ou saisi à la main) est refusé. Voir *Paramètres IA* et le guide d’usage. Tant que l’IA externe n’est pas autorisée, le navigateur bloque techniquement toute connexion vers Internet.

## 7. Dépannage

### L’IA locale ne démarre pas / « Ollama non détecté »
- Fermez la fenêtre noire, double-cliquez sur `arreter.bat`, puis relancez `demarrer.bat`.
- Vérifiez que le dossier `outils-integres\ollama` existe et contient `ollama.exe` (sinon le kit a été mal copié : lancez `autres-outils\verifier-integrite.bat`).
- Un antivirus peut bloquer `ollama.exe` lors du premier lancement : autorisez-le ou demandez à votre service informatique.

### Le traitement est trop lent
- Choisissez un modèle plus petit (*Paramètres IA* → *Modèle local* → `ministral-3:3b`).
- Fermez les logiciels gourmands ; travaillez depuis une copie du kit sur l’ordinateur plutôt que depuis la clé USB.

### Mémoire insuffisante (ordinateur qui rame, message d’erreur de l’IA)
- Modèle plus petit ; fermez les autres applications ; `arreter.bat` puis redémarrage.

### Port déjà utilisé
- « port 3030 déjà utilisé » : le kit est sans doute déjà ouvert ; allez sur `http://localhost:3030`.
- L’IA intégrée utilise le port 11435 ; un Ollama déjà installé sur le poste (port 11434) n’est pas gêné et n’est pas utilisé.

### L’application ne s’ouvre pas dans le navigateur
- Ouvrez vous-même votre navigateur à l’adresse `http://localhost:3030`.
- La page affiche « Vitrine » : vous êtes sur le site de démonstration en ligne, pas sur le kit ; utilisez `demarrer.bat`.

### Message sur les scripts désactivés
- Le démarrage de secours prend le relais automatiquement. Si rien ne démarre, contactez votre service informatique : le kit n’essaie pas de contourner ses stratégies de sécurité.

## 8. Mettre à jour le kit

L’onglet **Mise à jour** indique la version installée et la dernière version publiée. Il vérifie automatiquement une fois par jour (si le poste a Internet ; vous pouvez désactiver cette vérification) et affiche une pastille « nouvelle version » sur l’onglet quand une mise à jour existe.

### Installer une mise à jour depuis l’application

Sous Windows, avec Internet, à partir de la version 3.16.0 :

1. Onglet **Mise à jour** : cliquez sur **Vérifier maintenant**, puis, si une nouvelle version est annoncée, sur **⬇ Installer la mise à jour maintenant** et confirmez.
2. Une fenêtre **« Mise à jour du kit »** s’ouvre et montre l’avancement : le kit s’arrête, la nouvelle version est préparée dans un **nouveau dossier** `kit-campus-iales-v<version>` (comme ci-dessous), puis **elle démarre toute seule**. Ne fermez pas l’onglet de l’application : **il se recharge sur la nouvelle version** (comptez quelques minutes).
3. L’icône **« Observ’IA »** du Bureau ouvre désormais la nouvelle version.
4. En cas de problème (pas d’Internet, disque plein…), **rien n’est modifié** : l’ancienne version redémarre et la fenêtre de mise à jour garde le message d’erreur jusqu’à ce que vous la fermiez.

### Installer une mise à jour à la main

Pour les versions antérieures à 3.16.0, ou si le bouton n’est pas disponible :

1. Arrêtez le kit (bouton **Arrêter le kit**) et fermez l’onglet du navigateur.
2. Dans le dossier du kit, ouvrez **`autres-outils`** et double-cliquez sur **`mettre-a-jour.bat`** (kits antérieurs à 3.5.0 : ce fichier est à la racine), puis répondez **O**.
3. Le programme arrête le kit et crée **un nouveau dossier** `kit-campus-iales-v<version>` à côté de l’ancien : fichiers inchangés repris de l’ancienne version, fichiers modifiés **téléchargés depuis le site officiel** et contrôlés un par un (somme SHA-256), **copie** de vos données (`donnees/`), **déplacement** de l’IA intégrée (`outils-integres/`, plusieurs Go : instantané sur le même disque). L’espace disque est vérifié avant de commencer ; en cas de problème, rien n’est modifié.
4. Lancez `demarrer.bat` **depuis le nouveau dossier** (ou le raccourci du Bureau, remis à jour automatiquement) : la nouvelle version s’affiche dans l’en-tête.
5. L’ancien dossier n’est pas supprimé (un fichier `ANCIENNE-VERSION-LISEZMOI.txt` y rappelle où se trouve la nouvelle version). Après vérification, **supprimez-le vous-même**.

Pour garder l’ancienne version entièrement fonctionnelle (IA comprise), lancez la mise à jour avec copie de l’IA au lieu du déplacement — plus long et double l’espace occupé : `powershell -ExecutionPolicy Bypass -File application\kit\mettre-a-jour.ps1 -Kit . -CopierOutils` depuis le dossier du kit.

**Depuis une version 3.4 ou antérieure** : l’ancien programme de mise à jour installe encore la version 3.5.0 *dans le même dossier* (comme auparavant) ; les mises à jour suivantes créeront un nouveau dossier.

**Sans Internet** : demandez au référent le paquet « application » de la nouvelle version ; créez un dossier `kit-campus-iales-v<version>`, décompressez-y le paquet, puis copiez-y `donnees/` et déplacez-y `outils-integres/` depuis l’ancien dossier.

## 9. Désinstallation propre

**Avant tout**, supprimez les dossiers de travail dont vous n’avez plus besoin : menu **« 📁 Dossier de travail »** en haut de l’écran, choisissez le dossier, puis **🗑 Supprimer** (après avoir exporté ce que vous voulez garder). Si vous avez conservé un tableau de correspondance chiffré, détruisez-le (onglet **1 Importer et anonymiser**).

**Kit installé avec l’installateur :**
1. *Paramètres Windows › Applications › Applications installées* : choisissez **Observ’IA — Campus IAlès**, puis **Désinstaller**.
2. Le kit est arrêté, les programmes et l’icône du Bureau sont retirés. **Les dossiers `donnees` sont conservés** (vos dossiers de travail) dans `%LOCALAPPDATA%\Kit Campus IAles` : supprimez ce dossier vous-même si vous n’en avez plus besoin, puis videz la corbeille.

**Kit copié sans installateur :**
1. Fermez la fenêtre noire, double-cliquez sur `arreter.bat`.
2. Supprimez le dossier du kit (y compris `donnees/` et `outils-integres/`, qui contient les modèles) et videz la corbeille. Rien d’autre n’a été installé sur l’ordinateur.

**Dans les deux cas — navigateur** : effacez les données du site `localhost:3030` (préférences, clés d’API éventuellement mémorisées) — Edge/Chrome : *Paramètres → Confidentialité → Données de sites* ; Firefox : *Paramètres → Vie privée → Cookies et données de sites → Gérer les données*.

## 10. Rappels de protection des données

- Avant tout partage des fichiers de l’enquête, **supprimez ou masquez les données personnelles non nécessaires** ; anonymisez ce qui doit être diffusé.
- **Ne chargez jamais d’observations nominatives dans un service en ligne** (IA, traduction, stockage, messagerie grand public).
- Conservez l’original nominatif dans un espace sécurisé, et purgez le dossier `donnees/` à la clôture du dossier.
- Pour en savoir plus : onglet **Guide d’usage** ([GUIDE_USAGE_ANONYMISATION.md](GUIDE_USAGE_ANONYMISATION.md)).

## Annexe — Installer Ollama soi-même (paquet léger, macOS, Linux)

Le kit complet n’existe que pour Windows. Avec le paquet léger (« application » seule), sous macOS ou sous Linux, installez Ollama et un modèle (Internet nécessaire une seule fois) :

- **Windows** : [ollama.com/download/windows](https://ollama.com/download/windows) (installation dans votre profil, sans droits d’administrateur).
- **macOS** : [ollama.com/download/mac](https://ollama.com/download/mac) ; glissez Ollama dans *Applications* et lancez-le. Premier lancement du kit : clic droit sur `demarrer.command` → *Ouvrir*.
- **Linux** : `curl -fsSL https://ollama.com/install.sh | sh` (commande officielle, [ollama.com/download/linux](https://ollama.com/download/linux)).
- Puis, dans un terminal : `ollama pull ministral-3:8b` (ou `ministral-3:3b` pour un petit ordinateur), et démarrez le kit avec `demarrer.bat`, `demarrer.command` ou `demarrer.sh`.
- Sous macOS et Linux, le kit utilise Node.js s’il est installé, sinon Python 3 (sur macOS récent, la commande `python3` propose son installation).
- **Open WebUI** (facultatif) : interface de conversation pour Ollama, [docs.openwebui.com](https://docs.openwebui.com/getting-started/quick-start/) (`pip install open-webui` puis `open-webui serve`, adresse `http://localhost:8080`, Python 3.11 ou 3.12). Le kit n’en a pas besoin ; s’il est utilisé, n’y relier que des modèles locaux.
