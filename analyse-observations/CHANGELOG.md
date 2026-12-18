# Journal des versions — Kit « Analyse des observations » (Campus IAlès)

## 3.27.0 — 2026-12-18

- **Menus « Chapitres » : un clic sur le chapitre 1 remonte tout en haut de l’application** (bandeau, onglets et début de la page), dans les pages de travail comme dans les guides. Dans les guides, un clic rapide sur un autre chapitre n’est plus ramené au chapitre précédent.
- **Réunions publiques : compte rendu professionnel, avec page de garde.** Le projet rédigé par l’IA locale suit sept parties (cadre, déroulement, présentation du projet, thèmes, questions et réponses, points à approfondir, clôture) et une annexe des interventions versées. Il se télécharge en **PDF** ou en **Word**, ou s’imprime depuis l’aperçu, avec **la même page de garde que le procès-verbal** (référence du TA, objet, date et lieu, autorité, responsable du projet, chiffres clés, commissaire enquêteur), reprise de la fiche de l’enquête du dossier de travail, et un pied de page sur chaque page.
- **Aucune intervention du public oubliée** dans le compte rendu : chacune reçoit une référence (P1, P2…) transmise à l’IA, et celles qu’elle n’aurait pas résumées sont reprises, marquées « [à résumer] », avec leur heure réelle.
- **Nouvelle case « Citer les associations et organismes »** (cochée par défaut) : décochée, ils deviennent « une association » (petite association locale).
- **Réunions publiques : découpage en interventions revu.** La transcription est coupée aux fins de phrase suivies d’un court silence (0,8 s) et non plus seulement après 2 s de silence, avec une coupure de sécurité pour les longs passages : un enregistrement réel de 8 minutes donne 13 interventions au lieu d’une. Une transcription déjà faite d’un seul tenant est recoupée au clic sur « Découper » (confirmation si le texte a été corrigé).
- **Bouton « ✂ Couper ici »** sous la transcription : place une coupure au curseur, sans manipulation au clavier.
- **Message après le découpage** : nombre d’interventions trouvées, ou conseil s’il n’y en a qu’une.
- **« ✦ Proposer qui parle (IA locale) »** : l’IA du poste propose pour chaque intervention public, maître d’ouvrage, commissaire enquêteur ou autre, d’après le contenu (elle ne reconnaît pas les voix). Les propositions sont marquées « ✦ IA » et restent à vérifier ; un rôle choisi à la main n’est jamais remplacé.
- **Liste compacte des interventions**, sur le modèle du PV finalisé : tableau de bord (interventions, public et cochées, maître d’ouvrage · commissaire · autre, rôles à vérifier), filtres (à vérifier, par rôle, cochées) et recherche, une ligne par intervention et une seule ouverte à la fois. Relecture enchaînée « ✓ Confirmé — suivante à vérifier », confirmation groupée des rôles proposés, « Cocher toutes les interventions du public », « Tout décocher » et « Fusionner avec la suivante ». Essai sur une réunion fictive de 200 interventions : 198 rôles justes proposés par l’IA locale en 3 minutes.
- **Personnes qui se présentent** : « Proposer qui parle » repère le nom déclaré (et l’association) et pré-remplit « Nom déclaré » (✦, à vérifier ; jamais un nom absent du texte) ; filtre « Avec un nom déclaré » et menu « Intervenant » ; rappel au versement du nombre d’interventions nommées, pseudonymisées à l’étape 1.
- **Compte rendu sans noms par défaut** : case « Citer les noms déclarés » (décochée) ; les noms sont masqués avant l’envoi à l’IA locale et retirés du projet ensuite (« un participant ») ; un nom de famille seul n’est masqué qu’avec sa majuscule, pour ne pas effacer un mot courant (« blanc », « fictif »).
- **« ⤓ Regrouper les prises de parole d’un même orateur »** : réunit les interventions consécutives de même rôle sans autre nom déclaré (enregistrement fictif : 20 morceaux → les 11 prises de parole réelles).
- **Transcription : silence de début retiré.** Whisper sautait toute la première prise de parole quand un fichier commençait par quelques secondes de silence ; ce silence est désormais retiré de chaque partie avant la transcription, horodatages conservés.

## 3.26.0 — 2026-12-17

- **Dossiers de travail** : menu « 📁 Dossier de travail » dans le bandeau, avec la liste des dossiers par leur nom et leur avancement, et l’exemple fictif. Toute l’application suit le dossier choisi. Boutons Nouveau, Renommer, Supprimer. Chaque dossier garde ses observations, sa version protégée, son analyse, sa fiche, ses questions et le PV finalisé (dossier « donnees » du kit). Un import dans un dossier déjà rempli propose un nouveau dossier au lieu de remplacer. Le dossier existant est repris automatiquement à la première ouverture.
- Procès-verbal (2.1) et export : le dossier de travail remplace le choix « Contributions ».
- **Revue de cohérence de toute l’application** :
  - **Import dans l’exemple fictif impossible** : si l’exemple est ouvert, Observ’IA propose de créer le dossier de l’enquête, puis l’import reprend aussitôt dans ce nouveau dossier (auparavant, les observations importées étaient perdues au changement de dossier). Même reprise quand on choisit « Créer un nouveau dossier » à l’import.
  - **Accueil** : « Où en êtes-vous ? » rappelle le dossier de travail et suit l’exemple fictif (déjà anonymisé) ; étapes renommées « Importer et anonymiser » et « Procès-verbal » ; la carte « Nouveautés » résume la dernière version ; relance par l’icône « Observ’IA ».
  - **« Vider ce dossier de travail »** (ancien « Purger ») : vide seulement le dossier ouvert (synthèse comprise), le garde dans la liste avec sa fiche, et ne bascule plus le dépouillement sur l’exemple ; indisponible pour l’exemple fictif.
  - **Procès-verbaux** : le nom du tribunal administratif n’est plus doublé si la fiche contient « Tribunal administratif de … » (page de garde, désignation, signature) ; « d’Orléans » plutôt que « de Orléans ». Contrôles et conseils renvoient à l’onglet 2 « Dépouiller ».
  - **Installateur, mise à jour, transcription, vérification du kit** : le contrôle SHA-256 des fichiers téléchargés ne dépend plus de la commande Get-FileHash (absente quand Windows PowerShell est lancé depuis PowerShell 7, ce qui arrêtait l’installation à l’étape 2) ; les scripts ne chargent que les modules de Windows PowerShell.
  - **Installateur** : l’IA locale lancée pour télécharger le modèle n’a plus ses messages capturés sans être lus (risque de blocage du téléchargement sur une connexion lente).
  - **Export TXT** : l’en-tête indique le contenu et le dossier de travail au lieu d’un nom technique.
  - Anciens noms d’onglets (« Anonymiser / Pseudonymiser », « Mon dossier », « Export des contributions ») corrigés dans les messages, les guides, LISEZMOI et le rapport d’anonymisation ; aperçu PDF décrit tel qu’il fonctionne ; identifiant HTML en double corrigé.
- **Réunions publiques — « Verser au dossier » demande le dossier de destination** : le dossier ouvert est proposé, un autre dossier ou un nouveau dossier peut être choisi ; le nom du dossier est rappelé ; l’exemple fictif ne reçoit plus d’interventions réelles ; ouverture proposée du dossier choisi.
- **Dépouiller suit aussi le dossier de travail** : le choix « Observations à analyser » disparaît ; l’onglet rappelle le dossier analysé et son nombre d’observations protégées.
- **Guide d’usage réécrit dans l’ordre du travail** (chapitre 9 « Du dossier au procès-verbal ») : dossier de travail, import et anonymisation, dépouillement, fiche de l’enquête (pièces), procès-verbal, courriel au maître d’ouvrage, PV finalisé, enquête sans observation, export. Noms d’onglets et de boutons mis à jour partout.
- **Guide d’installation** : l’installateur passe en premier (où le télécharger, les cinq étapes, coordonnées du commissaire enquêteur, reprise après coupure, emplacement hors OneDrive) ; l’installation par copie du dossier devient la solution de secours (§ 3 bis) ; désinstallation par les Paramètres Windows, dossiers de travail conservés.

## 3.25.2 — 2026-12-17

- **Export des contributions limité à deux contenus** : « Les observations du public — version protégée » et « Le résultat de l’analyse par l’IA ». L’export des observations originales nominatives et ceux du jeu d’exemple fictif sont retirés ; les six formats de fichier sont conservés.

## 3.25.1 — 2026-12-17

- **Export des contributions : « Que voulez-vous exporter ? »** — la liste déroulante devient des cartes explicites : « Les observations du public — version protégée » (le choix habituel), « Le résultat de l’analyse par l’IA », « Les observations originales, avec les noms » (usage personnel). Chaque carte dit à quoi sert le fichier et combien de lignes il contiendra ; le jeu d’exemple fictif est rangé à part. Options reformulées.

## 3.25.0 — 2026-12-17

- **Courrier du commissaire enquêteur au maître d’ouvrage lu avec les autres pièces** : le bouton devient « 📄 Choisir les pièces de l’enquête… ». Le courrier (règles de conduite de l’enquête) est reconnu ; permanences et réunion publique y sont repérées, l’IA locale y lit publicité, registres et modalités. La date du courrier n’est pas prise pour celle de l’arrêté. Test sur un courrier fictif.
- **Nouvelle rubrique « Réunion(s) publique(s) »** dans la fiche (groupe « L’enquête »), reprise dans le cadre de l’enquête et le déroulement du procès-verbal.

## 3.24.1 — 2026-12-17

- **Aperçu / impression des procès-verbaux dans une fenêtre intégrée** à Observ’IA (cadre de la page), avec « Imprimer / enregistrer en PDF » et un sélecteur PV / annexes : plus d’onglet ni de téléchargement HTML, quel que soit le navigateur.
- **Courriel au maître d’ouvrage adapté à la carte** : « procès-verbal de synthèse » (carte 2) ou « procès-verbal de fin d’enquête » (carte 3) dans l’objet, le texte et les pièces jointes.

## 3.24.0 — 2026-12-17

- **Courriel d’envoi du PV au maître d’ouvrage** : bouton « ✉ Préparer le courriel au maître d’ouvrage » (cartes 2 et 3). Texte pré-rempli depuis la fiche (objet, clôture, échéance de 15 jours, nombre de questions, coordonnées du CE) qui demande de répondre directement dans le Word joint, sans modifier les tableaux, et de renvoyer le Word et le PDF signé. Copie ou ouverture dans la messagerie du poste ; rien n’est envoyé par Observ’IA.

## 3.23.0 — 2026-12-17

- **Fiche de l’enquête remplie à partir des pièces** : bouton « 📄 Choisir l’arrêté et la décision du TA… » (PDF ou Word). Le texte est extrait sur le poste (nouveau module js/documents-enquete.js, sans aucun envoi) ; numéros, dates, durée, siège, permanences, registre dématérialisé, tribunal et commissaire désigné sont repérés automatiquement ; l’IA locale peut compléter l’objet, la nature, le responsable du projet, les modalités et la publicité. Le commissaire enquêteur relit et coche les valeurs à reprendre. Tests sur documents fictifs (tests/test_documents.js).
- Encadré « Par où commencer ? » : formats d’import des observations corrigés (Excel, CSV, export du registre dématérialisé, texte).

## 3.22.0 — 2026-12-17

- **Procès-verbal de synthèse sans observation du public** : quand l’enquête n’a reçu aucune contribution, le procès-verbal (PDF, Word, HTML, et PV finalisé) est établi après confirmation : préambule constatant l’absence d’observation (art. R.123-18), cadre et déroulement de l’enquête, tableau à zéro par canal de dépôt, questions éventuelles du commissaire enquêteur (CE1, CE2…), double signature. Auparavant, l’export était refusé.
- **Fiche de l’enquête** : nouveau groupe « Déroulement de l’enquête » (publicité, registres papier, registre dématérialisé, nombre de permanences, fréquentation, clôture des registres).
- Figures et tableaux des procès-verbaux numérotés sans trou, dans l’ordre du document.
- **Boutons nettement reconnaissables** : fond coloré, bordure franche, ombre et léger soulèvement au survol, dans les trois thèmes ; le bouton principal de chaque étape est plein (cyan en thème sombre). Le bouton d’import devient « 📂 Choisir le fichier des observations… ».
- **Navigation plus lisible** : onglets de la barre latérale plus grands, sous-titres explicites (« Importer et anonymiser — les observations du public », « Dépouiller — analyser par l’IA locale »…), onglet actif marqué d’un liseré. Les blocs repliables (questions au maître d’ouvrage, avis institutionnels, journal, liste de contrôle, réglages…) deviennent des bandeaux cliquables avec une flèche et la mention « Afficher » / « Masquer ». En tête de l’onglet d’import, un encadré « Par où commencer ? » et un bouton **« 📥 Importer les observations »**.
- **Onglet « Procès-verbal de synthèse » : sous-chapitres numérotés et visibles** dans les quatre cartes et dans le menu « Chapitres » (2.1 Contributions et présentation, 2.2 Fiche de l’enquête, 2.3 Questions au maître d’ouvrage, 2.4 Contrôle avant communication, 2.5 Télécharger… ; 4.1 Mémoire en réponse… 4.4 Validation et téléchargement). La fiche de l’enquête passe avant les questions ; ses groupes sont mieux signalés.

## 3.21.0 — 2026-12-17

- **PV de synthèse finalisé lisible, même avec plus de 130 questions** : tableau de bord (réponses du maître d’ouvrage, questions examinées, appréciations, réponses à vérifier, avec barres de progression) ; filtres (à traiter, sans réponse, avec réponse, à vérifier, examinées), choix du thème et recherche ; liste compacte regroupée par thème, une seule question ouverte à la fois ; boutons « Question suivante à traiter » et « ✓ Examinée — question suivante » ; action groupée « Marquer examinées les questions qui ont une réponse » (avec confirmation).
- **Repérage des réponses à vérifier** : réponses absentes, très courtes ou réduites à un renvoi signalées automatiquement ; l’IA locale (Ollama uniquement, rien n’est envoyé en ligne) signale en lot les réponses partielles ou hors sujet, avec reprise après interruption. Simple aide à la relecture : l’appréciation reste celle du commissaire enquêteur.

## 3.20.0 — 2026-12-17

- **Nouveau nom : Observ’IA — analyse des observations.** Le nom s’affiche sur l’écran d’ouverture, le bandeau, l’onglet du navigateur, l’installateur, les guides et les documents produits ; « Campus IAlès » reste en signature. L’icône du Bureau s’appelle désormais « Observ’IA » : l’ancienne icône « Analyse des observations — IAlès » est remplacée automatiquement au lancement suivant. Les dossiers du kit gardent leur nom (kit-campus-iales-v…) pour que les mises à jour continuent de fonctionner.

## 3.19.0 — 2026-12-17

- **Vos coordonnées de commissaire enquêteur, saisies une fois** : l’installateur demande civilité, prénom et nom (obligatoire), qualité, adresse, téléphone et courriel, et si les coordonnées doivent figurer sur la page de garde. Elles sont enregistrées sur le poste (donnees/profil-ce.json) et pré-remplissent la fiche de chaque enquête : nom et coordonnées sur la page de garde, nom en pied de page des procès-verbaux. Toute modification dans la fiche (groupe « Commissaire enquêteur ») met le profil à jour.
- **Word** : les coordonnées s’affichent ligne par ligne sous « Établi par » sur la page de garde, comme dans le PDF.

## 3.18.1 — 2026-12-17

- **Icône du Bureau toujours présente** : si l’icône « Analyse des observations — IAlès » a disparu du Bureau, le kit la recrée à son lancement suivant (auparavant, une icône effacée n’était plus jamais recréée automatiquement).

## 3.18.0 — 2026-12-17

- **« Procès-verbal de synthèse » partout dans l’application** : l’onglet « Rapport et exports » devient « Procès-verbal de synthèse » (accueil, avancement, accès rapides, guide, messages). « Rapport » ne désigne plus que le rapport d’enquête du commissaire enquêteur.
- **Nouveau : procès-verbal de fin d’enquête, au modèle de la compagnie.** Préambule (R.123-18, réponse sous 15 jours), 1. Statistiques, 2. Analyse des observations, 3. Observations par thème, 4. Thèmes par contribution, 5. Synthèse par thème, 6. Questions au maître d’ouvrage par thème, 7. Observations du commissaire enquêteur (CE1, CE2…), double signature. En PDF, Word (modifiable) et HTML ; le Word complété par le maître d’ouvrage s’importe dans le PV finalisé.
- **Sommaire professionnel à trois niveaux, avec numéros de page**, dans tous les procès-verbaux. PDF : numéros calculés automatiquement (deuxième passage d’après les signets du PDF). Word : vraie table des matières Word, mise à jour à l’ouverture. Les questions au maître d’ouvrage sont regroupées par thème (6.2.1, 6.2.2…).
- **Word : même page de garde que le PDF** (bande bleu nuit « Enquête publique », dates, référence du tribunal administratif, tableau d’informations, chiffres clés, « Établi par » et destinataires), sur une page à part sans en-tête ni pied de page. Les majuscules gardent leurs accents.
- **Pied de page** : document · référence du tribunal administratif · « Commissaire enquêteur : … » · Page x / y, dans le PDF comme dans le Word.
- **Sommaire à trois niveaux dans tous les chapitres** (sous-parties numérotées automatiquement : 2.1, 2.2… ; 6.2.1…) et **saut de page après le sommaire**.
- **Questions transmises au maître d’ouvrage au choix du commissaire enquêteur** : compteur « Questions transmises : x sur y » et bouton « Choisir les questions transmises » dans chaque carte ; case par thème ; « Ne rien transmettre (puis cocher) » pour partir d’une liste vide. Seules les questions cochées figurent dans les procès-verbaux.
- **Aucun paragraphe coupé entre deux pages** (ni ligne de tableau, figure, encadré, signature) ; un thème, un groupe de questions ou un tableau court reste sur une même page ; un tableau long continue page suivante avec son en-tête répété ; titres jamais isolés en bas de page. Pied de page : document, référence du tribunal administratif, commissaire enquêteur.

## 3.17.1 — 2026-12-16

- **Correctif : les onglets Installation, Réunions publiques, Questions juridiques, Territoire, Guide d’usage et Mise à jour s’affichaient vides en 3.17.0.** Une balise de la carte « Procès-verbal de synthèse » n’était pas refermée : ces onglets se retrouvaient à l’intérieur de l’onglet Rapport. Un test automatique vérifie désormais que chaque onglet est bien indépendant.

## 3.17.0 — 2026-12-16

- **« Procès-verbal de synthèse »** remplace « rapport de synthèse » partout où il désignait le document remis au maître d’ouvrage (onglet Rapport, document, guide). Le document précise la consigne de réponse (15 jours, réponse datée et signée en PDF et en Word, question par question ou par thème), ne garde qu’une colonne « Réponse du maître d’ouvrage » à compléter et porte une double signature (remise et réception).
- **Nouveau : procès-verbal de synthèse finalisé.** Après le mémoire en réponse, le commissaire enquêteur importe le Word complété par le maître d’ouvrage (ou colle ses réponses), ajoute son appréciation, coche chaque question « Examinée », puis valide. Le PV finalisé (PDF, Word, HTML) reprend chaque question avec la réponse et l’appréciation ; il est prêt à être joint au rapport d’enquête. Sans validation, il porte la mention « Projet — en attente de validation ».
- **Présentation haut de gamme des procès-verbaux.** Nouvelle page de garde (bandeau bleu nuit « Enquête publique » avec les dates, référence du tribunal administratif en cartouche, titre en grand, chiffres clés), et nouvelle page **« Tableau de bord de l’enquête »** à la manière d’un tableau Power BI : six indicateurs (contributions, durée, permanences, avis défavorables, thèmes, questions) et six visuels (positions, thèmes, chronologie, canaux, questions par thème ou taux de réponse du maître d’ouvrage, carte thèmes × positions). Titres de chapitres soulignés d’un filet or. Le tableau de bord figure aussi dans le Word.

## 3.16.2 — 2026-12-15

- **Mise à jour plus claire** : quand une nouvelle version est annoncée, le bouton « Installer la mise à jour maintenant » apparaît en haut de l’onglet, sous le message « cliquez sur Installer ». La procédure « Installer à la main » (dossier autres-outils) n’est plus affichée sur les postes où le bouton fonctionne ; elle réapparaît seulement si le bouton échoue.

## 3.16.1 — 2026-12-15

- **Cas vécu n° 1** (Questions juridiques) : ses huit parties sont numérotées C1.1 à C1.8, comme les sous-chapitres du guide, et figurent dans le menu « Chapitres » ; un clic ouvre le cas à la bonne partie.

## 3.16.0 — 2026-12-15

- **Mise à jour depuis l’application** (Windows) : onglet « Mise à jour », bouton « Installer la mise à jour maintenant ». Une fenêtre « Mise à jour du kit » montre l’avancement : le kit s’arrête, la nouvelle version est préparée dans un nouveau dossier (fichiers contrôlés par SHA-256, données copiées, IA intégrée déplacée), puis elle démarre toute seule et la page ouverte se recharge sur la nouvelle version. En cas d’échec, l’ancienne version, intacte, redémarre et la fenêtre garde le message d’erreur. La procédure à la main reste disponible.
- **Icône de l’application sur le Bureau** : « Analyse des observations — IAlès », avec le logo IAlès, ouvre directement l’application d’un double-clic. Elle est créée au premier démarrage (une seule fois : supprimée, elle n’est pas recréée) et, après une mise à jour, ouvre automatiquement la nouvelle version. Bouton « Mettre l’icône de l’application sur le Bureau » dans Mise à jour › Réglages.
- **Bandeau photo d’Alès** préservé en haut de toutes les pages (le Gardon, le vieux pont et la ville bien visibles), au-dessus de la bande bleu nuit qui reste fixée en haut ; photo plus présente sur l’écran de lancement.
- **Vidéo de sensibilisation** à la taille de l’écran : pleine largeur, sans dépasser la hauteur de la fenêtre (grand écran comme téléphone).
- **Menu « Chapitres » du Guide et de l’Installation** : même carte que sur les autres pages, sous-chapitres toujours affichés sous leur chapitre (Installation : dépannage 7.1 à 7.6, mise à jour 8.1 et 8.2) ; un clic sur un sous-chapitre amène exactement à son titre, même pendant le chargement des illustrations.
- **Sous-chapitres repliables** dans tous les menus « Chapitres » (bouton ▾ / ▸), numéros de sous-chapitre à la couleur de leur chapitre.
- **Chapitres de la vidéo de sensibilisation** sous le lecteur : 8 séquences numérotées avec leur minutage ; un clic place la vidéo au début de la séquence, la séquence en cours est surlignée.
- **Plan détaillé de la vidéo** : bandeau dépliable bien visible ; ses parties (Séquences, Lien avec le kit…) numérotées comme les chapitres du guide.
- Le bouton de mise à jour n’existe qu’à partir de cette version : pour passer d’une version antérieure à la 3.16.0, utilisez une dernière fois « autres-outils\mettre-a-jour.bat ».

## 3.15.0 — 15/12/2026 — Charte graphique commune Campus IAlès

- Nouvelle présentation reprise de GMAO Pilot 2, commune aux applications Campus IAlès (feuille de style `charte-iales.css`) : bandeau bleu nuit compact avec le logo dans un cadre blanc, fond gris clair, cartes blanches avec liseré de couleur, barre latérale blanche par rubriques, onglet actif surligné en cyan, en-têtes de tableaux en petites capitales, polices Segoe UI et Bahnschrift. Le thème sombre passe aux tons bleu nuit.
- Téléphone et tablette en portrait : la barre latérale se replie derrière un bouton ☰ et s’ouvre par-dessus le contenu (fermeture en touchant à côté, avec Échap ou en choisissant un onglet) ; les cartes s’empilent sur une colonne et les tableaux larges défilent dans leur cadre.
- Écran d’accueil animé, comme GMAO Pilot 2 : réseau de points lumineux sur la photo d’Alès, hexagone « IA » qui tourne, boutons « Entrer dans le kit » et « Guide d’usage ». Il s’affiche à l’ouverture du kit (une fois par session) ; le logo de l’en-tête le rouvre. Sans animation si Windows demande de réduire les animations.
- Grands écrans : le contenu occupe toute la largeur disponible, au lieu d’une colonne centrée étroite.
- Vidéo de sensibilisation centrée.
- Barre latérale façon « Parc équipements » de GMAO : rubriques ▸ en capitales, pastilles carrées colorées pour chaque onglet (rouge, orange, bleu pour les trois étapes ; vert quand une étape est faite), sous-titres gris, onglet actif sur fond bleu pâle et texte bleu. Les sommaires des guides suivent le même principe (numéro de partie dans une pastille colorée).
- Couleurs du tableau « Ordres de travail » de GMAO sur toutes les pages : étiquettes pleines (sarcelle, orange, rouge, or), fiches de relecture, formats d’export et modèles d’IA en cartes blanches à bord gauche coloré, questions au maître d’ouvrage groupées sous des en-têtes en capitales, références en chasse fixe.
- Cases à cocher des options d’export : texte collé à la case.
- Guides : un clic dans le sommaire arrête le titre juste sous le bandeau (il n’est plus coupé en haut de la page). Les titres des parties sont plus grands, dans un bandeau avec la pastille numérotée et la couleur du sommaire ; les sous-titres portent une barre orange.
- Barre latérale : les étapes gardent leur numéro (1, 2, 3) une fois faites ; la pastille passe au vert au lieu d’afficher ✓.
- Changer d’onglet ramène en haut de la page.
- Infographies des guides responsives : elles suivent la largeur de la colonne sur grand écran (et ne dépassent plus la hauteur de l’écran), tiennent dans la largeur d’un téléphone ; un clic les ouvre en grand dans un nouvel onglet.
- Tableaux mis en évidence, façon classeur Excel : cadre ombré, en-tête bleu nuit à liseré cyan qui reste visible au défilement, quadrillage, lignes alternées, ligne survolée surlignée.
- Même surbrillance pour tous les champs, sur toutes les pages et dans les fenêtres (Paramètres IA…) : au survol de la souris, bordure bleue (cyan en thème sombre), halo léger et fond légèrement éclairci ; pendant la saisie, halo plus marqué.
- Champs de saisie relevés sur toutes les pages (fiche de l’enquête, réunions, questions juridiques, territoire, filtres…) : bordure de 2 px, légère ombre portée, flèche bien visible sur les listes déroulantes. Les anciennes règles qui gardaient une bordure fine sont neutralisées.
- Territoire : cartes des sites à liseré de couleur (comme les indicateurs GMAO), nom du site dans une étiquette, bouton « Ouvrir ↗ » bleu nuit à trait cyan (cyan en thème sombre), légère élévation au survol.
- Champs de saisie bien visibles dans les trois thèmes : fond blanc (bleu nuit profond en thème sombre), bordure plus épaisse et plus contrastée, bordure foncée au survol, halo bleu (cyan en thème sombre) quand on écrit dedans ; libellés en gras ; cases à cocher plus grandes, à la couleur du kit.
- Sous-chapitres bien distincts : numérotés 5.1, 5.2… dans une étiquette à la couleur de leur chapitre, soulignés d’un filet ; dans les sommaires, ils apparaissent en retrait sous leur chapitre (dépliés pour le chapitre en cours de lecture ou au survol). Guide d’usage, guide d’installation et pages de travail.
- Sommaire « Chapitres » sur les pages Anonymiser, Dépouiller, Rapport, Réunions publiques, Questions juridiques et Mise à jour : chaque carte devient un chapitre numéroté (pastille colorée comme dans le Guide), un clic amène au titre sous le bandeau, le chapitre en cours est surligné. Colonne fixe à gauche sur grand écran, repliée au-dessus du contenu sur tablette et téléphone.
- Page Mise à jour retravaillée : quatre chapitres (État de votre kit, Nouveautés, Installer une mise à jour, Réglages), tuiles d’état façon indicateurs GMAO, quatre étapes d’installation en cartes numérotées.
- Le design de l’accueil s’applique à toutes les pages : liseré de couleur en alternance sur chaque carte, boutons au style des « Accès rapides » (tuile claire, bordure bleue au survol).
- Sommaire des guides : un clic amène directement au titre de la partie, juste sous le bandeau, sans changer d’onglet ; la partie en cours de lecture est surlignée en cyan, comme dans la barre latérale ; les titres des parties portent la barre orange des cartes.
- Couleurs chaudes de GMAO : liseré dégradé sous le bandeau, liseré de couleur propre à chaque carte de l’accueil (bleu, sarcelle, or, orange, vert, violet), petite barre orange devant les titres, jauges orange et sarcelle, icônes colorées. Le thème « Gris » passe à un gris neutre doux, sans dominante bleue.
- Guide d’usage et guide d’installation : sommaire fixe à gauche et texte en pleine largeur sur grand écran ; sommaire au-dessus du texte sur tablette et téléphone.
- Le grand bandeau photo d’Alès est remplacé par le bandeau bleu nuit (la photo reste en fond de l’écran d’accueil).

## 3.14.0 — 15/12/2026 — Retours des commissaires enquêteurs : enregistrements fiabilisés et corrections

- **Erreur « Impossible d’écrire le dossier données (503) » et données perdues** : quand un autre programme verrouille un fichier (synchronisation OneDrive, antivirus), le kit l’écrit désormais sur place au bout d’une demi-seconde au lieu d’échouer. Le message indique la cause et précise que les dernières modifications ne sont pas enregistrées.
- **Kit placé dans un dossier synchronisé** (OneDrive, Dropbox, Google Drive, iCloud) : avertissement sur l’accueil et dans la fenêtre du kit. Les observations nominatives y seraient copiées dans le cloud. Le guide d’installation conseille désormais `C:\Kit Campus IAles` au lieu de « Documents ».
- Journal des actions : heure de l’ordinateur (et non plus l’heure universelle, en retard d’une heure en hiver).
- Anonymiser : « Garder le nom des organismes » est coché par défaut (le RGPD ne protège que les personnes physiques). Quand ces choix sont verrouillés après le premier traitement, un message l’explique et indique comment les changer.
- Import : le bouton « Modèle Publilégal » n’apparaît que pour un export Publilégal reconnu.
- Rapport et Word : les rubriques vides des fiches (résumé neutre, demandes, questions, points à vérifier) ne sont plus affichées ; sans résumé neutre, un extrait du texte est donné.
- Dépouillement : si le modèle n’a pas produit de résumé neutre, il lui est redemandé aussitôt (requête courte).
- Classeur Excel : colonnes « Déposant » (pseudonyme) et « Contributions du déposant », pour rapprocher les contributions d’une même personne déposées sur plusieurs canaux ; colonnes « Localisation du déposant », « Emplacement concerné », « Référence parcellaire » et « Pièces jointes » quand elles sont renseignées.
- Onglet Installation : le guide d’installation passe en tête ; l’état du poste et le diagnostic sont repliés dans « Informations techniques ».
- La fenêtre noire du kit démarre réduite dans la barre des tâches.
- Procès-verbal de synthèse : option « présenté par thème » (cochée par défaut). En tête du chapitre 6, pour chaque thème, les 5 idées principales au plus (demandes et questions les plus fréquentes) avec les numéros des contributions.

## 3.13.0 — 10/12/2026 — Transcription des réunions installée en un clic

- Réunions publiques : bouton **« Installer la transcription sur ce poste »** (Windows). Le kit télécharge le programme officiel whisper.cpp et le modèle `large-v3-turbo`, contrôle leur somme SHA-256, les installe dans `outils-integres\whisper` et démarre la transcription. Aucune commande ni adresse à saisir ; jauge d’avancement, reprise après interruption.
- La transcription démarre ensuite **avec le kit** (comme l’IA locale), n’écoute que sur ce poste (127.0.0.1:8910) et s’arrête avec lui ; les mises à jour la conservent.
- Transcription : les mots coupés entre deux segments sont recollés ; la durée affichée pour un fichier audio ouvert est la durée réelle.
- Les réglages manuels du moteur restent disponibles (« Réglages avancés »), pour macOS, Linux ou un autre moteur local.

## 3.12.1 — 09/12/2026 — Échéance du mémoire en réponse ; découpage de l’enregistrement vérifié

- Accueil, « Prochaines échéances » : ajout du **mémoire en réponse** du maître d’ouvrage (15 jours après le procès-verbal de synthèse, R.123-18).
- Réunions publiques : le découpage automatique de l’enregistrement en parties (pour la transcription) a été vérifié avec une pause en cours d’enregistrement ; réglage de la durée des parties accessible aux tests.

## 3.12.0 — 09/12/2026 — Réunions publiques : projet de compte rendu par l’IA locale

- Onglet « Réunions publiques », nouvelle étape **5. Préparer le compte rendu** : l’IA **locale** lit la transcription corrigée (par tranches, quelle que soit la durée de la réunion) et rédige un **projet** structuré — organisation de la réunion (avec la mention de l’annonce d’enregistrement), thèmes abordés, questions et observations du public avec les réponses apportées, autres points, clôture.
- Seules les personnes dont le commissaire enquêteur a noté le **nom déclaré** sont nommées ; les autres restent « un participant ».
- Projet modifiable, conservé sur le poste, téléchargeable en **Word (.docx)** ou en texte (.md).
- Guide d’usage, § 11 : étape 5.

## 3.11.0 — 09/12/2026 — Territoire du projet : cartes, urbanisme, risques, avis

- Nouvel onglet **« Territoire »** (« Outils du commissaire ») : à partir de la commune (proposée d’après l’objet de l’enquête) et, si vous les avez, des coordonnées du site, ouverture en un clic de **cartes.gouv.fr** (photographie aérienne et parcelles, centrées sur le site ; le Géoportail a fermé), du **Géoportail de l’urbanisme** (PLU, servitudes, centré sur le site), de **projets-environnement.gouv.fr** (études d’impact et avis de l’autorité environnementale de la commune), de la **MRAe**, de **Géorisques**, de **cadastre.gouv.fr** et de **data.gouv.fr**.
- Le kit n’interroge aucun de ces sites : seul le clic du commissaire enquêteur les ouvre. Adresses vérifiées le 09/12/2026.
- Accueil : le Territoire rejoint la carte « Outils du commissaire ». Guide d’usage : nouveau § 13.

## 3.10.0 — 09/12/2026 — Questions juridiques, échéances de l’enquête sur l’accueil

- Nouvel onglet **« Questions juridiques »** (« Outils du commissaire ») :
  - première analyse d’une question par l’**IA locale** (réponse brève, analyse, textes et jurisprudence cités, points à vérifier, recherches proposées), avec un avertissement constant : **à vérifier sur Légifrance** ;
  - refus d’une question qui contient visiblement un nom, un téléphone ou un courriel ;
  - liens de recherche **Légifrance** et **jurisprudence administrative** ;
  - **textes de référence** (enquête publique, participation du public, L.181-10-1, CRPA, RGPD, archives) ;
  - **cas vécus** de la compagnie lisibles dans le kit ;
  - questions conservées sur le poste, export en Markdown.
- **Accueil** : nouvelles cartes **« Prochaines échéances »** (procès-verbal de synthèse à 8 jours, rapport à 30 jours après la clôture, d’après la fiche de l’enquête), **« Outils du commissaire »** et **« Nouveautés »**.
- Guide d’usage : nouveau § 12.

## 3.9.0 — 09/12/2026 — Réunions publiques : enregistrer, transcrire sur le poste, analyser

- Nouvel onglet **« Réunions publiques »** (barre de gauche, « Outils du commissaire »), en quatre étapes :
  1. **Préparer** : date, lieu, participants, texte d’**annonce** à lire au public (modèle issu du cas vécu n° 1), case « annonce lue » ;
  2. **Enregistrer** sur le poste (compteur, niveau du micro, pause, mention **● REC** dans la barre de gauche, écran maintenu allumé), ou **ouvrir un fichier audio** de dictaphone ; enregistrement du fichier audio dans le dossier de votre choix ;
  3. **Transcrire sur le poste** avec Whisper (whisper.cpp, ou moteur local compatible OpenAI), par parties de 5 minutes, avec jauge et **reprise** après interruption ; phrases parasites de Whisper filtrées ; import possible d’une transcription .txt, .srt ou .vtt ;
  4. **Découper** en interventions (qui parle, nom déclaré, à verser ou non) et **verser au dossier** : les interventions du public deviennent des observations (`RP-AAAAMMJJ-nn`, provenance « Réunion publique (oral) ») qui passent par l’anonymisation puis le dépouillement.
- **Le son ne quitte jamais le poste** : il reste en mémoire jusqu’à ce que vous l’enregistriez ; toute adresse de moteur de transcription qui n’est pas sur ce poste est refusée, même si une IA externe est autorisée.
- Guide d’usage : nouveau § 11 (déroulé et installation du moteur de transcription).

## 3.8.1 — 09/12/2026 — Le bandeau photo sur tous les onglets

- Le grand bandeau (photo d’Alès, logo IAlès, titre) reste affiché sur **chaque onglet**, plus seulement sur l’Accueil : c’est plus agréable. Sur les pages de travail, il est un peu moins haut, car aucune carte n’y est posée.

## 3.8.0 — 09/12/2026 — Nouvelle présentation : barre de navigation, accueil « Votre enquête en cours »

- **Plus d’onglets qui débordent** : la navigation passe dans une **barre latérale gauche**, toujours visible, qui suit le parcours de l’enquête — **1 Anonymiser, 2 Dépouiller, 3 Rapport et exports** (étape terminée cochée en vert) —, puis l’aide (guide, installation, mise à jour). Sur tablette ou petite fenêtre, elle passe en haut de la page, sur plusieurs lignes, sans défilement.
- **Accueil** : grand bandeau photo (Alès, le Gardon et son vieux pont) avec le **logo IAlès bien visible** ; carte **« Votre enquête en cours »** posée sur la photo, avec l’avancement des trois étapes et un bouton **« Reprendre »** qui mène à ce qui reste à faire ; accès rapides ; **conseil du jour** (« Le saviez-vous ? »).
- **Pages de travail** : bandeau réduit à une bande fine (logo, nom de l’enquête, état de l’IA, réglages) pour laisser la place au contenu.
- Guide d’usage mis à jour (nouveaux noms de la navigation).
- Documentation : premier **cas vécu** pour la compagnie — enregistrement audio d’une réunion publique (consultation L.181-10-1) : communication, mise en ligne, effet du compte rendu (`docs/cas-vecus/`), projet de réponse à faire valider.

## 3.7.1 — 05/12/2026 — Confirmations : plus de « ne pourra pas être annulée » à tort

- La confirmation « Autoriser l’IA externe » indiquait « Cette action ne pourra pas être annulée », alors que l’autorisation se retire à tout moment (« Paramètres IA » › « Désactiver l’IA externe »). Le texte le dit désormais, en rappelant que les textes déjà envoyés restent soumis aux conditions du fournisseur. Même correction pour l’export de données nominatives. La mention reste pour les actions réellement définitives (anonymisation irréversible, destruction du tableau de correspondance, purge du dossier).

## 3.7.0 — 05/12/2026 — Tout réanalyser avec le moteur choisi (Mistral…)

- Onglet Dépouillement par l’IA, nouveau bouton **« ↻ Tout réanalyser avec le moteur choisi »** : reprend l’ensemble des contributions avec le moteur sélectionné dans « Paramètres IA » — typiquement l’API Mistral après un premier passage avec l’IA locale, pour des fiches mieux analysées et mieux formulées. Les analyses actuelles restent en place jusqu’à leur remplacement ; après une interruption, un nouveau clic ne reprend que les contributions pas encore traitées par ce moteur. Confirmation préalable (nombre de contributions, moteur, coût possible) et invitation à relancer la synthèse globale à la fin.
- IA externe : les contributions non anonymisées ou non validées sont écartées d’emblée (et signalées) au lieu d’interrompre tout le lot.

## 3.6.2 — 05/12/2026 — Plus de fausses erreurs « 404 » au démarrage

- Au démarrage, le kit cherche ses fichiers de travail (diagnostic, synthèses globales) ; tant qu’ils n’existent pas, le serveur répondait « 404 – introuvable », affiché en rouge dans la console du navigateur. Il répond désormais « pas encore créé » (204), sans message d’erreur. Aucun changement pour l’utilisateur ; serveurs Node, Python et PowerShell.

## 3.6.1 — 04/12/2026 — Synthèse globale : réponse de l’IA mal formée réparée

- « Synthèse globale impossible : Expected ',' or ']' after array element in JSON… » : la réponse de l’IA (modèle local ou copier-coller depuis un abonnement) contenait un défaut de format. Le kit répare désormais automatiquement les défauts courants — virgule manquante entre deux éléments, virgule en trop, guillemets non échappés dans un texte, retour à la ligne dans un texte, réponse coupée avant la fin — pour la synthèse comme pour les analyses. Si la réparation échoue, le message invite à relancer (un nouvel essai suffit en général).

## 3.6.0 — 04/12/2026 — Rapport et annexes séparés, choix des questions au maître d’ouvrage, classeur Excel d’analyse, guide des onglets

**Rapport de synthèse**
- Les contributions passent dans un **document annexe séparé** (« Annexes — Contributions du public » : tableau récapitulatif, fiches détaillées, index) ; le rapport ne garde que l’analyse par thèmes. Chaque référence (« O12 ») est un **lien** vers sa fiche dans le document annexe, et un encart relie les deux documents (HTML et Word : liens cliquables si les deux fichiers sont dans le même dossier ; PDF : nom du document cité). Option pour revenir au document unique.
- **Questions au maître d’ouvrage au choix** : liste par thème des questions relevées par l’IA, à retenir ou écarter une à une (« Tout retenir », « Tout écarter »), et ajout de questions du commissaire enquêteur. Seules les questions retenues figurent dans le projet de procès-verbal de synthèse ; le choix est mémorisé.

**Classeur Excel d’analyse** (nouveau, onglet Export et sous le rapport)
- Tableau de bord (chiffres clés, graphiques des positions, thèmes, canaux et chronologie), croisement thèmes × positions avec code couleur et graphique, tableaux filtrables des contributions et des thèmes, **deux tableaux croisés dynamiques**, feuille des questions au maître d’ouvrage (retenue Oui/Non, réponse, appréciation), méthode et traçabilité. L’ancien export devient « XLSX simple ».

**Guide d’usage**
- Nouvelle section « Se repérer : à quoi sert chaque onglet » (tableau et parcours type en cinq étapes) ; rapport et annexes, choix des questions et classeur Excel documentés.

## 3.5.1 — 04/12/2026 — Avis des mairies conservés tels quels ; options d’anonymisation lisibles

- **Avis institutionnels** (mairies, collectivités, services de l’État, chambres consulaires…) : reconnus à l’import d’après l’organisme, la typologie ou l’auteur, et **conservés tels quels** — nom du maire et coordonnées compris — sur décision du commissaire enquêteur (option cochée par défaut). La liste s’affiche sous l’aperçu de l’import : décochez un avis pour le traiter comme une contribution ordinaire, ou ajoutez-en un par sa référence. Ces avis ne passent pas par l’IA (traitement plus rapide) ; le rapport de traitement indique leur nombre.
- Les cases à cocher de l’onglet Anonymiser s’affichaient en colonnes, avec des phrases coupées : texte remis d’un seul tenant.
- Libellés simplifiés : « Garder le nom des organismes », « Garder le nom de la rue, sans le numéro », « Conserver un tableau de correspondance chiffré », chacun avec une explication courte.

## 3.5.0 — 04/12/2026 — Retours des commissaires enquêteurs : import Publilégal, options d’anonymisation, mise à jour dans un nouveau dossier

**Mise à jour sans écraser l’ancienne version**
- `mettre-a-jour.bat` installe désormais la nouvelle version dans un **nouveau dossier** `kit-campus-iales-v<version>`, à côté de l’ancien : fichiers contrôlés (SHA-256), **données copiées**, IA intégrée **déplacée** (instantané ; option `-CopierOutils` pour la copier). Espace disque vérifié, rien n’est modifié en cas d’échec ; l’ancien dossier est conservé et se supprime à la main.
- Racine du kit simplifiée : `demarrer.bat` et `arreter.bat` ; mise à jour et vérification dans `autres-outils/`.
- Kits 3.4 et antérieurs : leur ancien programme installe encore la 3.5.0 dans le même dossier ; les mises à jour suivantes créeront un nouveau dossier.

**Fiabilité**
- Erreur « écriture impossible dans le dossier données (500) » corrigée (purge, analyse en lot, clés USB) : écritures mises en file d’attente et réessayées quand Windows verrouille un fichier (antivirus, indexation) ; fichiers temporaires orphelins nettoyés au démarrage.
- Synthèses manquantes : les variantes de champs renvoyées par les petits modèles (« synthèse », « résumé », « thèmes »…) sont acceptées ; si la synthèse manque malgré tout, le tableau montre le début du texte traité.
- La synthèse globale ne peut plus interrompre une analyse en lot : elle est disponible à la fin du lot.
- Analyse plus rapide sur les ordinateurs sans carte graphique : contexte du modèle réduit pour les observations courtes ; **temps restant estimé** pendant le lot.

**Import des observations**
- **Excel (.xlsx)** et CSV enregistrés en **ANSI** (Windows-1252) en plus de l’UTF-8 : accents conservés, colonne « Référence » reconnue.
- **Correspondance des colonnes** à la manière de CADEPOTE : fenêtre de choix, détection automatique et modèle **Publilégal** (ID unique, date de dépôt, nom + prénom, organisme, adresse / ville / code postal, objet, texte, pièces jointes, référence parcellaire, emplacement, thématique déclarée, provenance, typologie). Seul le texte est obligatoire ; adresse IP et données de suivi ne sont jamais importées ; des pièces jointes, seul le nombre est conservé.
- Consignes d’import claires ; l’onglet de dépouillement explique que son bouton recharge des analyses (JSON), l’import des observations se faisant dans « Anonymiser ».

**Anonymisation**
- Options : **conserver les personnes morales** ; **localisation à la rue ou au lieu-dit, sans numéro** (zones inondables, bruit…).
- Profil **« enquête parcellaire »** : noms et parcelles conservés, coordonnées masquées, avertissement « jamais en ligne », IA externe refusée, export et rapport signalés nominatifs.
- **Regroupement par contributeur** (pseudonymisation) : contributions d’une même personne tous canaux confondus, fusion manuelle de deux pseudonymes.
- Relecture : organisme, localisation, emplacement et parcelle traités sont affichés avec le texte.

**Ergonomie**
- Accueil allégé : choix du modèle d’IA et bouton **« Arrêter le kit »** (serveur et IA intégrée, mémoire libérée) ; l’état technique du poste passe dans l’onglet Installation.
- L’onglet « Analyse des observations » devient **« Dépouillement par l’IA »**, avec une explication en quatre étapes.
- Fiche d’analyse lisible (listes à puces, texte traité joint, thème déclaré par le contributeur à côté des thèmes de l’IA) ; « Copier la fiche » remplace « Copier le tableau ».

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
