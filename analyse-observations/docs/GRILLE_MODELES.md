# Grille de recommandation des modèles locaux

> **Date de vérification : 03/12/2026.** Sources : pages officielles `ollama.com/library/ministral-3`, `ollama.com/library/mistral-small3.2`, `ollama.com/library/qwen3.5`, `ollama.com/library/gemma3` (onglet *Tags*), et `ollama show` sur le poste de test.
> Les noms, tailles et quantifications ci-dessous ont été relevés à cette date ; ils peuvent évoluer. Revérifier avant chaque nouvelle version du kit.

## Modèles inclus dans le kit complet (version 3.1)

| Modèle | Éditeur | Taille | Rôle dans le kit |
|---|---|---|---|
| `ministral-3:3b` | Mistral AI | 3,0 Go | palier processeur (sans carte graphique) |
| `ministral-3:8b` (= `ministral-3:latest`) | Mistral AI | 6,0 Go | palier 8 Go (modèle par défaut) |
| `qwen3.5:9b` | Alibaba (Qwen) | 6,6 Go | alternative, résultats comparables lors des essais |
| `qwen2.5:7b-instruct-q4_K_M` | Alibaba (Qwen) | 4,7 Go | alternative plus légère |

Les licences publiées avec chaque modèle sont copiées dans `outils-integres/LICENCES/`.

## Grille retenue : selon la mémoire de la carte graphique (version 3.2)

Les cartes graphiques grand public NVIDIA existent principalement en 8, 16 et 24 Go de mémoire vidéo (VRAM). Le modèle conseillé est le plus précis qui **tient entièrement** dans cette mémoire, contexte compris (1 à 2 Go de plus que la taille du modèle).

| Palier | Mémoire vidéo détectée | Modèle conseillé | Taille téléchargée | Quantification | Dans le kit | Durée par observation (anonymisation, 2 passes) |
|---|---|---|---|---|---|---|
| Processeur | aucune carte dédiée ou < 6 Go | `ministral-3:3b` | 3,0 Go | Q4_K_M | inclus | **estimation** : 30 s à 2 min |
| 8 Go | 6 à 11 Go | `ministral-3:8b` (= `ministral-3:latest`) | 6,0 Go | Q4_K_M | inclus | **mesuré** : 10 à 20 s |
| 16 Go | 12 à 19 Go | `ministral-3:14b` | 9,1 Go | Q4_K_M | téléchargeable | **estimation** : 10 à 25 s |
| 24 Go | 20 Go et plus | `mistral-small3.2:24b` | 15 Go | Q4_K_M | téléchargeable | **estimation** : 15 à 30 s |

Alternatives du catalogue : `qwen3.5:9b` (6,6 Go) et `qwen2.5:7b-instruct-q4_K_M` (4,7 Go) au palier 8 Go (inclus) ; `gemma3:12b` (8,2 Go) au palier 16 Go ; `gemma3:27b` (17 Go) au palier 24 Go.

- Téléchargement : onglet **Installation** › **Modèles d’IA de ce poste** (API `/api/pull` de l’IA intégrée, avec barre de progression ; espace disque vérifié avant). Le modèle est enregistré dans `outils-integres/modeles` et voyage avec le kit.
- Mac à puce Apple : mémoire unifiée ; seuils appliqués à la RAM (≥ 30 Go → palier 16 ; ≥ 15 Go → palier 8 ; sinon processeur).
- Les seuils sont tolérants (6, 12, 20 Go) : une carte de 8 Go est souvent annoncée 7,8 Go, une carte de 12 Go (RTX 3060/4070) rejoint le palier 16.
- Mémoire vidéo lue par `nvidia-smi`, sinon par le registre Windows (la valeur WMI est plafonnée à 4 Go).

**Mesures effectuées** (15/11/2026) : Windows 11, AMD Ryzen 7 5800X, 32 Go de RAM, NVIDIA RTX 3070 8 Go, Ollama 0.40.16, `ministral-3:latest` (8b, Q4_K_M) :
- anonymisation du jeu fictif (6 observations, détection + contrôle qualité) : 53 à 57 s au total, soit 2 à 17 s par observation selon la longueur ;
- analyse d’une observation du registre : 13 à 70 s selon la longueur (premier appel plus long : chargement du modèle).

Les durées « estimation » n’ont pas été mesurées faute de machine correspondante : **à confirmer** sur un poste réel.

Le kit fonctionne avec n’importe quel modèle de texte installé dans Ollama (liste dans *Paramètres IA*). Les modèles d’embedding (`bge-m3`, `nomic-embed-text`…) sont automatiquement exclus.

## Procédure de mise à jour de la grille

1. Pour chaque modèle candidat, consulter `https://ollama.com/library/<modèle>/tags` et relever le nom exact, la taille et la quantification.
2. Mesurer la durée sur au moins un poste par palier avec `node tests/e2e_ollama.js <modèle>` (jeu fictif ; le test vérifie aussi l’absence de fuite d’identifiants).
3. Mettre à jour : `js/kit.js` (constantes `PALIERS` et `CATALOGUE`), `kit/diagnostic.ps1`, `kit/diagnostic.sh`, ce fichier, `GUIDE_INSTALLATION.md` (section 4), l’infographie `docs/infographies/paliers-modeles.svg` et la date de vérification.
