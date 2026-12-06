# csv-data-analyst

Agent analyste de données conversationnel (Mistral Agents SDK), déployé en managed deployment sur Mistral Cloud.

## Usage

Dans une session avec l'agent (Vibe Code Web, `mistral agents chat csv-data-analyst`, ou `Agent.load_from(agent_name="csv-data-analyst")`) :

1. Donne un lien vers un fichier CSV de ton Google Drive.
2. Pose tes questions en langage naturel, en français ou autre.
3. Continue la conversation : la session mémorise le fichier et l'historique.

L'agent utilise ta connexion Google Drive (`google_drive_mcp`) pour télécharger le CSV, puis uniquement ses outils fixes :

- `csv.load_csv` : charge le CSV en mémoire de session
- `csv.describe_columns` : profil des colonnes
- `csv.filter_rows` : filtre de lignes (eq, ne, lt, le, gt, ge, contains)
- `csv.aggregate` : agrégats par groupe (count, count_distinct, sum, avg, min, max)
- `csv.get_dataset_summary` : résumé du jeu de données chargé

Aucun code arbitraire n'est exécuté : pas de sandbox (NoSandbox), outils d'analyse en `model_access="direct"`.

## Développement

```bash
uv sync
uv run agents info          # inspecte l'agent
MISTRAL_API_KEY=... uv run python test_agent.py   # test scripté sans appel au modèle
```

## Déploiement

Le déploiement géré se fait depuis ce dépôt GitHub (répertoire `csv-data-analyst/`) via l'API Studio / `mistral agents deploy`. Le connecteur tourne en on-behalf-of (identité de l'utilisateur de la session), donc le déploiement est hardened.
