# Guide d’usage d’Observ’IA : du dossier au procès-verbal

> Campus IAlès — pour le commissaire enquêteur. Version du kit : 3.27.0 — références vérifiées le 15/11/2026.
> Ce guide est un outil pédagogique ; il ne remplace ni les textes ni l’avis du délégué à la protection des données de l’autorité organisatrice.

## Se repérer : à quoi sert chaque onglet

Observ’IA s’ouvre dans votre navigateur. **En haut de l’écran**, le menu **« 📁 Dossier de travail »** indique l’enquête sur laquelle vous travaillez : choisissez-le d’abord (un dossier par enquête ; « ➕ Nouveau » pour une nouvelle enquête). La **barre de navigation, à gauche**, suit l’ordre du travail : **1 Importer et anonymiser, 2 Dépouiller, 3 Procès-verbal** ; une étape terminée est cochée en vert. En bas de la barre : l’aide (guide, installation, mise à jour).

| Onglet | À quoi il sert | Quand l’utiliser |
|---|---|---|
| **Accueil** | Point de départ : **« Votre enquête en cours »** (avancement des trois étapes et bouton **« Reprendre »**, qui mène à ce qui reste à faire), **prochaines échéances** (procès-verbal de synthèse, mémoire en réponse, remise du rapport, calculées d’après la fiche de l’enquête), accès rapides, conseil du jour, nouveautés, état de l’IA locale, bouton « Arrêter le kit ». | À chaque ouverture : un clic sur « Reprendre » suffit. |
| **1 Importer et anonymiser** | Importer le fichier des observations (Excel, CSV, export Publilégal…) et **retirer les données personnelles** : noms, adresses, téléphones, courriels. Relecture humaine, regroupement par contributeur. | **Toujours en premier.** Aucune autre étape ne travaille sur les textes d’origine. |
| **2 Dépouiller** (par l’IA) | L’IA lit chaque contribution **déjà traitée** du dossier de travail et propose une fiche : position (favorable, défavorable…), thèmes, synthèse neutre, demandes, questions au maître d’ouvrage. Puis une **synthèse globale**. | Après l’anonymisation ou la pseudonymisation de tout le dossier. |
| **3 Procès-verbal** | Fiche de l’enquête (remplie à partir de l’arrêté, de la décision du TA et de votre courrier au maître d’ouvrage), **questions au maître d’ouvrage**, **procès-verbal de synthèse** (PDF, Word, HTML) ou **de fin d’enquête** (modèle de la compagnie), courriel d’envoi au maître d’ouvrage, **PV finalisé** avec ses réponses, export des observations (CSV, Excel, JSON, TXT) et **classeur Excel d’analyse**. | Après le dépouillement, puis à réception du mémoire en réponse. |
| **Installation** | État du poste, diagnostic, modèles d’IA disponibles, guide d’installation. | En cas de problème (IA « indisponible », lenteur) ou pour changer de modèle. |
| **Réunions publiques** (outils du commissaire) | Enregistrer une réunion publique **sur ce poste**, la **transcrire sur ce poste**, découper la transcription en interventions et **verser** celles du public au dossier, pour qu’elles soient anonymisées et dépouillées comme les observations écrites. Voir § 11. | Avant, pendant et après chaque réunion publique. |
| **Questions juridiques** (outils du commissaire) | Poser une question de procédure : première analyse par l’IA **locale**, recherches préparées sur Légifrance et dans la jurisprudence administrative, textes de référence, **cas vécus** de la compagnie. Voir § 12. | Quand un point de droit se pose pendant l’enquête. |
| **Territoire** (outils du commissaire) | Ouvrir en un clic les sites publics utiles sur la commune ou le site du projet : carte et parcelles (cartes.gouv.fr), urbanisme, projets soumis à étude d’impact, avis de la MRAe, Géorisques, cadastre, data.gouv.fr. Voir § 13. | Pour préparer la visite des lieux et vérifier le contexte du dossier. |
| **Guide d’usage** | Ce guide et la vidéo de sensibilisation. | Pour se former ou retrouver une règle. |
| **Mise à jour** | Vérifier s’il existe une nouvelle version et l’installer (la nouvelle version s’installe dans un nouveau dossier, l’ancienne est conservée). | De temps en temps (connexion Internet nécessaire pour la vérification). |

**Le parcours type :**

1. **Accueil** : vérifiez que « Votre IA locale » est prête ; ensuite, « Reprendre » vous guide d’étape en étape.
2. **Dossier de travail** (en haut) : choisissez l’enquête, ou « ➕ Nouveau » pour en commencer une.
3. **1 Importer et anonymiser** : choisissez le traitement, importez le fichier, lancez le traitement, relisez les observations « À vérifier » et validez, regroupez les contributions d’une même personne.
4. **2 Dépouiller** : « Analyser les observations restantes », relisez quelques fiches (« Détail »), puis lancez la **synthèse globale**.
5. **3 Procès-verbal** : remplissez la **fiche de l’enquête** (bouton « Choisir les pièces de l’enquête… »), choisissez les **questions** pour le maître d’ouvrage, téléchargez le **procès-verbal** et envoyez-le avec le **courriel** préparé.
6. À réception du mémoire en réponse : **PV finalisé** (import du Word, relecture, validation), à joindre au rapport.

Le détail de chaque étape est au **chapitre 9**.

> Le bouton **⚙ Paramètres IA** (en haut de la page) ouvre les **paramètres de l’IA** : moteur local utilisé et, seulement pour des contributions déjà anonymisées et validées, une IA externe.
> Vos travaux sont enregistrés au fur et à mesure : vous pouvez fermer le kit et reprendre plus tard là où vous en étiez.

## 1. Pourquoi c’est important

Les observations du public sont des **données personnelles** : nom, adresse, courriel, téléphone, mais aussi profession, parcelle, situation familiale, parfois **santé**. Le RGPD s’applique dès qu’une personne est **identifiée ou identifiable**, directement ou par recoupement.

Deux principes guident le kit :
- **minimisation** (RGPD, art. 5.1.c) : ne traiter et ne diffuser que ce qui est nécessaire ;
- **protection des données dès la conception et par défaut** (RGPD, art. 25) : tout se fait en local, l’IA externe est désactivée, l’export exclut les noms par défaut.

## 2. Définitions

| Opération | Ce que c’est | Réversible ? | Encore une donnée personnelle ? |
|---|---|---|---|
| **Suppression** | On retire l’information (le nom disparaît du texte). | Non, sauf si l’original est conservé | Le reste du texte peut encore identifier |
| **Masquage** | On remplace l’information par une balise neutre (`[PERSONNE]`) sans table de correspondance. | Non | Oui si des recoupements restent possibles |
| **Pseudonymisation** | On remplace les identifiants par des pseudonymes stables (`[PSEUDO-01]`) ; une table permet, si elle est conservée, de retrouver les personnes. | **Oui** (avec la table, ou par recoupement) | **Oui** |
| **Anonymisation irréversible** | On supprime les identifiants directs **et** on généralise les quasi-identifiants, de sorte qu’aucune ré-identification ne soit raisonnablement possible. | **Non** | **Non** (si elle est réussie) |

<!-- infographie: pseudo-anonym | Pseudonymiser pour travailler, anonymiser pour diffuser -->

**Textes de référence**
- **Donnée à caractère personnel** — RGPD, article 4, point 1 : toute information se rapportant à une personne physique identifiée ou identifiable, directement ou indirectement (nom, numéro d’identification, données de localisation, identifiant en ligne, éléments propres à son identité physique, économique, culturelle ou sociale…).
- **Pseudonymisation** — RGPD, article 4, point 5 : un traitement tel que les données ne peuvent plus être attribuées à une personne précise **sans informations supplémentaires**, à condition que ces informations soient **conservées séparément** et protégées.
- **Données anonymes** — RGPD, considérant 26 : le règlement ne s’applique pas aux informations anonymes, c’est-à-dire ne concernant pas une personne identifiée ou identifiable, compte tenu de **l’ensemble des moyens raisonnablement susceptibles d’être utilisés** pour identifier la personne.
- **Données de santé** — RGPD, article 9 : catégorie particulière de données, protection renforcée.
- **Critères de l’anonymisation** — avis 05/2014 du groupe de l’article 29 (WP216), repris par la CNIL : une anonymisation est robuste si elle empêche **l’individualisation** (isoler une personne), **la corrélation** (relier des ensembles de données concernant une même personne) et **l’inférence** (déduire une information sur une personne).
- **Pseudonymisation** — lignes directrices 01/2025 du Comité européen de la protection des données (version soumise à consultation publique en janvier 2025).

**Pour aller plus loin** (Internet nécessaire)
- RGPD (texte officiel) : [eur-lex.europa.eu](https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32016R0679)
- CNIL, « L’anonymisation de données personnelles » : [cnil.fr](https://www.cnil.fr/fr/technologies/lanonymisation-de-donnees-personnelles)
- CNIL, « Enjeux et avantages de l’anonymisation et de la pseudonymisation » : [cnil.fr](https://www.cnil.fr/fr/recherche-scientifique-hors-sante/enjeux-avantages-anonymisation-pseudonymisation)
- Avis 05/2014 du G29 sur les techniques d’anonymisation (WP216) : [ec.europa.eu](https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2014/wp216_fr.pdf)
- Lignes directrices 01/2025 du CEPD sur la pseudonymisation : [edpb.europa.eu](https://www.edpb.europa.eu/our-work-tools/documents/public-consultations/2025/guidelines-012025-pseudonymisation_en)

## 3. Quand pseudonymiser, quand anonymiser ?

**Pseudonymiser** (les données restent personnelles, à usage interne) :
- analyse interne des observations et aide à la rédaction du rapport ;
- utilisation d’outils d’IA **locaux** (Ollama) sur un texte débarrassé des noms ;
- travail en équipe restreinte, quand il faut pouvoir retrouver l’auteur (pour lui répondre, vérifier un doublon, relier plusieurs contributions d’une même personne).

**Anonymiser irréversiblement** (les données ne sont plus personnelles) :
- diffusion (annexe du rapport, publication) ;
- archivage de long terme ;
- partage avec des tiers (bureau d’études, services de l’État, maître d’ouvrage) ;
- transmission pour des travaux externes, **y compris l’usage d’une IA en ligne** (Exigence G du kit).

En cas de doute, **anonymisez** : c’est la protection maximale.

## 4. Mode d’emploi dans le kit

<!-- infographie: chaine-traitement | La chaîne de traitement d’une observation -->

1. Vérifiez le **dossier de travail** en haut de l’écran (« ➕ Nouveau » pour une nouvelle enquête, voir chapitre 9), puis, onglet **1 Importer et anonymiser**, choisissez le mode. Lisez l’avertissement affiché.
2. **Pseudonymisation** : cochez « Conserver un tableau de correspondance chiffré » **seulement** si vous aurez besoin de réidentifier ; choisissez alors une phrase de passe d’au moins 12 caractères, que vous conservez à part (elle n’est enregistrée nulle part).
3. **Anonymisation** : une confirmation en deux étapes vous demande d’attester que l’original est sauvegardé dans un espace sécurisé.
   - **Enquête parcellaire** (troisième profil) : les noms des propriétaires, adresses et références cadastrales sont **conservés** (objet même de l’enquête) ; seuls courriels, téléphones et numéros d’identification sont masqués, sans appel au modèle. Ces données restent pleinement personnelles : **jamais de publication en ligne**, jamais d’IA externe ; le rapport et l’export le rappellent.
   - Options (pseudonymisation et anonymisation) : **conserver les personnes morales** (associations, entreprises, collectivités, colonne « Organisme » — le RGPD ne protège que les personnes physiques ; vérifiez qu’aucun nom de personne n’y figure, ex. « EARL Dupont ») ; **localisation à la rue ou au lieu-dit, sans numéro** (« 3 chemin des Vignes, 30100 Alès » → « chemin des Vignes, Alès ») pour situer une observation (zone inondable, bruit…) sans désigner un logement.
   - **Avis des mairies et organismes publics** (option cochée par défaut) : les contributions reconnues comme venant d’une mairie, d’une collectivité ou d’un service public sont **conservées telles quelles** (nom du maire, coordonnées de l’organisme), sans passer par l’IA. Après l’import, la liste « Avis institutionnels » permet d’en décocher ou d’en ajouter un par sa référence. Si un avis cite des riverains par leur nom, décochez-le ou masquez ces noms en relecture.
4. **Importez** le fichier : **Excel (.xlsx)**, **CSV** (UTF-8 ou ANSI, séparateur ; , ou tabulation), JSON ou TXT. L’export **Publilégal** s’importe tel quel. Une fenêtre affiche la **correspondance des colonnes** reconnue (référence, date, auteur = nom + prénom, organisme, objet, texte, adresse / ville / code postal, emplacement, référence parcellaire, thématique déclarée, pièces jointes, provenance, typologie) : corrigez-la au besoin. **Seule la colonne du texte est obligatoire** ; référence, date et auteur sont recommandées. Les autres colonnes (adresse IP, état, réponse du MO…) ne sont jamais importées ; des pièces jointes, seul le nombre est conservé.
5. **Lancez le traitement** : par lots de 10 à 20, avec barre de progression ; vous pouvez interrompre et reprendre plus tard (le dossier est enregistré dans `donnees/`).
6. Pour chaque observation, le kit :
   1. repère les identifiants avec des règles (courriels, téléphones, adresses, parcelles, dates…) **et** le modèle local ;
   2. les remplace (`[PSEUDO-03]` ou `[PERSONNE]`, `[FONCTION]`, `courant mars 2024`, `[70-79 ANS]`…) ;
   3. fait **relire** le résultat par le modèle et par les règles pour repérer les oublis.
7. **Relecture humaine** : les observations « À vérifier » affichent les éléments douteux surlignés. Pour chacun : *Masquer*, ou *Ce n’est pas identifiant*. Vous pouvez aussi masquer un autre terme, modifier le texte, comparer avec l’original, puis **valider**.
8. **Contrôle par sondage** : tirez 5 observations au hasard et relisez-les entièrement, même si aucun doute n’a été signalé.
9. **Rapport de traitement** : téléchargeable en JSON ou en TXT. Il ne contient aucune donnée personnelle (comptes par type, mode, modèle, durées).
10. **Regrouper par contributeur** (pseudonymisation) : une même personne garde le même pseudonyme dans toutes ses contributions, quel que soit le canal (site, courriel, registre papier). Le tableau montre qui a déposé plusieurs contributions — pour ne pas compter plusieurs fois la même opinion. Si deux pseudonymes désignent la même personne (« J. Dupont » et « Jean Dupont » non rapprochés), choisissez « Même personne que… » puis **Fusionner** : les observations, les analyses déjà faites et le tableau de correspondance sont mis à jour.
11. **Export** (onglet **3 Procès-verbal**, carte « Export des contributions », voir chapitre 9) : préférez le **CSV** pour l’archivage. La colonne « auteur » est exclue par défaut. Le **classeur Excel d’analyse** (chapitre 10) sert au travail d’analyse.

## 5. Pièges à éviter

### Piège 1 — La ré-identification par recoupement
Une **combinaison** d’informations anodines suffit souvent à reconnaître quelqu’un : « *l’adjoint au maire, éleveur au lieu-dit des Crozes* », « *agricultrice de 72 ans, parcelle ZB 117* ». Dans une petite commune, profession + lieu + date désignent une seule personne. **Anonymiser, ce n’est pas seulement retirer les noms** : il faut aussi généraliser les quasi-identifiants (fonction, lieu précis, parcelle, date exacte, âge, nom d’exploitation, situation familiale rare).

<!-- infographie: recoupement | Le piège du recoupement -->

### Piège 2 — La fausse sécurité du simple remplacement des noms
Remplacer « Jeanne Martinet » par `[PERSONNE]` ne suffit pas si le texte dit encore « *j’habite en face de la parcelle ZB 117, mon mari est malade* ». Un texte pseudonymisé **reste une donnée personnelle** ; ne le traitez jamais comme anonyme.

### Piège 3 — Le modèle de langage peut se tromper
Un modèle d’IA peut **oublier** un identifiant (nom mal orthographié, surnom, nom dans une signature), **en inventer** ou remplacer de façon **incohérente** (deux pseudonymes pour une même personne). Le kit limite ces risques (règles complémentaires, contrôle qualité, rapprochement des variantes de noms), mais **la relecture humaine reste obligatoire** avant toute diffusion. Le contrôle par sondage est indispensable même quand rien n’est signalé.

### Piège 4 — La conservation inconsidérée du tableau de correspondance
Le tableau de correspondance permet de **tout réidentifier**. Ne le conservez que si c’est nécessaire, protégez-le (il est chiffré par le kit, mais la phrase de passe doit être gardée à part), ne l’envoyez jamais avec les données pseudonymisées, et **détruisez-le à la clôture du dossier** (bouton *Détruire le tableau de correspondance*, confirmation en deux étapes).

### Piège 5 — Les traces résiduelles
Des données peuvent subsister : dossier `donnees/` du kit (dossier de travail avec les originaux, journal), dossier *Téléchargements* (exports), historique et cache du navigateur, corbeille, copies sur clé USB, synchronisations en ligne (OneDrive, Dropbox), historique d’Open WebUI si vous l’utilisez. À la clôture : **purgez le dossier de travail**, videz les téléchargements et la corbeille, effacez les données du site `localhost:3030` dans le navigateur. Le journal du kit ne contient pas de données personnelles, mais il est purgeable.

### Piège 6 — L’anonymisation appliquée par erreur sans sauvegarde de l’original
L’anonymisation est **définitive**. Si la version nominative n’a pas été sauvegardée ailleurs, vous ne pourrez plus répondre à un contributeur, vérifier un doublon ou justifier un décompte. **Sauvegardez l’original dans un espace sécurisé avant de lancer l’anonymisation** (le kit vous le fait confirmer).

### Piège 7 — Confondre anonymisation et chiffrement
Un fichier **chiffré** (protégé par mot de passe) contient toujours toutes les données personnelles : quiconque a la clé y accède. Le chiffrement protège la **confidentialité** ; il ne rend **pas** les données anonymes. Inversement, un fichier anonymisé n’a pas besoin d’être chiffré pour être diffusé.

### Piège 8 — Envoyer des données pseudonymisées à une IA en ligne
Les données pseudonymisées **restent personnelles** : les envoyer à un service d’IA en ligne (API ou abonnement) est un transfert de données personnelles vers un tiers. Le kit le **refuse** : seules les contributions **anonymisées de façon irréversible et validées** (ou le registre de démonstration) peuvent être confiées à une IA externe, et seulement si vous avez autorisé l’IA externe sur le poste.

## 6. Liste de contrôle avant diffusion d’un fichier anonymisé

- [ ] Toutes les observations sont au statut **« validée »**.
- [ ] Les cas douteux ont été relus **un par un**.
- [ ] Un **contrôle par sondage** a porté sur au moins 5 observations (davantage pour un gros dossier).
- [ ] Aucun **recoupement** possible : fonction + commune + date, nom d’exploitation, parcelle, âge, situation familiale rare, information de santé.
- [ ] Les **pièces jointes** et métadonnées (auteur du fichier, propriétés) ne contiennent pas de nom.
- [ ] La colonne **« auteur »** nominative est absente du fichier.
- [ ] Le fichier est au format **CSV** (préconisé) ou dans le format demandé par le destinataire.
- [ ] L’original nominatif est conservé dans un **espace sécurisé**, hors du fichier diffusé.
- [ ] Si possible, une **seconde personne** a relu le fichier.
- [ ] Le **rapport de traitement** est joint au dossier (il ne contient pas de données personnelles).

## 7. Utiliser une IA externe (API ou abonnement)

Règle de l’association Campus IAlès : **une IA externe ne reçoit que des contributions anonymisées de façon irréversible et validées** (ou le registre de démonstration, déjà anonymisé). Les textes originaux, pseudonymisés ou saisis à la main sont **toujours refusés**, même sans identifiant apparent. L’IA locale intégrée au kit, elle, accepte tous les textes : elle ne quitte pas votre ordinateur.

<!-- infographie: regle-ia-externe | Quand une IA externe peut-elle être utilisée ? -->

Désactivée par défaut. Pour l’utiliser :
1. Anonymisez irréversiblement vos contributions (onglet **1 Importer et anonymiser**, mode « anonymisation irréversible »), relisez-les et **validez-les**.
2. *Paramètres IA* → choisissez l’API Mistral, une API compatible OpenAI, l’API Anthropic, ou « Abonnement » (Le Chat, ChatGPT, Claude… sans API).
3. **Autorisez l’IA externe sur ce poste** (confirmation en deux étapes). Le kit élargit alors sa politique de sécurité **aux seuls domaines** de ces services.
4. Onglet **2 Dépouiller** (il analyse le dossier de travail) : seules les contributions anonymisées et validées sont acceptées par l’IA externe.
5. **Reprendre tout le dépouillement avec l’IA externe** (par exemple **Mistral**, modèle `mistral-large-latest`, plus précis que l’IA locale) : bouton **« ↻ Tout réanalyser avec le moteur choisi »**. Toutes les contributions sont analysées de nouveau ; chaque analyse actuelle reste en place jusqu’à ce que la nouvelle la remplace. Après une interruption (coupure, limite de requêtes), un nouveau clic reprend là où l’on s’était arrêté. Les contributions non anonymisées ou non validées ne sont pas envoyées et gardent leur analyse. Relancez ensuite la **synthèse globale**, puis établissez le rapport. Faites d’abord un essai sur quelques contributions (case « Limiter l’analyse en lot aux observations affichées par le filtre »).
6. **Abonnement** : le kit prépare le texte à coller dans votre service (8 contributions par envoi en lot), vous collez la réponse ; aucune connexion directe n’est établie par le kit.

Avant usage, vérifiez les **conditions du fournisseur** : durée de conservation, réutilisation pour l’entraînement, localisation des serveurs, accord de traitement des données. Désactivez l’IA externe dès que vous n’en avez plus besoin.

## 8. Vidéo de sensibilisation

La vidéo de l’atelier pratique CCE-LR « Anonymiser & pseudonymiser avec l’IA locale (Ollama) » (3 min 50) est affichée dans l’onglet *Guide d’usage*. Le plan détaillé de ses séquences est disponible sous le lecteur et dans `docs/video/transcription.md` ; les sous-titres du commentaire sont en préparation.

## 9. Du dossier au procès-verbal : le parcours complet

Ce chapitre suit l’ordre réel du travail, de la création du dossier jusqu’au procès-verbal joint au rapport. Les noms des onglets, cartes et boutons sont ceux affichés à l’écran.

### Choisir ou créer le dossier de travail

En haut de l’écran, le menu **« 📁 Dossier de travail »** liste vos dossiers, chacun avec son nom et son avancement (nombre d’observations, protégées, analysées), ainsi que l’**exemple fictif** pour s’entraîner. **Choisissez d’abord le dossier** : toute l’application le suit (import et anonymisation, dépouillement, fiche de l’enquête, questions, procès-verbal, PV finalisé, export).

- **➕ Nouveau** : crée un dossier vide pour une nouvelle enquête ou un autre fichier ; donnez-lui le nom de l’enquête. Le dossier précédent est conservé tel quel.
- **✎ Renommer** : change le nom du dossier (par défaut, celui du fichier importé).
- **🗑 Supprimer** : efface définitivement un dossier terminé, après confirmation. Exportez d’abord ce que vous voulez garder.

Chaque dossier garde ses propres observations, sa version protégée, son analyse, sa fiche de l’enquête, ses questions et les réponses du maître d’ouvrage. Tout reste dans le dossier « donnees » du kit, sur votre ordinateur. Si vous importez un fichier dans un dossier qui contient déjà des observations, Observ’IA propose de **créer un nouveau dossier** plutôt que de remplacer.

### Importer et anonymiser les observations

Onglet **1 Importer et anonymiser** : choisissez le traitement, importez le fichier des observations (Excel, CSV, export du registre dématérialisé, texte), lancez le traitement, relisez les observations « À vérifier » et validez-les. Le détail est au **chapitre 4**.

### Dépouiller avec l’IA

Onglet **2 Dépouiller** : il analyse automatiquement le **dossier de travail** (plus de source à choisir). Cliquez « Analyser les observations restantes », relisez quelques fiches (« Détail »), puis lancez la **synthèse globale** (disponible à la fin de l’analyse en lot). Chaque fiche présente la position, les thèmes de l’IA et le **thème déclaré** par le contributeur, la synthèse neutre, les demandes, les questions et le texte traité ; « Copier la fiche » la colle lisiblement dans un document. Le procès-verbal peut être établi avant, mais il signale alors un « dépouillement partiel ».

### Remplir la fiche de l’enquête

Onglet **3 Procès-verbal**, chapitre **2.2 Fiche de l’enquête**. Elle alimente la page de garde, le cadre de l’enquête, le déroulement et la signature. Les champs marqués * sont obligatoires ; la fiche reste sur votre poste.

**Remplissage automatique à partir des pièces.** Le bouton **« 📄 Choisir les pièces de l’enquête… »** lit l’**arrêté d’ouverture**, la **décision du tribunal administratif** qui vous désigne et **votre courrier au maître d’ouvrage** fixant les règles de conduite de l’enquête (PDF ou Word, un ou plusieurs fichiers à la fois) :

1. Observ’IA extrait le texte **sur votre ordinateur** : rien n’est envoyé en ligne.
2. Il repère les numéros, les dates, la durée de l’enquête, le siège, les communes, les permanences, la **réunion publique**, le registre dématérialisé, le tribunal et le commissaire enquêteur désigné (le titulaire, pas le suppléant).
3. Si la case **« Compléter avec l’IA locale »** est cochée, l’IA locale lit aussi l’objet, la nature de l’enquête, le responsable du projet, les modalités de dépôt, la publicité et les registres. Comptez une à deux minutes par document ; ces valeurs sont marquées « IA locale, à relire ».
4. Une fenêtre présente chaque valeur proposée à côté de la valeur actuelle : **corrigez si besoin, cochez celles à reprendre**, puis « Reprendre les valeurs cochées ». Une valeur déjà saisie n’est remplacée que si vous cochez sa ligne.

**Limites.** Un document **numérisé** (image) ne contient pas de texte : demandez le PDF d’origine ou la version Word. La présentation des pièces varie d’une autorité à l’autre : relisez toujours les valeurs proposées. Ce qui n’est connu qu’après l’enquête reste à saisir : nombre de permanences effectivement tenues, fréquentation, clôture des registres, lieu et date du procès-verbal. Vos coordonnées de commissaire enquêteur, saisies à l’installation, remplissent automatiquement la fiche de chaque nouveau dossier.

### Questions au maître d’ouvrage et procès-verbal de synthèse

Onglet **3 Procès-verbal**, carte **Procès-verbal de synthèse des observations du public**. Le procès-verbal est **remis au responsable du projet** dans les 8 jours suivant la clôture (code de l’environnement, art. R.123-18) : il présente, sans avis sur le projet, l’ensemble des contributions, leur dépouillement et les questions au maître d’ouvrage, qui dispose de 15 jours pour répondre. Après sa réponse, vous établissez le **procès-verbal de synthèse finalisé** (§ 9 bis), à joindre au rapport d’enquête.

1. Vérifiez le cadre **Contrôles** (2.4) : ✗ élément à corriger (le procès-verbal porterait la mention « document provisoire »), ⚠ point d’attention (délais et durées du code de l’environnement : L.123-9, L.123-10, R.123-11, R.123-18, L.123-15 ; formats ; contributions hors période), ✓ conforme. Un clic sur une ligne amène au champ concerné.
2. **Questions au maître d’ouvrage** : le bloc « Questions au maître d’ouvrage » liste, par thème, toutes les questions relevées par l’IA, avec les contributions d’où elles viennent. **Toutes ne sont pas à poser** : décochez celles que vous n’adressez pas (redondantes, hors sujet, déjà traitées dans le dossier), ou utilisez « Tout écarter » puis cochez celles que vous retenez. Vous pouvez **ajouter vos propres questions**. Seules les questions retenues figurent dans le procès-verbal de synthèse ; votre choix est mémorisé dans le navigateur.
3. **Procès-verbal et document annexe** : l’option « Contributions dans un document annexe séparé » (cochée par défaut) produit **deux fichiers** :
   - le **procès-verbal de synthèse**, qui ne garde que l’analyse par **thèmes** (participation, positions, analyse thématique, questions au maître d’ouvrage) ;
   - le **document annexe** « Annexes — Contributions du public » : tableau récapitulatif, fiches détaillées de chaque contribution, index.
   Dans le procès-verbal, chaque référence de contribution (« O12 ») est un **lien** qui ouvre sa fiche dans le document annexe ; un encart en tête de chaque document renvoie à l’autre. **Gardez les deux fichiers dans le même dossier** (et transmettez-les ensemble) pour que les liens fonctionnent. En PDF, les liens entre les deux fichiers ne sont pas cliquables : le nom du document annexe est indiqué. Décochez l’option pour un document unique, comme auparavant.
4. Choisissez le format : **PDF** (produit sur le poste par Edge ou Chrome, prêt à transmettre ; à défaut, « Aperçu / impression » affiche le document dans une fenêtre d’Observ’IA : bouton « Imprimer / enregistrer en PDF »), **Word (.docx)** (à envoyer au maître d’ouvrage, qui complète la colonne « Réponse » ; modifiable : titres structurés, tableaux, graphiques en images, pages numérotées) ou **HTML** (fichier autonome lisible sans le kit). **Aperçu / impression** ouvre le document dans un nouvel onglet.

Contenu du procès-verbal : page de garde et sommaire ; avertissement et note méthodologique (protection des données, rôle de l’IA, l’enquête n’est pas un référendum) ; cadre de l’enquête ; participation (chiffres clés, canaux, chronologie jour par jour, permanences) ; méthode de dépouillement ; positions exprimées (graphiques et tableaux) ; analyse thématique (fréquence, croisement thèmes × positions, demandes et références par thème) ; **questions au maître d’ouvrage** (art. R.123-18 du code de l’environnement : consigne de réponse sous 15 jours, datée et signée en PDF et en Word ; questions dédoublonnées, classées par thème, avec une colonne « Réponse du maître d’ouvrage » à compléter) ; points du dossier à vérifier et demandes du public ; double bloc de signature (remise par le commissaire enquêteur, réception par le responsable du projet) ; annexes : tableau de toutes les contributions, fiches détaillées avec texte intégral, grille thématique (mots-clés), index des contributions par thème, par position et par canal, traçabilité (modèle d’IA, dates, empreinte SHA-256 des données). Dans le corps du procès-verbal, les références sont regroupées en plages (« O1 à O13 ») et les listes très longues renvoient à l’index (annexe D), pour un document lisible et communicable.

Seule la version **traitée** des contributions est utilisée : aucune donnée nominative n’apparaît dans le procès-verbal. Relisez les fiches d’analyse avant toute diffusion : elles sont produites par l’IA et restent sous votre responsabilité.

**Procès-verbal de fin d’enquête (modèle de la compagnie).** Une autre présentation du procès-verbal, construite sur le modèle des PV de fin d’enquête de la compagnie. Carte **« Procès-verbal de fin d’enquête »** de l’onglet **3 Procès-verbal** :

1. **Préambule** : rappel de l’article R.123-18, réponse attendue sous 15 jours (PDF signé et Word), analyse rapide ;
2. **1. Statistiques** (chiffres clés par canal, permanences, dépositions journalières), **2. Analyse des observations** (thèmes évoqués, propositions du public, orientation des avis) ;
3. **3. Observations par thème**, **4. Thèmes par contribution**, **5. Synthèse par thème** (demandes, points à vérifier) et synthèse générale ;
4. **6. Questions au maître d’ouvrage**, regroupées par thème (6.1.1, 6.1.2…), avec une colonne « Réponse » à compléter ; **7. Observations du commissaire enquêteur** (CE1, CE2…) et double signature.

Téléchargez-le de préférence en **Word** : complétez l’analyse rapide et la synthèse générale, puis transmettez-le au maître d’ouvrage (ou à toute autre personne) pour réponse. Le Word renvoyé s’importe ensuite dans le PV finalisé (voir « Le procès-verbal de synthèse finalisé » ci-dessous).

**Sommaire et mise en page (tous les procès-verbaux).** Le sommaire comporte **trois niveaux** (chapitres, sous-parties, rubriques) avec les **numéros de page** : dans le PDF, ils sont calculés automatiquement ; dans le Word, acceptez « Mettre à jour les champs » à l’ouverture (ou clic droit sur le sommaire › Mettre à jour les champs). Les paragraphes, lignes de tableau, figures et encadrés ne sont jamais coupés entre deux pages ; un titre n’est jamais laissé seul en bas de page.

### Remettre le procès-verbal au maître d’ouvrage

Dans les cartes 2 et 3 de l’onglet **Procès-verbal**, le bouton **« ✉ Préparer le courriel au maître d’ouvrage »** rédige le courriel qui accompagne l’envoi du PV : celui de la carte 2 nomme le procès-verbal de synthèse, celui de la carte 3 le procès-verbal de fin d’enquête. Il est pré-rempli à partir de la fiche (objet, date de clôture, échéance de 15 jours après la date du PV, nombre de questions transmises, vos coordonnées).

Le courriel demande au maître d’ouvrage de **répondre directement dans le Word joint**, dans la colonne « Réponse du maître d’ouvrage », sans modifier les tableaux, et de renvoyer le Word complété avec sa version PDF signée. Ses réponses s’importent ensuite dans le PV finalisé (carte 4) : il n’a pas à rédiger de mémoire séparé, et vous n’avez rien à recopier.

Relisez et adaptez le texte, puis **« Copier le message »** ou **« Ouvrir dans ma messagerie »**. Observ’IA n’envoie rien lui-même : joignez le PV (Word et PDF) dans votre messagerie. Les éléments entre crochets [ ] sont à compléter si la fiche est incomplète.

Remettez le procès-verbal dans les **8 jours** suivant la clôture (art. R.123-18), en principe lors d’une rencontre avec le responsable du projet : le courriel accompagne cette remise. Le maître d’ouvrage dispose de **15 jours** pour produire son mémoire en réponse.

### Le procès-verbal de synthèse finalisé

Onglet **3 Procès-verbal**, carte **Procès-verbal de synthèse finalisé**, une fois le **mémoire en réponse** du responsable du projet reçu.

1. Indiquez la **date de réception** du mémoire en réponse.
2. **Importez le Word** renvoyé par le maître d’ouvrage (bouton « Importer le Word du maître d’ouvrage ») : le kit lit la colonne « Réponse du maître d’ouvrage » et place chaque réponse en face de sa question (reconnue par son texte, ou à défaut par son numéro). Si le maître d’ouvrage a répondu dans un autre format (courrier PDF, réponse globale par thème), **collez** ses réponses dans les champs.
3. Suivez l’avancement dans le **tableau de bord** (réponses reçues, questions examinées, appréciations rédigées, réponses à vérifier). Les questions s’affichent en **liste compacte**, regroupées par thème ; filtrez-les (*À traiter*, *Sans réponse*, *Réponses à vérifier*…), par thème ou par mot. **Cliquez sur une question** pour l’ouvrir (une seule à la fois) : relisez la réponse, ajoutez votre **appréciation** (facultative), puis **« ✓ Examinée — question suivante »** enchaîne sur la question suivante à traiter. Si vous avez déjà relu les réponses dans le Word, **« Marquer examinées les questions qui ont une réponse »** le fait en une fois (avec confirmation).
   - **« Repérer les réponses à vérifier (IA locale) »** : l’IA locale (Ollama, jamais une IA en ligne) signale les réponses partielles ou hors sujet ; les réponses absentes, très courtes ou réduites à un renvoi (« voir dossier ») sont signalées sans IA. Ce n’est qu’une aide à la relecture : **l’appréciation reste la vôtre**, et l’IA ne la rédige pas.
4. Quand toutes les questions sont examinées, cochez **« Je valide le procès-verbal de synthèse finalisé »** : la date de validation est enregistrée. Toute modification ultérieure retire la validation.
5. Téléchargez le PV finalisé en **PDF**, **Word** ou **HTML**. Il reprend le procès-verbal remis, avec pour chaque question la réponse du maître d’ouvrage (ou « Pas de réponse du maître d’ouvrage ») et votre appréciation, la date du mémoire en réponse et la mention de validation. Il est destiné à être **joint au rapport d’enquête publique**.

Tant qu’il n’est pas validé, le document porte la mention « Projet — en attente de validation du commissaire enquêteur ». Les réponses et appréciations restent sur votre poste.

### Enquête sans aucune observation du public

Le procès-verbal de synthèse reste à établir et à remettre au responsable du projet (art. R.123-18), même si personne ne s’est exprimé. Observ’IA produit alors un **procès-verbal de synthèse sans observation du public** :

1. Complétez la **fiche de l’enquête**, notamment le groupe **« Déroulement de l’enquête »** : publicité (avis dans la presse, affichage), registres papier, registre dématérialisé, nombre de permanences tenues, fréquentation (personnes reçues sans déposer, téléchargements du dossier), clôture des registres.
2. Ajoutez si besoin **vos propres questions** au responsable du projet (« Choisir les questions transmises » › ajouter une question) : elles sont numérotées CE1, CE2…
3. Utilisez un **dossier de travail sans observation** (« ➕ Nouveau » dans le menu du haut, sans rien importer), puis téléchargez le procès-verbal (PDF ou Word). Observ’IA vous demande de confirmer que l’enquête n’a reçu aucune observation.

Le document comprend la page de garde, un sommaire, un préambule constatant l’absence d’observation, le cadre et le déroulement de l’enquête, un tableau à zéro par canal de dépôt, vos questions éventuelles et la double signature. Si vous avez posé des questions, la réponse du responsable du projet s’intègre ensuite dans le **PV finalisé** (ci-dessus), comme d’habitude.

### Exporter les observations

Onglet **3 Procès-verbal**, carte **1 Export des contributions** : « Que voulez-vous exporter ? » propose deux contenus, pour le dossier de travail :

- **📄 Les observations du public — version protégée** : le texte de chaque observation après anonymisation ou pseudonymisation, avec sa référence et sa date. Pour l’archivage, le dossier d’enquête ou une transmission. C’est le choix habituel.
- **🧠 Le résultat de l’analyse par l’IA** : pour chaque observation, la position, les thèmes, le résumé, les demandes, les questions et les points à vérifier. Pour retravailler le dépouillement dans un tableur.

Chaque carte indique combien de lignes le fichier contiendra. Choisissez ensuite le format : **CSV** (préconisé pour l’archivage), **classeur Excel d’analyse** (chapitre 10), XLSX simple, JSON, TXT (fichier unique ou un fichier par contribution). Le procès-verbal n’a pas besoin de ces exports : il reprend lui-même la version protégée et l’analyse.

## 10. Le classeur Excel d’analyse

Onglet **3 Procès-verbal** : bouton **« Classeur Excel d’analyse (.xlsx) »** de la carte du procès-verbal de synthèse, ou format « Classeur Excel d’analyse » de l’export des contributions. Il reprend la version **traitée** des contributions et les fiches de l’IA, dans un classeur prêt à présenter :

| Feuille | Contenu |
|---|---|
| **Tableau de bord** | Chiffres clés (contributions, analysées, questions retenues, positions) et quatre graphiques : répartition des positions, thèmes les plus cités, canaux de dépôt, chronologie des dépôts. |
| **Thèmes × positions** | Croisement de chaque thème avec les positions, avec code couleur et graphique empilé : on voit d’un coup d’œil les thèmes qui suscitent l’opposition ou l’adhésion. |
| **Contributions** | Une ligne par contribution : référence, date, canal, position, thèmes, synthèse, demandes. Tableau filtrable (flèches des en-têtes). |
| **Thèmes (détail)** | Une ligne par couple contribution × thème : la source des tableaux croisés dynamiques. |
| **Tableaux croisés** | Deux **tableaux croisés dynamiques** (thèmes × positions, canaux × positions). Cliquez dedans : le volet « Champs de tableau croisé dynamique » permet de réorganiser, filtrer ou changer de calcul. |
| **Questions MO** | Les questions au maître d’ouvrage, avec la colonne « Retenue » (Oui / Non, reprise de votre choix dans le kit) et des colonnes pour noter la réponse et votre appréciation. |
| **Méthode** | Source, date, version du kit, empreinte des données, rappel de la protection des données. |

Le classeur s’ouvre avec Excel ou LibreOffice Calc. Il ne contient aucune donnée nominative ; comme le procès-verbal de synthèse, il reste un **document de travail** sous la responsabilité du commissaire enquêteur.

## 11. Réunions publiques : enregistrer, transcrire, analyser

> **La voix est une donnée personnelle.** Le son reste sur votre ordinateur : pas de messagerie, pas de service en ligne, pas d’IA externe. Le kit **refuse** tout moteur de transcription qui n’est pas installé sur ce poste, même si une IA externe est autorisée pour l’analyse. L’enregistrement ne se met pas en ligne (voir le cas vécu n° 1, `docs/cas-vecus/`).

**Le déroulé, en cinq étapes (onglet « Réunions publiques ») :**

1. **Préparer** : date, heure, lieu. Complétez le texte d’**annonce** (contact de l’autorité organisatrice), lisez-le en ouvrant la réunion et cochez « L’annonce a été lue ». Annoncez aussi la **fin** de l’enregistrement.
2. **Enregistrer** : « ● Démarrer l’enregistrement ». Le navigateur demande l’accès au micro : acceptez. Un compteur et un indicateur de niveau s’affichent ; la mention **● REC** reste visible dans la barre de gauche, même si vous changez d’onglet. « Pause » n’enregistre pas la pause. Après « ■ Arrêter », cliquez **tout de suite** sur « Enregistrer le fichier audio sur ce poste… » : jusque-là, le son n’est qu’en mémoire.
   - Vous avez enregistré avec un dictaphone ? « Ouvrir un fichier audio… » (MP3, M4A, WAV, OGG…). Au-delà d’environ une heure, découpez le fichier (par exemple avec Audacity).
   - Conseils : micro près des intervenants ou relié à la sono, ordinateur sur secteur, un dictaphone en secours.
3. **Transcrire** : « Transcrire l’enregistrement ». Le son est transcrit **par parties de 5 minutes** par le moteur installé sur ce poste ; une jauge suit l’avancement. Si la transcription s’interrompt, relancez-la : elle reprend là où elle s’est arrêtée. Le texte arrive par paragraphes horodatés : un nouveau paragraphe s’ouvre à chaque fin de phrase suivie d’un court silence (0,8 seconde), et au plus tard toutes les 1 min 30 à 2 min 30 dans un long exposé. **Relisez et corrigez** : une ligne vide sépare deux interventions. Pour en ajouter une, placez le curseur là où quelqu’un d’autre prend la parole et cliquez sur **« ✂ Couper ici »**. Vous pouvez aussi importer une transcription faite par un autre logiciel du poste (.txt, .srt, .vtt).
4. **Verser au dossier** : « Découper la transcription en interventions ». Observ’IA indique combien d’interventions il a trouvées ; s’il n’en trouve qu’une (transcription d’un seul tenant), il la recoupe aux pauses de l’enregistrement, ou vous ajoutez les coupures avec « ✂ Couper ici ». Pour chacune, indiquez qui parle (public, maître d’ouvrage, commissaire enquêteur, autre) — **« ✦ Proposer qui parle (IA locale) »** fait une première proposition d’après le contenu, marquée « ✦ IA », à vérifier : l’IA ne reconnaît pas les voix, et un rôle que vous avez choisi n’est jamais remplacé —. Les interventions s’affichent en **liste compacte**, comme le PV finalisé : un tableau de bord (nombre d’interventions, public, maître d’ouvrage, commissaire, rôles à vérifier), un filtre (« Rôles à vérifier », public, maître d’ouvrage…) et une recherche, une ligne par intervention ; un clic en ouvre une seule, avec son texte complet. « ✓ Confirmé — suivante à vérifier » enchaîne la relecture ; « Confirmer les rôles proposés » valide d’un coup la liste affichée ; « ⤓ Fusionner avec la suivante » réunit deux morceaux d’une même prise de parole, et **« ⤓ Regrouper les prises de parole d’un même orateur »** le fait d’un coup pour toute la réunion (même rôle, sans autre nom déclaré) ; « Cocher toutes les interventions du public » prépare le versement. **Personnes qui se présentent** : « Proposer qui parle » repère aussi le nom qu’une personne donne d’elle-même (« je m’appelle… », « pour l’association… ») et le place dans « Nom déclaré », marqué ✦, à vérifier ; le menu « Intervenant » liste les personnes nommées et leurs prises de parole. Au versement, Observ’IA rappelle combien d’interventions portent un nom : ils sont pseudonymisés à l’étape 1. Le projet de compte rendu ne cite **aucun nom** sauf si vous cochez « Citer les noms déclarés » (les noms sont masqués avant l’IA et retirés après). Pour chacune, vous pouvez aussi indiquer le nom déclaré si la personne s’est présentée, et cochez celles à verser (par défaut : les interventions du public). « Verser au dossier » demande **dans quel dossier de travail** les verser : le dossier ouvert est proposé, vous pouvez en choisir un autre ou **créer un nouveau dossier** (utile si la réunion a lieu avant l’import des observations écrites). L’exemple fictif ne peut pas les recevoir. Elles sont ajoutées comme des observations (provenance « Réunion publique (oral) », références `RP-AAAAMMJJ-nn`), sans doublon si vous versez deux fois. Si le dossier choisi n’est pas celui ouvert, Observ’IA propose de l’ouvrir. Elles passent ensuite par **1 Importer et anonymiser**, puis **2 Dépouiller**, comme les observations écrites.
5. **Préparer le compte rendu** : « Rédiger un projet de compte rendu (IA locale) ». L’IA de votre ordinateur lit la transcription corrigée par tranches et propose un projet en **sept parties** : 1 cadre de la réunion (article R.123-17, annonce, tribune, participants, enregistrement), 2 déroulement heure par heure, 3 présentation du projet par le maître d’ouvrage, 4 thèmes abordés (tableau), 5 questions et observations du public avec les réponses apportées en séance (tableau, une ligne par intervention du public — une intervention que l’IA n’aurait pas résumée apparaît quand même, marquée « [à résumer] » — ; une question restée sans réponse est signalée), 6 points à approfondir (questions sans réponse, engagements du maître d’ouvrage à confirmer par écrit, à reprendre dans le procès-verbal de synthèse), 7 clôture et signature ; en annexe, les références `RP-…` des interventions versées au dossier. **Aucun nom de personne du public** n’y figure, sauf si vous cochez « Citer les noms déclarés » ; les **associations et organismes** qui se sont exprimés en tant que tels sont cités, sauf si vous décochez « Citer les associations et organismes » (ils deviennent « une association »). **Relisez** (en particulier les réponses attribuées au maître d’ouvrage), complétez les mentions [à compléter], puis : **« Aperçu / impression »**, **« Télécharger en PDF »** ou **« Télécharger en Word »**. Le document a **la même page de garde que le procès-verbal de synthèse** (bande « Enquête publique », référence du tribunal administratif, objet, date et lieu de la réunion, autorité organisatrice, responsable du projet, quatre chiffres clés, vos nom et coordonnées) : ces informations viennent de la **fiche de l’enquête** du dossier de travail (onglet Procès-verbal, 2.2) — remplissez-la d’abord. Chaque page porte en pied la date de la réunion, la référence du TA, votre nom et « Page x / y ». Vous restez l’auteur du compte rendu.

**Installer la transcription (Whisper, sur ce poste) — un clic, sous Windows :**

1. Onglet « Réunions publiques », étape 3 : cliquez sur **« Installer la transcription sur ce poste »**, puis sur « Installer ».
2. Le kit télécharge le programme officiel **whisper.cpp** (GitHub `ggml-org/whisper.cpp`, 21 Mo) et le modèle de reconnaissance vocale `large-v3-turbo` (Hugging Face `ggerganov/whisper.cpp`, 547 Mo), **contrôle chaque fichier** (somme SHA-256 : un fichier différent est refusé), puis les installe dans le dossier du kit (`outils-integres\whisper`). Comptez 10 à 20 minutes selon la connexion ; une jauge suit l’avancement et vous pouvez continuer à travailler. Seuls ces deux fichiers publics sont téléchargés : aucune donnée n’est envoyée.
3. Quand « ✓ Transcription prête » s’affiche, c’est terminé. Ensuite, la transcription **démarre avec le kit**, fonctionne **sans Internet**, n’écoute que sur ce poste (127.0.0.1, port 8910) et s’arrête avec le kit. Les mises à jour du kit la conservent.

Si l’installation est interrompue (coupure, arrêt du poste), cliquez sur « Reprendre l’installation » : les fichiers déjà téléchargés et contrôlés sont conservés. Si « Transcription installée, en cours de démarrage… » reste affiché plus d’une minute, cliquez sur « Démarrer la transcription » ; en dernier recours, redémarrez le kit. En cas de souci, le fichier `donnees\transcription-installation.json` indique la dernière étape atteinte.

> Durée indicative : mesurée sur un ordinateur portable sans carte graphique, environ **3 fois plus rapide que la durée du son** (une réunion de 2 heures se transcrit en 40 minutes environ).

**Installation manuelle (macOS, Linux, ou autre moteur) :** dans « Réglages avancés du moteur de transcription », indiquez un moteur installé par vos soins **sur ce poste** : `whisper-server` de whisper.cpp lancé avec `-l fr --host 127.0.0.1 --port 8910`, ou un moteur « compatible OpenAI » local (faster-whisper, Speaches…), puis « Tester le moteur ».

**Après la réunion :** conservez le fichier audio en lieu sûr, remettez-le à l’autorité organisatrice avec votre rapport, et ne le détruisez pas sans son accord (archives publiques). Les comptes rendus ne doivent pas désigner les personnes qui ne se sont pas présentées.

## 12. Questions juridiques

> **Une IA peut se tromper**, y compris en citant un article ou une décision qui n’existe pas ou qui ne dit pas ce qu’elle prétend (cela s’est produit lors des essais). Sa réponse est une **piste de recherche**, jamais un avis juridique : vérifiez chaque texte sur Légifrance.

1. **Décrivez la situation** de façon générale, **sans nom de personne** ni coordonnées (le kit refuse une question qui en contient visiblement).
2. **« Analyser avec l’IA locale »** : le modèle installé sur ce poste (Ollama) propose une réponse brève, une analyse, les textes et la jurisprudence à consulter, les points à vérifier et des recherches. La question ne quitte pas le poste.
3. Chaque texte cité est un **lien de recherche Légifrance** ; la jurisprudence ouvre la recherche dans la jurisprudence administrative. **« Chercher sur Légifrance »** lance directement une recherche avec les mots de votre question (ils sont alors envoyés à Légifrance).
4. Les questions et réponses sont conservées sur ce poste (« Vos questions précédentes ») et s’exportent en Markdown.
5. **Textes de référence** : enquête publique, participation du public, consultation L.181-10-1, accès aux documents (CRPA), RGPD, archives — avec liens vers Légifrance et EUR-Lex.
6. **Cas vécus de la compagnie** : réponses de référence à des questions réelles, à faire valider avant diffusion (n° 1 : enregistrement audio d’une réunion publique).

> **Échéances de l’Accueil** : calculées à partir des dates de la fiche de l’enquête — procès-verbal de synthèse dans les **8 jours** après la clôture (art. R.123-18 du code de l’environnement), rapport et conclusions dans les **30 jours** (art. L.123-15). Vérifiez les délais propres à votre procédure (arrêté d’ouverture, autre code applicable).

## 13. Territoire du projet

1. Saisissez la **commune** (elle est proposée d’après l’objet de l’enquête) et, si vous les avez, les **coordonnées du site** en degrés décimaux (« latitude, longitude », par exemple relevées sur cartes.gouv.fr).
2. Chaque carte ouvre un site public dans un nouvel onglet du navigateur :
   - **cartes.gouv.fr** (qui remplace le Géoportail) : photographie aérienne et parcelles cadastrales, centrées sur le site ;
   - **Géoportail de l’urbanisme** : PLU, PLUi, servitudes d’utilité publique ;
   - **projets-environnement.gouv.fr** : études d’impact et avis de l’autorité environnementale des projets de la commune, utiles aussi pour les **effets cumulés** ;
   - **MRAe** : avis de la mission régionale d’autorité environnementale ;
   - **Géorisques** : risques naturels et technologiques ;
   - **cadastre.gouv.fr** : plan cadastral officiel ;
   - **data.gouv.fr** : données publiques sur la commune.
3. Le kit n’interroge aucun de ces sites : seul votre clic les ouvre, avec la commune ou les coordonnées saisies. **N’y saisissez jamais le nom d’un propriétaire ou d’un contributeur.**
