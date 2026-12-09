"""
Pull foundation / SR Legacy foods from USDA FoodData Central and insert
them into the Macro-Mate `foods` table.

This is a STUB. The current implementation hits the public USDA API at
https://api.nal.usda.gov/fdc/v1 — get a free API key at
https://fdc.nal.usda.gov/api-key-signup and set USDA_FDC_API_KEY in
apps/ingest/.env.

USDA exposes a few data types:
  - Foundation foods    (~200 entries, highest quality, generic)
  - SR Legacy           (~7,000 entries, generic foods, well-curated)
  - Survey (FNDDS)      (~7,000 entries, what-we-eat-in-America)
  - Branded             (~1,000,000 entries, label-derived)

For our v1 we ingest Foundation + SR Legacy only — that's enough generic
coverage to seed the parser, and branded foods are noisy. Branded comes
later if/when we need it.

The full USDA dataset is also available as a downloadable bundle
(https://fdc.nal.usda.gov/download-datasets) — for the initial backfill
that's far faster than paging through the API. Consider switching to that
once we know the schema mapping below is right.

Usage:
    cd apps/ingest
    python ingest_foods.py --max 100        # smoke test
    python ingest_foods.py                  # full backfill
"""
import argparse
import datetime
import os
import sys
import time
import uuid
from typing import Optional

import requests
from dotenv import load_dotenv

from bigquery_operations import init_bigquery_client, insert_foods

load_dotenv()

PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT")
USDA_API_KEY = os.environ.get("USDA_FDC_API_KEY")
USDA_BASE_URL = "https://api.nal.usda.gov/fdc/v1"
BATCH_SIZE = 200
INSERT_CHUNK = 500


def fetch_page(page_number: int, data_types: list[str]) -> dict:
    """Fetch one page of foods from USDA."""
    url = f"{USDA_BASE_URL}/foods/list"
    params = {
        "api_key": USDA_API_KEY,
        "dataType": ",".join(data_types),
        "pageSize": BATCH_SIZE,
        "pageNumber": page_number,
    }
    r = requests.get(url, params=params, timeout=30)
    r.raise_for_status()
    return r.json()


# USDA nutrient numbers: https://fdc.nal.usda.gov/docs/Nutrient_Numbers.pdf
# Most relevant for macros (per 100g):
#   208 = Energy (kcal)
#   203 = Protein
#   205 = Carbohydrate, by difference
#   204 = Total lipid (fat)
#   291 = Fiber, total dietary
#   269 = Sugars, total
NUTRIENT_MAP = {
    "kcal_per_100g": "208",
    "protein_per_100g": "203",
    "carbs_per_100g": "205",
    "fat_per_100g": "204",
    "fiber_per_100g": "291",
    "sugar_per_100g": "269",
}


def extract_nutrient(food: dict, nutrient_number: str) -> Optional[float]:
    for n in food.get("foodNutrients", []):
        # API returns either {"nutrient": {"number": "..."}} or {"number": "..."}
        num = n.get("number") or n.get("nutrient", {}).get("number")
        if num == nutrient_number:
            return n.get("amount") or n.get("value")
    return None


def transform(food: dict, now_iso: str) -> dict:
    """Map a USDA food record to our `foods` schema."""
    row = {
        "food_id": str(uuid.uuid4()),
        "source": "USDA_FDC",
        "source_id": str(food.get("fdcId")),
        "name": food.get("description") or "unknown",
        "brand": food.get("brandOwner"),
        "serving_size_g": None,  # Foundation/SR Legacy nutrients are per 100g
        "serving_description": None,
        "created_at": now_iso,
        "last_updated": now_iso,
    }
    for col, num in NUTRIENT_MAP.items():
        row[col] = extract_nutrient(food, num)
    return row


def main(max_records: Optional[int]) -> None:
    if not PROJECT_ID:
        raise SystemExit("GOOGLE_CLOUD_PROJECT not set. See apps/ingest/.env.example")
    if not USDA_API_KEY:
        raise SystemExit("USDA_FDC_API_KEY not set. Get one at https://fdc.nal.usda.gov/api-key-signup")

    init_bigquery_client(PROJECT_ID)
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    data_types = ["Foundation", "SR Legacy"]

    buffer: list[dict] = []
    total = 0
    page = 1

    while True:
        print(f"Fetching page {page}...")
        page_data = fetch_page(page, data_types)
        if not page_data:
            break

        for food in page_data:
            buffer.append(transform(food, now_iso))
            total += 1
            if max_records and total >= max_records:
                break

        if len(buffer) >= INSERT_CHUNK:
            insert_foods(buffer)
            buffer = []

        if max_records and total >= max_records:
            break
        if len(page_data) < BATCH_SIZE:
            break

        page += 1
        time.sleep(0.5)  # be polite to the USDA API

    if buffer:
        insert_foods(buffer)

    print(f"Done. Inserted {total} foods.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--max", type=int, default=None, help="cap on records (for smoke testing)")
    args = parser.parse_args()
    main(args.max)
