# Journal des versions — Kit « Analyse des observations » (Campus IAlès)

## 3.4.0 — 04/12/2026 — Rapport communicable : Word, PDF, HTML ; fiche de l’enquête contrôlée ; thèmes d’affichage

**Trois formats d’export du rapport de synthèse**
- **PDF** en un clic : produit sur le poste par Edge ou Chrome en mode sans interface (aucune installation, aucun envoi), A4 avec page de garde et pages numérotées. Hors kit ou sans navigateur compatible, l’aperçu s’ouvre pour « Enregistrer au format PDF ».
- **Word (.docx)** modifiable : styles de titres (volet de navigation, table des matières Word), tableaux dont l’en-tête se répète à chaque page, graphiques en images haute définition, en-tête et pied de page « Page X / Y », page de garde sans en-tête.
- **HTML** autonome, inchangé, et aperçu pour impression.

**Document plus facile à communiquer**
- Références regroupées en plages (« O1 à O13 », « E8 à E11 ») ; les longues listes du corps du rapport sont abrégées et renvoient au nouvel **index des contributions** (annexe D : par thème, par position, par canal). La traçabilité devient l’annexe E.
- Page de garde enrichie : nature de l’enquête, communes, arrêté, décision de désignation, commissaire enquêteur (civilité, qualité, coordonnées sur option) et destinataires (autorité organisatrice, tribunal administratif). Mention « document provisoire » tant que la fiche est incomplète.

**Fiche de l’enquête et contrôles**
- Fiche structurée : objet, nature, évaluation environnementale, communes, siège, dates d’ouverture et de clôture, permanences, modalités, autorité organisatrice, arrêté (n° et date), maître d’ouvrage, tribunal administratif, n° et date de la décision, commissaire enquêteur et coordonnées, lieu et date du rapport. Les anciennes saisies (3.3) sont reprises automatiquement.
- Contrôles affichés avant export (✗ à corriger, ⚠ point d’attention, ✓ conforme) : champs obligatoires, format du n° de décision (E24000123/34), courriel et téléphone, chronologie désignation → arrêté → ouverture → clôture → rapport, durée minimale de 15 ou 30 jours (L.123-9), avis 15 jours avant l’ouverture (L.123-10, R.123-11), échéances du procès-verbal de synthèse (R.123-18) et délai de 30 jours du rapport (L.123-15), contributions datées hors période, dépouillement partiel.

**Affichage**
- Bouton de thème dans l’en-tête : clair, gris (intermédiaire, moins éblouissant) ou sombre ; choix mémorisé, réglage du système appliqué par défaut.

## 3.3.0 — 04/12/2026 — Rapport de synthèse des observations

**Rapport destiné à l’autorité organisatrice et au tribunal administratif**
- Onglet « Export des contributions » : rapport A4 imprimable et enregistrable en PDF (ou fichier HTML autonome), établi à partir de la seule version traitée des contributions, sans avis sur le projet.
- Contenu : page de garde, sommaire, note méthodologique (données personnelles, rôle de l’IA, l’enquête n’est pas un référendum), cadre de l’enquête, participation (chiffres clés, canaux, chronologie jour par jour, permanences), méthode de dépouillement, positions exprimées, analyse thématique avec croisement thèmes × positions, projet de procès-verbal de synthèse (questions dédoublonnées par thème avec colonnes de réponse et d’appréciation), points à vérifier, demandes du public, bloc de signature.
- Annexes exhaustives : tableau de toutes les contributions, fiches détaillées avec texte intégral, grille thématique (mots-clés), traçabilité (modèle d’IA, dates d’analyse, empreinte SHA-256 des données).
- 5 graphiques vectoriels (nets à l’impression), en-têtes et pieds de page numérotés, tableaux répétant leur en-tête d’une page à l’autre.
- Références de l’enquête saisies une fois et mémorisées ; champs manquants signalés « à compléter ».

**Synthèse globale conservée**
- La synthèse globale de l’IA est désormais enregistrée (navigateur et dossier `donnees` du kit) et reprise dans le rapport.

## 3.2.0 — 03/12/2026 — Mise à jour intégrée et modèles selon la carte graphique

**Toujours la dernière version**
- Nouvel onglet « Mise à jour » : version installée, dernière version publiée, nouveautés ; vérification automatique une fois par jour (désactivable) et pastille « nouvelle version » sur l’onglet.
- Nouveau `mettre-a-jour.bat` : télécharge uniquement les fichiers modifiés depuis le site officiel, contrôle chaque somme SHA-256, remplace l’application avec retour automatique à l’ancienne version en cas d’échec. Les dossiers `donnees` et `outils-integres` ne sont jamais modifiés.
- `manifeste.json` publié avec le site (version, nouveautés, liste des fichiers et sommes SHA-256). Seule adresse Internet autorisée par défaut dans la politique de sécurité du kit ; aucune donnée n’est envoyée.

**Modèle d’IA adapté à la carte graphique**
- Paliers selon la mémoire vidéo NVIDIA : sans carte → `ministral-3:3b` ; 8 Go → `ministral-3:8b` ; 16 Go → `ministral-3:14b` ; 24 Go → `mistral-small3.2:24b` (diagnostic Windows, macOS et Linux mis à jour).
- Onglet « Installation » › « Modèles d’IA de ce poste » : catalogue classé par carte graphique (modèle conseillé mis en évidence), téléchargement en un clic avec barre de progression et contrôle de l’espace disque, utilisation et suppression d’un modèle.

**Guide d’usage**
- La vidéo de sensibilisation affiche une image d’accueil (titre de l’atelier) au lieu d’un écran noir.

## 3.1.0 — 15/11/2026 — Kit complet sans installation (Campus IAlès)

**Aucune installation pour le commissaire enquêteur**
- Kit complet Windows : Ollama 0.40.16 portable, modèles `ministral-3:3b`, `ministral-3:8b`, `qwen3.5:9b`, `qwen2.5:7b-instruct`, Node.js 26.13.1 et Python 3.14.10 portables, dans `outils-integres/`.
- L’IA intégrée démarre sur un port dédié (11435) avec ses propres modèles, sans toucher à un Ollama déjà installé.
- Modèle choisi automatiquement selon le diagnostic de l’ordinateur (sauf choix manuel).
- Démarrage de secours sans PowerShell (Node.js ou Python inclus) ; `arreter.bat` libère la mémoire ; `verifier-integrite.bat` contrôle les sommes SHA-256 de tous les fichiers.
- Distribution sous forme de dossier prêt à copier (clé USB ou disque d’au moins 32 Go) ; paquet léger « application » pour les mises à jour.

**IA externe**
- Réservée aux contributions anonymisées de façon irréversible et validées (et au registre de démonstration anonymisé) : un texte saisi librement n’est plus jamais envoyé à une IA externe.

**Identité Campus IAlès**
- Bandeau « Campus IAlès en Occitanie — « IAlès » – Université populaire de l’intelligence artificielle », logo de l’association et photo d’Alès (le Gardon et son vieux pont, Krzysztof Golik, CC BY-SA 4.0).

**Vidéo de sensibilisation**
- Vidéo de l’atelier CCE-LR (3 min 50) intégrée ; plan détaillé des séquences. Sous-titres et transcription intégrale du commentaire à produire.

## 3.0.0 — 15/11/2026 — Kit autonome local

**Distribution**
- Kit autonome versionné (archive ZIP + somme SHA-256) : `application/` (code, remplacé à chaque mise à jour) et `donnees/` (données de l’utilisateur, conservées).
- Démarrage en double-clic : `demarrer.bat` (Windows), `demarrer.command` (macOS), `demarrer.sh` (Linux) ; diagnostic de l’ordinateur, démarrage d’Ollama, ouverture automatique du navigateur sur `http://localhost:3030`.
- Serveur local sans installation : PowerShell intégré (Windows), Node.js ou Python 3 (macOS/Linux) ; même API, mêmes tests de sécurité.
- Politique de sécurité (CSP) : aucune connexion hors du poste ; IA externe uniquement si autorisée explicitement.

**Nouveaux onglets**
- Accueil : état du poste (version, mode hors ligne, Ollama, modèle, configuration, IA externe).
- Anonymiser / Pseudonymiser : traitement local par Ollama en trois étapes (détection, remplacement, contrôle qualité), lots de 10 à 20, reprise, journal, rapport, relecture humaine, contrôle par sondage, tableau de correspondance chiffré (AES-GCM), purge.
- Export des contributions : CSV préconisé (UTF-8 BOM, « ; »), XLSX, JSON, TXT (fichier unique ou un par contribution) ; données nominatives exclues par défaut.
- Installation et Guide d’usage : guides intégrés, imprimables et en version autonome ; diagnostic ; emplacement de la vidéo de sensibilisation avec sous-titres et transcription.

**IA externe (nouveau, désactivée par défaut)**
- API Mistral, API compatible OpenAI, API Anthropic, abonnement par copier-coller assisté.
- Garde-fous : seulement le registre de démonstration ou les observations anonymisées **et validées** ; contrôle des identifiants directs pour un texte libre ; autorisation en deux étapes.

**Corrections**
- Le registre de démonstration est déplacé de `donnees/observations.js` vers `registre/observations.js` (le dossier `donnees/` est réservé aux données de l’utilisateur).
- Suppression du serveur `serveur/server.js` et de `lancer-local.bat`, remplacés par le kit.

## 2.1.0 — 15/11/2026
- Analyse avec un modèle local (Ollama, Open WebUI), détection automatique, réglages anti-répétition.

## 2.0.0 — 15/11/2026
- Analyse IA dans le navigateur (clé Mistral), analyse en lot, synthèse globale, exports.
- Correctif d’anonymisation : la suppression des civilités effaçait le « m » initial de tous les mots ; registre régénéré.

## 1.x — 11/2026
- Prototype : démonstration sans IA, registre anonymisé, serveur Node.js relais vers Mistral.
