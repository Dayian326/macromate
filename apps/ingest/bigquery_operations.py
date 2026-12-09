"""
Central BigQuery module for Macro-Mate.

This is the only file in the codebase that should construct a BigQuery
client. Everything else (schema scripts, prompt loaders, food ingest)
imports from here.

Two things to know if you're new to this pattern:

1. **Service-account impersonation (prod only).** When BIGQUERY_ACCESS_SA
   is set in the environment, the script runs as your default
   credentials but elevates to `bq-access-sa` only for the BigQuery
   call. This means the human running the script never needs direct BQ
   access — they just need permission to impersonate the SA. For local
   dev, leave BIGQUERY_ACCESS_SA unset and the client uses your ADC
   directly. See apps/ingest/README.md.

2. **Idempotent schema management.** `create_or_update_schema()` is
   safe to run as many times as you want. It creates the dataset if
   missing, creates tables if missing, and adds new columns to existing
   tables. It does NOT drop columns or change types — those need manual
   migrations. Edit the SCHEMAS dict to evolve the model.
"""

import datetime
import logging
import os
from typing import Optional

import google.auth
from google.auth import impersonated_credentials
from google.cloud import bigquery
from google.cloud.exceptions import NotFound

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

# --- Configuration ---
BIGQUERY_DATASET_ID = "macro_mate"

FOODS_TABLE_ID = "foods"
MEAL_LOGS_TABLE_ID = "meal_logs"
USERS_TABLE_ID = "users"
SYSTEM_INSTRUCTIONS_TABLE_ID = "gemini_system_instructions"
AI_CALLS_TABLE_ID = "ai_calls"

# Set by init_bigquery_client()
BIGQUERY_PROJECT_ID: Optional[str] = None
BIGQUERY_ACCESS_SA: Optional[str] = None

_client_instance: Optional[bigquery.Client] = None


def init_bigquery_client(project_id: str, access_sa: Optional[str] = None) -> None:
    """Configure module-level state. Call this once at the start of every script."""
    global BIGQUERY_PROJECT_ID, BIGQUERY_ACCESS_SA, _client_instance
    BIGQUERY_PROJECT_ID = project_id
    BIGQUERY_ACCESS_SA = access_sa or os.environ.get("BIGQUERY_ACCESS_SA")
    _client_instance = None  # Force re-init on next get_bigquery_client()
    logger.info(
        f"BigQuery configured for project={project_id}, "
        f"impersonation_sa={BIGQUERY_ACCESS_SA or 'none (using ADC directly)'}"
    )


def get_bigquery_client() -> bigquery.Client:
    """Lazy singleton. Returns an impersonated client if BIGQUERY_ACCESS_SA is set."""
    global _client_instance
    if _client_instance is not None:
        return _client_instance

    if BIGQUERY_PROJECT_ID is None:
        raise ConnectionError(
            "BigQuery not configured. Call init_bigquery_client(project_id) first."
        )

    if BIGQUERY_ACCESS_SA:
        base_creds, _ = google.auth.default(
            scopes=["https://www.googleapis.com/auth/cloud-platform"]
        )
        impersonated = impersonated_credentials.Credentials(
            source_credentials=base_creds,
            target_principal=BIGQUERY_ACCESS_SA,
            target_scopes=[
                "https://www.googleapis.com/auth/bigquery",
                "https://www.googleapis.com/auth/cloud-platform",
            ],
            lifetime=300,
        )
        _client_instance = bigquery.Client(project=BIGQUERY_PROJECT_ID, credentials=impersonated)
        logger.info(f"BQ client created with impersonation: {BIGQUERY_ACCESS_SA}")
    else:
        _client_instance = bigquery.Client(project=BIGQUERY_PROJECT_ID)
        logger.info("BQ client created with default credentials (no impersonation)")

    return _client_instance


# --- Schemas ---

FOODS_SCHEMA = [
    bigquery.SchemaField("food_id", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("source", "STRING", mode="REQUIRED"),  # "USDA_FDC", "OpenFoodFacts", "Manual"
    bigquery.SchemaField("source_id", "STRING", mode="NULLABLE"),  # original ID from source
    bigquery.SchemaField("name", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("brand", "STRING", mode="NULLABLE"),
    bigquery.SchemaField("serving_size_g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("serving_description", "STRING", mode="NULLABLE"),
    bigquery.SchemaField("kcal_per_100g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("protein_per_100g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("carbs_per_100g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("fat_per_100g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("fiber_per_100g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("sugar_per_100g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("created_at", "TIMESTAMP", mode="REQUIRED"),
    bigquery.SchemaField("last_updated", "TIMESTAMP", mode="NULLABLE"),
]

MEAL_LOGS_SCHEMA = [
    bigquery.SchemaField("meal_id", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("user_id", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("logged_at", "TIMESTAMP", mode="REQUIRED"),
    bigquery.SchemaField("source", "STRING", mode="REQUIRED"),  # "text" | "photo" | "manual"
    bigquery.SchemaField("raw_input", "STRING", mode="NULLABLE"),  # original text or photo gcs_uri
    bigquery.SchemaField("items_json", "STRING", mode="REQUIRED"),  # parsed meal JSON
    bigquery.SchemaField("total_kcal", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("total_protein_g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("total_carbs_g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("total_fat_g", "FLOAT", mode="NULLABLE"),
    bigquery.SchemaField("ai_call_id", "STRING", mode="NULLABLE"),  # links to ai_calls
    bigquery.SchemaField("created_at", "TIMESTAMP", mode="REQUIRED"),
]

USERS_SCHEMA = [
    bigquery.SchemaField("user_id", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("email", "STRING", mode="NULLABLE"),
    bigquery.SchemaField("display_name", "STRING", mode="NULLABLE"),
    bigquery.SchemaField("created_at", "TIMESTAMP", mode="REQUIRED"),
    bigquery.SchemaField("last_seen_at", "TIMESTAMP", mode="NULLABLE"),
]

SYSTEM_INSTRUCTIONS_SCHEMA = [
    bigquery.SchemaField("instruction_id", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("route", "STRING", mode="REQUIRED"),  # "parseMeal" | "photoMeal" | "coach"
    bigquery.SchemaField("instructions_text", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("version", "INTEGER", mode="REQUIRED"),
    bigquery.SchemaField("is_active", "BOOLEAN", mode="REQUIRED"),
    bigquery.SchemaField("created_at", "TIMESTAMP", mode="REQUIRED"),
]

AI_CALLS_SCHEMA = [
    bigquery.SchemaField("request_id", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("route", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("model", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("prompt_version", "STRING", mode="REQUIRED"),
    bigquery.SchemaField("input", "STRING", mode="NULLABLE"),  # JSON
    bigquery.SchemaField("output", "STRING", mode="NULLABLE"),  # JSON
    bigquery.SchemaField("latency_ms", "INTEGER", mode="NULLABLE"),
    bigquery.SchemaField("input_tokens", "INTEGER", mode="NULLABLE"),
    bigquery.SchemaField("output_tokens", "INTEGER", mode="NULLABLE"),
    bigquery.SchemaField("error", "STRING", mode="NULLABLE"),
    bigquery.SchemaField("timestamp", "TIMESTAMP", mode="REQUIRED"),
]

SCHEMAS = {
    FOODS_TABLE_ID: FOODS_SCHEMA,
    MEAL_LOGS_TABLE_ID: MEAL_LOGS_SCHEMA,
    USERS_TABLE_ID: USERS_SCHEMA,
    SYSTEM_INSTRUCTIONS_TABLE_ID: SYSTEM_INSTRUCTIONS_SCHEMA,
    AI_CALLS_TABLE_ID: AI_CALLS_SCHEMA,
}


def create_or_update_schema() -> None:
    """
    Idempotent. Creates dataset/tables if missing, adds missing columns to
    existing tables. Never drops or alters existing columns.
    """
    client = get_bigquery_client()
    dataset_ref = client.dataset(BIGQUERY_DATASET_ID)

    try:
        client.get_dataset(dataset_ref)
        logger.info(f"Dataset '{BIGQUERY_DATASET_ID}' already exists.")
    except NotFound:
        logger.info(f"Dataset '{BIGQUERY_DATASET_ID}' not found, creating it.")
        client.create_dataset(dataset_ref)

    for table_id, schema in SCHEMAS.items():
        table_ref = dataset_ref.table(table_id)
        try:
            table = client.get_table(table_ref)
            current_field_names = {f.name for f in table.schema}
            new_fields = [f for f in schema if f.name not in current_field_names]
            if new_fields:
                table.schema = list(table.schema) + new_fields
                client.update_table(table, ["schema"])
                added = ", ".join(f.name for f in new_fields)
                logger.info(f"Table '{table_id}': added columns [{added}]")
            else:
                logger.info(f"Table '{table_id}' schema up to date.")
        except NotFound:
            table = bigquery.Table(table_ref, schema=schema)
            client.create_table(table)
            logger.info(f"Table '{table_id}' created.")


# --- System instructions (versioned prompts) ---

def insert_system_instructions(
    instruction_id: str,
    route: str,
    instructions_text: str,
    version: int,
    is_active: bool,
) -> bool:
    """
    Inserts a new prompt row. If is_active=True, you probably also want to
    set every other row for the same route to is_active=False — call
    deactivate_other_versions() first.
    """
    client = get_bigquery_client()
    table_ref = client.dataset(BIGQUERY_DATASET_ID).table(SYSTEM_INSTRUCTIONS_TABLE_ID)
    now = datetime.datetime.now(datetime.timezone.utc)

    row = {
        "instruction_id": instruction_id,
        "route": route,
        "instructions_text": instructions_text,
        "version": version,
        "is_active": is_active,
        "created_at": now.isoformat(),
    }
    errors = client.insert_rows_json(table_ref, [row])
    if errors:
        logger.error(f"Failed to insert instructions for route={route}: {errors}")
        return False
    logger.info(f"Inserted instructions: route={route}, version={version}, active={is_active}")
    return True


def deactivate_other_versions(route: str, except_instruction_id: str) -> None:
    """Sets is_active=FALSE on every row for `route` except the named instruction_id."""
    client = get_bigquery_client()
    table_ref = client.dataset(BIGQUERY_DATASET_ID).table(SYSTEM_INSTRUCTIONS_TABLE_ID)
    query = f"""
        UPDATE `{table_ref.project}.{table_ref.dataset_id}.{table_ref.table_id}`
        SET is_active = FALSE
        WHERE route = @route AND instruction_id != @except_id AND is_active = TRUE
    """
    job_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter("route", "STRING", route),
            bigquery.ScalarQueryParameter("except_id", "STRING", except_instruction_id),
        ]
    )
    client.query(query, job_config=job_config).result()
    logger.info(f"Deactivated older active versions for route={route}")


def get_active_instructions(route: str) -> Optional[str]:
    """Returns the currently active prompt text for a given route, or None."""
    client = get_bigquery_client()
    table_ref = client.dataset(BIGQUERY_DATASET_ID).table(SYSTEM_INSTRUCTIONS_TABLE_ID)
    query = f"""
        SELECT instructions_text
        FROM `{table_ref.project}.{table_ref.dataset_id}.{table_ref.table_id}`
        WHERE route = @route AND is_active = TRUE
        ORDER BY version DESC, created_at DESC
        LIMIT 1
    """
    job_config = bigquery.QueryJobConfig(
        query_parameters=[bigquery.ScalarQueryParameter("route", "STRING", route)]
    )
    rows = list(client.query(query, job_config=job_config).result())
    return rows[0].instructions_text if rows else None


# --- Food bulk insert ---

def insert_foods(rows: list[dict]) -> bool:
    """
    Bulk insert into the foods table. Each row must match FOODS_SCHEMA.
    Timestamps should be ISO 8601 strings.
    """
    if not rows:
        return True
    client = get_bigquery_client()
    table_ref = client.dataset(BIGQUERY_DATASET_ID).table(FOODS_TABLE_ID)
    errors = client.insert_rows_json(table_ref, rows)
    if errors:
        logger.error(f"Failed to insert {len(rows)} food rows: {errors[:3]}...")
        return False
    logger.info(f"Inserted {len(rows)} food rows.")
    return True
