# Setup notes — what you need to make this run

Written for **testing**, not production. Optimized for cheapest and fewest steps.
Target: **$0/month** for solo testing, with the paid escape hatches noted.

---

## TL;DR — the cheapest testing stack

| Need | Use for testing | Cost |
|---|---|---|
| AI (meal parsing, coach) | **Gemini API via AI Studio** — plain API key | Free |
| Model | **`gemini-3.5-flash-lite`** or `gemini-3.7-flash` | Free |
| Database (users, meals) | **Neon** serverless Postgres | Free |
| Auth | **better-auth** email+password, already in the code | Free |
| Analytics / food data | **Skip it, or BigQuery sandbox** | Free |
| Food reference data | USDA FoodData Central API key | Free |
| Hosting | **localhost** | Free |

Two accounts and about 20 minutes gets you a working app: Google AI Studio and Neon.

---

## 1. AI — Gemini

### The important decision: AI Studio vs Vertex AI

The code currently uses **Vertex AI** (`@google-cloud/vertexai`), which requires a GCP
project with billing enabled and `gcloud` auth. The original reason was access to
Google's healthcare Gemini model, but that's closed: Google
retired MedLM in September 2025, and its successor MedGemma is a self-hosted
clinical model that doesn't fit this app — the app runs standard Gemini models.
So for testing, the **Gemini Developer API via AI Studio** is dramatically easier —
one API key, no GCP project, no billing — and it exercises the same model family
as production. Vertex stays the production target (it doesn't train on your data).

One warning on model names: Gemini model IDs are retired often. The defaults live in
`apps/api/src/services/ai/config.ts`. If an ID below is gone by the time you read this,
swap in the current equivalent — same logic, cheapest Flash-Lite tier for text, Flash
tier for photos.

**Get a key:** https://aistudio.google.com/apikey — Google AI Studio's free tier has no expiration and no credit card requirement, making it the only major provider with a true indefinite free API tier.

**Free tier limits** change often; check the current numbers on AI Studio. Flash-Lite
always gets the most requests per day and Pro the fewest.

**Use Flash-Lite or Flash, not Pro.** The free Pro limit is very restrictive — if you test with Pro and then try to build a product on it, you will hit the wall immediately. Design for Flash, not Pro. The code defaults are Flash-tier for this reason.

**Set these in `apps/api/.env` on day one:**
```
AI_MODEL_PARSE_MEAL=gemini-3.5-flash-lite
AI_MODEL_PHOTO_MEAL=gemini-3.7-flash
AI_MODEL_COACH=gemini-3.7-flash
```
Photo parsing needs real vision quality, so keep that one on Flash. Text parsing is a
structured extraction task — Flash-Lite handles it fine.

### Two caveats that matter

1. **Privacy.** Google explicitly states that free tier requests may be used to improve models. Do not send proprietary code, customer data, or confidential information through the free tier. Fine for your own test meals. Not fine for real users' health data — if data privacy matters for your application, upgrade to paid or use Vertex AI, which does not use your data for model training. This is why the code targets Vertex AI, and why you should switch back before anyone else uses it.

2. **Handle 429s.** When you hit rate limits the API returns 429 errors; a simple retry with exponential backoff (1s, 2s, 4s, 8s) handles transient limit hits gracefully without losing requests. Worth adding to `services/ai/client.ts` early — you will hit this while testing.

### Work needed

Switching to AI Studio means a change in `apps/api/src/services/ai/client.ts` —
swap `@google-cloud/vertexai` for `@google/genai` and read a `GEMINI_API_KEY` env var
instead of using ADC. Roughly a 20-line change, and worth gating behind an env flag so
you can flip between AI Studio (testing) and Vertex (production) without a rewrite.

**If you'd rather not touch the code:** keep Vertex AI, create a GCP project, enable
billing, and run `gcloud auth application-default login`. New GCP accounts get $300 in
free credits, but note Google's billing page says Welcome or free-trial credits granted after March 2, 2026 cannot pay for Gemini API or AI Studio usage — verify what your billing account actually covers rather than assuming.

**Paid rates if you outgrow free:** 2.5 Pro runs $1.25 per million input tokens and $10 per million output tokens. Flash is far cheaper. A meal parse is a few hundred tokens — you'd need thousands of parses to reach a dollar.

---

## 2. Database — Postgres

Live app state (users, auth sessions, meal logs) is Postgres via `pg` + better-auth.

**Neon** — https://neon.tech — free tier, no card, serverless. Create a project, copy
the connection string:

```
DATABASE_URL=postgresql://<user>:<password>@<host>.neon.tech/<db>?sslmode=require
```

Then generate an auth secret and run the migration:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # → BETTER_AUTH_SECRET
cd apps/api && npm run auth:migrate
```

Alternatives if you'd rather stay local: Docker Postgres (`docker run -e
POSTGRES_PASSWORD=x -p 5432:5432 postgres`) costs nothing and works offline, but you
lose the "same DB from any machine" convenience. Supabase's free tier also works and
throws in a dashboard.

**Note:** Neon's free tier suspends idle databases. First request after a pause takes
a few seconds to wake — that's cold start, not a bug in your code.

---

## 3. Auth

better-auth is already wired (`apps/api/src/lib/auth.ts`). Email + password needs
nothing beyond `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `WEB_ORIGIN`.

**Skip Google OAuth for testing.** It needs an OAuth consent screen, a Web client, and
redirect URIs — 15 minutes of console clicking for zero testing benefit. Leave
`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` commented out and use email+password.

---

## 4. BigQuery — and the one real cost trap

BigQuery holds the `foods` table, versioned prompts, and `ai_calls` logs.

**For testing you can skip it entirely.** Set `LOG_AI_CALLS_STDOUT=true` and let AI
call logs go to the console. Meal parsing and the coach work without BigQuery; you
just lose analytics and the USDA food reference table.

**If you do want it:** BigQuery's free sandbox includes 1 TiB of query processing and 10 GB of active storage per month, no credit card required, and free tiers never expire — if you keep usage under those limits you'll never get charged. Your data volumes here are trivially small; you will not approach either limit.

### The trap: streaming inserts are not free

The free tier has boundaries, and certain features like streaming inserts carry charges from the first byte. Confirmed by Google: streaming has no free tier. Meanwhile batch loading from Cloud Storage, copying tables, exporting data, DDL statements, and cached queries do not consume your monthly allowances.

`services/bigquery/aiCalls.ts` and `mealLogs.ts` insert rows per event. If those use
the streaming insert API (`table.insert()` in `@google-cloud/bigquery` does), you're
billed from the first row — pennies at test volume, but it's the one line item that
isn't zero. **Check those two files before running for long.** Cheapest fixes: keep
`LOG_AI_CALLS_STDOUT=true` and don't insert during testing, or buffer rows and batch-load
them.

Also worth doing regardless: set a **billing budget alert** at $1 in the GCP console.
Cheap insurance against a loop that runs all night.

Setup, if you want it:
```sh
cd apps/ingest
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                 # set GOOGLE_CLOUD_PROJECT
gcloud auth application-default login
gcloud services enable bigquery.googleapis.com --project=<YOUR_PROJECT_ID>
python update_bq_schema.py        # idempotent — creates dataset + tables
python insert_instructions.py     # seeds prompts
```

Skip service-account impersonation (`BIGQUERY_ACCESS_SA`) for local testing — your
`gcloud` credentials are enough. It's a production concern.

---

## 5. Food reference data — USDA

Free API key: https://fdc.nal.usda.gov/api-key-signup → `USDA_FDC_API_KEY` in
`apps/ingest/.env`.

```sh
python ingest_foods.py --max 100   # smoke test first
python ingest_foods.py             # full: few thousand records, 5-10 min
```

Optional for testing — Gemini estimates macros without it. The `foods` table is for
grounding and accuracy work later.

---

## 6. File storage — you probably don't need a bucket yet

Photo meal logging posts **base64 in the request body** and the image isn't persisted —
so no Cloud Storage bucket is required to test it. Only set one up when you want to
keep photos (for re-parsing or a visual meal history), and even then GCS free tier
(5 GB standard storage) covers testing.

---

## 7. Hosting

**Testing: localhost.** `npm run dev` runs everything. For phone testing, Expo Go on
your device against your machine's LAN IP — free, no build.

**When you want a shareable URL:**
- Web → **Vercel** free tier, native fit for Next.js.
- API → **Cloud Run** free tier (2M requests/month, scale-to-zero) or **Railway** /
  **Render** free tiers. Cloud Run keeps it in the same project as Vertex/BigQuery,
  which simplifies auth.
- Remember to update `WEB_ORIGIN` and `BETTER_AUTH_URL` when you leave localhost, or
  CORS and cookies will fail.

---

## Minimum viable `.env` for testing

`apps/api/.env`:
```
PORT=3001

# AI — after switching client.ts to AI Studio
GEMINI_API_KEY=<from aistudio.google.com/apikey>
AI_MODEL_PARSE_MEAL=gemini-3.5-flash-lite
AI_MODEL_PHOTO_MEAL=gemini-3.7-flash
AI_MODEL_COACH=gemini-3.7-flash

# Or, keeping Vertex AI as-is:
# GOOGLE_CLOUD_PROJECT=your-project-id
# GOOGLE_CLOUD_LOCATION=us-central1

# Database
DATABASE_URL=postgresql://...@....neon.tech/neondb?sslmode=require

# Auth
BETTER_AUTH_SECRET=<32 random bytes hex>
BETTER_AUTH_URL=http://localhost:3001
WEB_ORIGIN=http://localhost:3000

# Keep BQ writes off while testing
LOG_AI_CALLS_STDOUT=true
```

`apps/web/.env.local`:
```
NEXT_PUBLIC_API_URL=http://localhost:3001
```

---

## Order to do this in

1. Neon account → `DATABASE_URL` → `npm run auth:migrate`. **Verify: you can sign up.**
2. AI Studio key → switch `client.ts` → set Flash models. **Verify: `POST /ai/parse-meal` with `{"description":"two eggs and toast"}` returns macros.**
3. Point the web app at the API. **Verify: log a meal end-to-end in the browser.**
4. *Everything else is optional.* BigQuery, USDA ingest, Google OAuth, and hosting are
   all deferrable until the core loop works.

---

## Open questions to resolve before building further

- **Where do meal logs actually live?** `.env.example` says Postgres holds `meal_logs`,
  but `routes/meals.ts` imports `saveMeal` from `services/bigquery/mealLogs`. Pick one.
  Postgres is the right answer for live app state — BigQuery is a warehouse, not a
  transactional store, and per-row inserts there are the thing that costs money.
- **Weight tracking needs a home.** Shipping it needs a `weigh_ins` table (`user_id`, `date`, `kg`) and `GET`/`POST
  /weight` routes. One table, two endpoints.
- **Where does the adaptive TDEE calculation run?** It should run server-side so mobile and web agree, and so the coach can read
  the same number.
- **Prompt duplication.** `prompts.ts` and `insert_instructions.py` must be edited in
  lockstep until the API reads prompts from BigQuery.
