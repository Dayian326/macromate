# MacroMates

Log what you ate in plain English. MacroMates parses it into calories and macros,
tracks your weight trend, and works out what you actually burn — then adjusts your
daily target to match.

Most macro trackers make you search a database and pick portion sizes. MacroMates
takes `"greek yogurt with berries and granola"` and returns the numbers.

**Stack:** TypeScript monorepo (Turborepo). Express API, Next.js web app, Expo /
React Native mobile app, Gemini on Vertex AI for parsing, Postgres (Neon) with
better-auth, BigQuery for AI call logs and USDA food data, Zod-validated AI output.

---

## What the app does

**Natural-language meal logging.** Type or speak a meal the way you'd describe it to
a person. Gemini parses it into individual food items with calories, protein, carbs,
and fat, then shows an editable review card before anything is saved — the AI guesses,
you confirm.

**Photo logging.** Snap the plate instead of describing it. Same review-before-save flow.

**Daily budget.** Calories and protein against target, with carbs and fat tracked
alongside. Meals are grouped by day and editable after the fact.

**Weight tracking with a smoothed trend (planned).** Daily scale weight is noisy — water,
sodium, time of day. MacroMates records raw weigh-ins but charts an exponentially
weighted trend line (25% smoothing), which is what actually reflects body change.
Rate of change is reported in lb or kg per week.

**Adaptive calorie targets (planned).** This is the feature that makes the app worth using.
Rather than trusting a BMR formula, MacroMates derives your real total daily energy
expenditure from your own data:

```
TDEE ≈ average daily intake − (trend weight change × 7700 kcal/kg ÷ days)
```

It then suggests a target for your goal — Lose (−450 kcal), Maintain, or Gain
(+250 kcal) — which you apply with one tap. The estimate unlocks once there's enough
signal to be honest: 6+ weigh-ins and 8+ fully logged days spanning at least 10 days.
Today's partial log is excluded from the intake average so a half-logged day can't
drag the estimate down.

**AI coach.** Ask questions about your intake. The coach receives your recent meals,
trend weight, rate of change, and expenditure estimate as context, so answers are
grounded in your actual data rather than generic advice.

---

## What's in this repo

Turborepo monorepo, npm workspaces, Node 18+.

```
apps/
  api/       Express + TypeScript. Gemini calls, meal CRUD, auth.
  web/       Next.js web client.
  native/    Expo / React Native (iOS + Android).
  ingest/    Python sidecar — BigQuery schema, versioned prompts, USDA food data.
  docs/      Product rounds and notes.
packages/
  api-client/         Shared typed HTTP client + wire types (web, native, extension).
  ui/                 Shared React Native components.
  typescript-config/  Shared tsconfig presets.
```

**API routes**

| Route | Does |
|---|---|
| `POST /ai/parse-meal` | `{ description }` → parsed meal with macros |
| `POST /ai/photo-meal` | `{ imageBase64, mimeType, hint? }` → parsed meal |
| `POST /ai/coach` | `{ message, recentIntake }` → coach reply |
| `POST /meals` | Save a reviewed meal (auth required) |
| `GET /meals?date=YYYY-MM-DD` | List the user's meals (auth required) |

Every AI response is validated against a Zod schema (`services/ai/schemas.ts`) before
it reaches the client, and every AI call is logged to BigQuery with model, latency,
and token counts.

**Data split**

- **Postgres (Neon)** — live app state: users and sessions (better-auth). Meal logs
  are meant to move here too (decided June 2026) but today still write to BigQuery.
- **BigQuery** — analytics and reference: `foods` (USDA), `ai_calls`, versioned
  `gemini_system_instructions`, and (for now) `meal_logs`.

---

## Quickstart

```sh
# 1. Install (from the repo root)
npm install

# 2. Configure
cp apps/api/.env.example apps/api/.env
# fill in DATABASE_URL, BETTER_AUTH_SECRET, GOOGLE_CLOUD_PROJECT

# 3. Auth to Google Cloud (one time per machine)
gcloud auth application-default login

# 4. Create auth tables
cd apps/api && npm run auth:migrate

# 5. Run everything
cd ../.. && npm run dev
```

API on `:3001`, web on `:3000`.

**You need accounts and keys before step 2 works.** Everything required — including
the cheapest path for testing and where the cost traps are — is in
[`SETUP-NOTES.md`](./SETUP-NOTES.md).

---

## Status

Working: text and photo meal parsing, meal save/list, auth, coach, BigQuery logging,
USDA ingest.

Designed, not yet implemented: weight tracking and adaptive targets (they need a
`weigh_ins` table plus a `/weight` route),
onboarding flow for initial targets.

Known gap: prompts exist in two places — `apps/api/src/services/ai/prompts.ts` (what
the API actually uses) and `apps/ingest/insert_instructions.py` (versioned in
BigQuery). They must be edited together until the API reads from BigQuery.
