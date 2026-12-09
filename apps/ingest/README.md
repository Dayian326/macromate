# apps/ingest — Python BigQuery sidecar

This is the **data plane** for Macro-Mate. The Node API in `apps/api` is
the application plane — it serves requests from the web, native, and
(future) browser extension clients. The Python here:

1. Manages the BigQuery schema (creates/updates tables).
2. Manages versioned Gemini system prompts (one row per version, latest
   active version is what the API uses).
3. Ingests reference nutrition data (USDA FoodData Central) into the
   `foods` table.

Why Python and not Node? The pattern is lifted from another project
where it's proven, and Python's BigQuery client + ecosystem (pandas, ETL
libs) is meaningfully nicer for bulk data work. The Node API just reads
from BQ via `@google-cloud/bigquery`.

---

## First-time setup (you have to do this once)

You need: Python 3.10+, a GCP project with billing enabled, and the
`gcloud` CLI.

```sh
cd apps/ingest

# 1. Create a venv (recommended)
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Mac/Linux:
source .venv/bin/activate

# 2. Install deps
pip install -r requirements.txt

# 3. Set env vars
cp .env.example .env
# Edit .env and set GOOGLE_CLOUD_PROJECT to your project ID

# 4. Auth (one time per machine)
gcloud auth application-default login

# 5. Enable BigQuery API on your project (one time per project)
gcloud services enable bigquery.googleapis.com --project=<YOUR_PROJECT_ID>
```

---

## What each script does

### `update_bq_schema.py`

Bootstraps or evolves the `macro_mate` dataset and all its tables.
**Idempotent** — safe to run as many times as you want.

```sh
python update_bq_schema.py
```

Creates these tables in the `macro_mate` dataset:
- `foods` — nutrition reference data (seeded from USDA)
- `meal_logs` — every meal a user logs (eventually populated by the
  Node API as users log meals)
- `users` — lightweight user records
- `gemini_system_instructions` — versioned prompts, latest active row is
  what the API uses
- `ai_calls` — every AI call (input, output, model, latency, tokens)

To add a new column to an existing table: edit the schema in
`bigquery_operations.py` and re-run this script. It detects missing
columns and adds them. (It does NOT drop columns or change types —
those need a manual migration.)

### `insert_instructions.py`

Seeds (or updates) the active Gemini prompt for each route.

```sh
python insert_instructions.py             # all three routes
python insert_instructions.py parseMeal   # one route only
```

To change a prompt:
1. Open `insert_instructions.py`
2. Edit the prompt string and bump its `VERSION` constant
3. Re-run the script
4. The new version becomes `is_active = TRUE`, old versions are
   automatically deactivated

### `ingest_foods.py`

Pulls Foundation + SR Legacy foods from USDA FoodData Central into the
`foods` table. Get a free API key at
https://fdc.nal.usda.gov/api-key-signup and add it to your `.env`.

```sh
# Smoke test with 100 records first
python ingest_foods.py --max 100

# Full backfill (a few thousand records, ~5-10 min)
python ingest_foods.py
```

---

## Service account impersonation (prod only)

Locally, the scripts use your `gcloud` credentials directly. In prod (or
if you want to test the prod path), set `BIGQUERY_ACCESS_SA` in `.env` to
the service account email. The script will use `google-auth`
impersonation — your default credentials short-lived-token-exchange to
the SA. See `apps/ingest/.env.example` for the format.

You need:
- A service account `bq-access-sa@<project>.iam.gserviceaccount.com`
- Yourself granted `roles/iam.serviceAccountTokenCreator` on that SA
- That SA granted `roles/bigquery.dataEditor` and `roles/bigquery.user`
  on the `macro_mate` dataset

---

## How this connects to the rest of the codebase

```
apps/ingest/  (Python — this folder)
   │
   │  writes prompts → reads prompts
   ▼
BigQuery `macro_mate` dataset
   ▲
   │  writes ai_calls + meal_logs / reads foods + prompts
   │
apps/api/  (Express + TS)
   │
   │  serves HTTP
   ▼
apps/web/  apps/native/  apps/extension/ (planned)
```

The Node API currently still reads prompts from
`apps/api/src/services/ai/prompts.ts` as the source of truth. The
migration to "API reads prompts from BQ" is a planned step. Until then, **the strings in `insert_instructions.py`
must stay in sync with `apps/api/src/services/ai/prompts.ts`** — both
files are commented to remind you.
