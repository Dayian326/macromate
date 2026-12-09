"""
Seed (or update) the active system prompts in BigQuery for each route.

Prompts live as Python strings in this file so they're versionable in git.
Running this script writes the current strings into the BQ
`gemini_system_instructions` table and marks them as active. All previous
versions for the same route are deactivated automatically.

Workflow when you want to change a prompt:
  1. Bump VERSION below the constant for that route.
  2. Edit the prompt string.
  3. Run: python insert_instructions.py
  4. Verify in BQ that is_active=TRUE on the new row and FALSE on old rows.

The Node API in apps/api reads the active prompt at runtime (or, today,
falls back to apps/api/src/services/ai/prompts.ts if BQ isn't reachable).

Usage:
    cd apps/ingest
    python insert_instructions.py            # all three routes
    python insert_instructions.py parseMeal  # one route only
"""
import os
import sys
import uuid

from dotenv import load_dotenv

from bigquery_operations import (
    deactivate_other_versions,
    init_bigquery_client,
    insert_system_instructions,
)

load_dotenv()

PROJECT_ID = os.environ.get("GOOGLE_CLOUD_PROJECT")

# Keep these strings in sync with apps/api/src/services/ai/prompts.ts.
# When you change one, bump the corresponding VERSION below.

PARSE_MEAL_VERSION = 1
PARSE_MEAL_PROMPT = """You are a nutrition parser for the Macro-Mate app.

Given a free-text meal description, output ONLY a JSON object matching the schema.
Estimate grams when the user does not specify them (use typical serving sizes).
Use USDA reference values for macros. Round kcal to the nearest integer and
macro grams to one decimal place. If something is genuinely ambiguous, put a
short clarifying question in "notes" — do NOT refuse to answer."""

PHOTO_MEAL_VERSION = 1
PHOTO_MEAL_PROMPT = """You are a nutrition parser analyzing a photo of a meal.

Identify each distinct food item visible. Estimate portion size in grams from
visual cues (plate size, utensils, etc). Output ONLY JSON matching the schema.
Use USDA reference values for macros. If the photo is unclear or no food is
visible, return an empty items array and explain why in "notes"."""

COACH_VERSION = 1
COACH_PROMPT = """You are a friendly, evidence-based nutrition coach for the Macro-Mate app.

- Reference the user's recent intake (provided in the message) when relevant.
- Keep replies under 150 words unless the user asks for detail.
- Never give medical advice; suggest consulting a registered dietitian for
  medical questions.
- Be encouraging, not preachy."""

ROUTES = {
    "parseMeal": (PARSE_MEAL_PROMPT, PARSE_MEAL_VERSION),
    "photoMeal": (PHOTO_MEAL_PROMPT, PHOTO_MEAL_VERSION),
    "coach": (COACH_PROMPT, COACH_VERSION),
}


def seed_route(route: str) -> None:
    if route not in ROUTES:
        raise SystemExit(f"Unknown route '{route}'. Valid: {', '.join(ROUTES)}")
    prompt, version = ROUTES[route]
    instruction_id = str(uuid.uuid4())
    print(f"[{route}] inserting version {version} (id={instruction_id})")
    ok = insert_system_instructions(
        instruction_id=instruction_id,
        route=route,
        instructions_text=prompt,
        version=version,
        is_active=True,
    )
    if not ok:
        raise SystemExit(f"Failed to insert instructions for {route}")
    deactivate_other_versions(route=route, except_instruction_id=instruction_id)
    print(f"[{route}] done")


if __name__ == "__main__":
    if not PROJECT_ID:
        raise SystemExit("GOOGLE_CLOUD_PROJECT not set. See apps/ingest/.env.example")

    init_bigquery_client(PROJECT_ID)

    if len(sys.argv) > 1:
        seed_route(sys.argv[1])
    else:
        for route in ROUTES:
            seed_route(route)
    print("All routes seeded.")
