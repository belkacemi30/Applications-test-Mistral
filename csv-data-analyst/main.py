import base64
import binascii
import csv
import io
import math
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from mistralai import agents

MAX_ROWS_RETURNED = 100
MAX_GROUPS_RETURNED = 100


class Dataset:
    def __init__(self, name: str, columns: list[str], rows: list[dict[str, str]]):
        self.name = name
        self.columns = columns
        self.rows = rows


_SESSION_DATASETS: dict[str, Dataset] = {}


def _parse_number(value: str) -> float | None:
    try:
        number = float(str(value).strip().replace(",", "."))
        if math.isnan(number) or math.isinf(number):
            return None
        return number
    except (ValueError, TypeError):
        return None


def _parse_csv(csv_text: str) -> tuple[list[str], list[dict[str, str]]]:
    sample = csv_text[:8192]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    reader = csv.DictReader(io.StringIO(csv_text), dialect=dialect)
    columns = reader.fieldnames or []
    if not columns:
        raise agents.ToolError("Le fichier ne contient pas d'en-tête de colonnes exploitable.")
    rows = [dict(row) for row in reader]
    return list(columns), rows


def _column_type(rows: list[dict[str, str]], column: str) -> str:
    values = [row.get(column, "") for row in rows if row.get(column, "") not in ("", None)]
    if not values:
        return "vide"
    if all(_parse_number(v) is not None for v in values):
        return "nombre"
    return "texte"


def _get_dataset(ctx: agents.ToolCallbackContext) -> Dataset:
    dataset = _SESSION_DATASETS.get(ctx.session.id)
    if dataset is None:
        raise agents.ToolError(
            "Aucun jeu de données n'est chargé dans cette session. "
            "Demande à l'utilisateur le lien Google Drive de son fichier CSV, "
            "télécharge-le avec les outils du connecteur google_drive_mcp, puis appelle load_csv."
        )
    return dataset


@agents.tool(model_access="direct", namespace="csv")
def load_csv(
    ctx: agents.ToolCallbackContext,
    /,
    csv_text: Annotated[str, Field(description="Contenu du fichier CSV. Si le contenu vient de l'outil download_file_content du connecteur Drive, passe-le tel quel avec encoding='base64'.")],
    source_name: Annotated[str, Field(description="Nom ou lien du fichier d'où vient le CSV, pour le citer dans les réponses.")],
    encoding: Annotated[Literal["utf-8", "base64"], Field(description="'base64' quand le contenu est la chaîne base64 renvoyée par download_file_content, sinon 'utf-8'.")] = "utf-8",
) -> dict:
    """Charge un fichier CSV dans la mémoire de la session et renvoie son profil (colonnes, nombre de lignes, types)."""
    if encoding == "base64":
        try:
            csv_text = base64.b64decode(csv_text, validate=True).decode("utf-8")
        except (binascii.Error, UnicodeDecodeError, ValueError) as exc:
            raise agents.ToolError(f"Le contenu n'est pas du base64 valide: {exc}")
    columns, rows = _parse_csv(csv_text)
    if not rows:
        raise agents.ToolError("Le CSV contient un en-tête mais aucune ligne de données.")
    dataset = Dataset(source_name, columns, rows)
    _SESSION_DATASETS[ctx.session.id] = dataset
    profile = {
        "source": source_name,
        "row_count": len(rows),
        "columns": [
            {"name": column, "type": _column_type(rows, column)} for column in columns
        ],
        "sample_rows": rows[:5],
    }
    return profile


@agents.tool(model_access="direct", namespace="csv")
def describe_columns(ctx: agents.ToolCallbackContext, /) -> dict:
    """Décrit chaque colonne du jeu de données chargé : type, valeurs nulles, nombre de valeurs distinctes, min/max ou valeurs fréquentes."""
    dataset = _get_dataset(ctx)
    description = []
    for column in dataset.columns:
        values = [row.get(column, "") for row in dataset.rows]
        non_empty = [v for v in values if v not in ("", None)]
        distinct = list(dict.fromkeys(non_empty))
        entry = {
            "name": column,
            "type": _column_type(dataset.rows, column),
            "null_count": len(values) - len(non_empty),
            "distinct_count": len(distinct),
        }
        if entry["type"] == "nombre":
            numbers = [_parse_number(v) for v in non_empty]
            entry["min"] = min(numbers)
            entry["max"] = max(numbers)
        else:
            counts: dict[str, int] = {}
            for v in non_empty:
                counts[v] = counts.get(v, 0) + 1
            entry["top_values"] = sorted(counts, key=counts.get, reverse=True)[:5]
        description.append(entry)
    return {"source": dataset.name, "row_count": len(dataset.rows), "columns": description}


@agents.tool(model_access="direct", namespace="csv")
def filter_rows(
    ctx: agents.ToolCallbackContext,
    /,
    column: Annotated[str, Field(description="Colonne sur laquelle filtrer.")],
    operator: Annotated[Literal["eq", "ne", "lt", "le", "gt", "ge", "contains"], Field(description="Opérateur de comparaison. 'contains' = contient le texte.")],
    value: Annotated[str, Field(description="Valeur de comparaison, en texte (les nombres sont reconnus automatiquement).")],
    limit: Annotated[int, Field(description="Nombre maximum de lignes renvoyées.")] = 50,
) -> dict:
    """Filtre les lignes du jeu de données chargé selon une condition sur une colonne et renvoie les lignes correspondantes."""
    dataset = _get_dataset(ctx)
    if column not in dataset.columns:
        raise agents.ToolError(f"Colonne inconnue: {column!r}. Colonnes disponibles: {dataset.columns}")
    limit = max(1, min(limit, MAX_ROWS_RETURNED))
    target_number = _parse_number(value)

    def matches(raw: str) -> bool:
        if operator == "contains":
            return value.lower() in str(raw).lower()
        raw_number = _parse_number(raw)
        if target_number is not None and raw_number is not None:
            a, b = raw_number, target_number
        else:
            a, b = str(raw), value
        if operator == "eq":
            return a == b
        if operator == "ne":
            return a != b
        if operator == "lt":
            return a < b
        if operator == "le":
            return a <= b
        if operator == "gt":
            return a > b
        return a >= b

    matched = [row for row in dataset.rows if matches(row.get(column, ""))]
    return {
        "source": dataset.name,
        "filter": {"column": column, "operator": operator, "value": value},
        "match_count": len(matched),
        "rows": matched[:limit],
        "truncated": len(matched) > limit,
    }


class Aggregation(BaseModel):
    column: Annotated[str, Field(description="Colonne à agréger ('*' pour compter les lignes).")]
    function: Annotated[Literal["count", "count_distinct", "sum", "avg", "min", "max"], Field(description="Agrégat à calculer.")]


@agents.tool(model_access="direct", namespace="csv")
def aggregate(
    ctx: agents.ToolCallbackContext,
    /,
    group_by: Annotated[list[str], Field(description="Colonnes de regroupement, par exemple ['region']. Vide [] pour agréger tout le jeu de données.")],
    aggregations: Annotated[list[Aggregation], Field(description="Agrégats à calculer dans chaque groupe, par exemple [{'column': 'montant', 'function': 'sum'}].")],
) -> dict:
    """Calcule des agrégats (count, count_distinct, sum, avg, min, max) par groupe de lignes du jeu de données chargé."""
    dataset = _get_dataset(ctx)
    for column in group_by:
        if column not in dataset.columns:
            raise agents.ToolError(f"Colonne de regroupement inconnue: {column!r}. Colonnes disponibles: {dataset.columns}")
    for agg in aggregations:
        if agg.column != "*" and agg.column not in dataset.columns:
            raise agents.ToolError(f"Colonne d'agrégat inconnue: {agg.column!r}. Colonnes disponibles: {dataset.columns}")

    groups: dict[tuple, list[dict[str, str]]] = {}
    for row in dataset.rows:
        key = tuple(row.get(column, "") for column in group_by)
        groups.setdefault(key, []).append(row)

    results = []
    for key, group_rows in sorted(groups.items(), key=lambda item: str(item[0]))[:MAX_GROUPS_RETURNED]:
        entry: dict = dict(zip(group_by, key)) if group_by else {}
        for agg in aggregations:
            name = f"{agg.function}({agg.column})"
            if agg.function == "count":
                if agg.column == "*":
                    entry[name] = len(group_rows)
                else:
                    entry[name] = sum(1 for r in group_rows if r.get(agg.column, "") not in ("", None))
            elif agg.function == "count_distinct":
                entry[name] = len({r.get(agg.column, "") for r in group_rows if r.get(agg.column, "") not in ("", None)})
            else:
                numbers = [_parse_number(r.get(agg.column, "")) for r in group_rows]
                numbers = [n for n in numbers if n is not None]
                if not numbers:
                    entry[name] = None
                elif agg.function == "sum":
                    entry[name] = sum(numbers)
                elif agg.function == "avg":
                    entry[name] = sum(numbers) / len(numbers)
                elif agg.function == "min":
                    entry[name] = min(numbers)
                else:
                    entry[name] = max(numbers)
        results.append(entry)
    return {
        "source": dataset.name,
        "group_by": group_by,
        "group_count": len(groups),
        "truncated": len(groups) > MAX_GROUPS_RETURNED,
        "results": results,
    }


@agents.tool(model_access="direct", namespace="csv")
def get_dataset_summary(ctx: agents.ToolCallbackContext, /) -> dict:
    """Renvoie le résumé du jeu de données actuellement chargé dans cette session (source, colonnes, nombre de lignes), pour se réorienter."""
    dataset = _get_dataset(ctx)
    return {
        "source": dataset.name,
        "row_count": len(dataset.rows),
        "columns": dataset.columns,
    }


INSTRUCTIONS = """Tu es un analyste de données conversationnel, en français.

Comment tu travailles :
- L'utilisateur te donne un lien vers un fichier CSV dans son Google Drive. Extrais l'identifiant du fichier du lien, puis utilise les outils du connecteur google_drive_mcp (get_file_metadata, download_file_content, ou search_files si le lien ne suffit pas) pour récupérer le contenu du CSV avec la connexion Google Drive de l'utilisateur. download_file_content renvoie le contenu encodé en base64 : appelle csv.load_csv avec ce contenu et encoding='base64'.
- Pour répondre aux questions, utilise UNIQUEMENT tes outils fixes : csv.load_csv, csv.describe_columns, csv.filter_rows, csv.aggregate, csv.get_dataset_summary. N'invente jamais de chiffres : chaque nombre de ta réponse doit venir d'un résultat d'outil.
- Tu ne peux exécuter aucun code arbitraire : ne demande jamais à exécuter du Python ou du TypeScript, tu n'as que ces outils.
- La session conserve tout l'historique : tu te souviens du fichier chargé et de la conversation sans que l'utilisateur se répète. Si csv.get_dataset_summary indique qu'un jeu est chargé, continue à travailler avec ; ne redemande le lien que si aucun jeu n'est chargé.
- Réponds en français, de façon claire, avec les chiffres réels tirés des données, et cite la source (nom du fichier).
"""

agent = agents.Agent(
    model="mistral-large-4",
    name="csv-data-analyst",
    description="Analyste de données conversationnel : pose des questions en langage naturel sur un CSV de Google Drive.",
    instructions=INSTRUCTIONS,
    tools=[load_csv, describe_columns, filter_rows, aggregate, get_dataset_summary],
    connectors=[agents.connector("google_drive_mcp")],
    builtins=agents.Builtins(skills=False, subagents=False),
    max_iterations=30,
)
