"""
Bootstrap or update the Macro-Mate BigQuery schema.

Safe to run as many times as you want. Creates anything missing,
non-destructive on existing tables.

Usage:
    cd apps/ingest
    python update_bq_schema.py
"""
import os

from dotenv import load_dotenv

from bigquery_operations import create_or_update_schema, init_bigquery_client

load_dotenv()

PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT")

if __name__ == "__main__":
    if not PROJECT_ID:
        raise SystemExit("GOOGLE_CLOUD_PROJECT not set. See apps/ingest/.env.example")

    print(f"Initializing BigQuery client for project: {PROJECT_ID}")
    init_bigquery_client(PROJECT_ID)
    print("Creating or updating schema...")
    create_or_update_schema()
    print("Done.")
