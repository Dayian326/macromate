/**
 * Read/write for the `macro_mate.meal_logs` BQ table.
 *
 * Schema lives in apps/ingest/bigquery_operations.py (MEAL_LOGS_SCHEMA) — keep
 * in sync. Unlike `ai_calls` (telemetry, swallows errors), a failed meal SAVE
 * is a real error and propagates to the user.
 *
 * Every read is scoped to a single user_id — this is the wall that keeps one
 * user from ever seeing another's meals. The user_id comes from auth middleware
 * (req.userId), never from the request body.
 */
import { randomUUID } from "crypto";
import { ParsedMeal } from "../ai/schemas";
import { BQ_DATASET, bqEnabled, getBigQuery } from "./client";

const TABLE = "meal_logs";

export type MealSource = "text" | "photo" | "manual";

export interface SaveMealParams {
  userId: string;
  source: MealSource;
  meal: ParsedMeal;
  rawInput?: string;
  aiCallId?: string;
}

export interface SavedMeal {
  meal_id: string;
  user_id: string;
  logged_at: string; // ISO timestamp
  source: MealSource;
  raw_input?: string;
  meal: ParsedMeal;
  ai_call_id?: string;
  created_at: string; // ISO timestamp
}

function assertBqEnabled(): void {
  if (!bqEnabled()) {
    throw new Error(
      "BigQuery is not configured (GOOGLE_CLOUD_PROJECT unset) — meal persistence is unavailable."
    );
  }
}

/** Inserts a meal log and returns the saved record (so the client can append it locally). */
export async function saveMeal(params: SaveMealParams): Promise<SavedMeal> {
  assertBqEnabled();

  const now = new Date().toISOString();
  const mealId = randomUUID();
  const { meal } = params;

  const row = {
    meal_id: mealId,
    user_id: params.userId,
    logged_at: now,
    source: params.source,
    raw_input: params.rawInput ?? null,
    items_json: JSON.stringify(meal),
    total_kcal: meal.total_kcal ?? null,
    total_protein_g: meal.total_protein_g ?? null,
    total_carbs_g: meal.total_carbs_g ?? null,
    total_fat_g: meal.total_fat_g ?? null,
    ai_call_id: params.aiCallId ?? null,
    created_at: now,
  };

  const bq = getBigQuery();
  await bq.dataset(BQ_DATASET).table(TABLE).insert([row]);

  return {
    meal_id: mealId,
    user_id: params.userId,
    logged_at: now,
    source: params.source,
    raw_input: params.rawInput,
    meal,
    ai_call_id: params.aiCallId,
    created_at: now,
  };
}

/**
 * Lists a user's meals, newest first. If `date` (YYYY-MM-DD) is given, returns
 * only meals logged on that calendar day (UTC).
 *
 * Note: rows just inserted via streaming may take a few seconds to appear here.
 * The UI should append the SavedMeal returned by saveMeal() rather than relying
 * on an immediate re-list.
 */
export async function listMeals(
  userId: string,
  date?: string
): Promise<SavedMeal[]> {
  assertBqEnabled();

  const bq = getBigQuery();
  const params: Record<string, unknown> = { userId };
  const types: Record<string, string> = { userId: "STRING" };

  let dateClause = "";
  if (date) {
    dateClause = "AND DATE(logged_at) = @date";
    params.date = date;
    types.date = "DATE";
  }

  const query = `
    SELECT meal_id, user_id, logged_at, source, raw_input, items_json,
           ai_call_id, created_at
    FROM \`${bq.projectId}.${BQ_DATASET}.${TABLE}\`
    WHERE user_id = @userId ${dateClause}
    ORDER BY logged_at DESC
    LIMIT 200
  `;

  const [rows] = await bq.query({ query, params, types });

  return (rows as RawMealRow[]).map(toSavedMeal);
}

interface RawMealRow {
  meal_id: string;
  user_id: string;
  logged_at: { value: string } | string;
  source: MealSource;
  raw_input: string | null;
  items_json: string;
  ai_call_id: string | null;
  created_at: { value: string } | string;
}

/** BQ returns TIMESTAMP columns as { value: "..." }; normalize to ISO strings. */
function tsToIso(v: { value: string } | string): string {
  return typeof v === "string" ? v : v.value;
}

function toSavedMeal(row: RawMealRow): SavedMeal {
  return {
    meal_id: row.meal_id,
    user_id: row.user_id,
    logged_at: tsToIso(row.logged_at),
    source: row.source,
    raw_input: row.raw_input ?? undefined,
    meal: JSON.parse(row.items_json) as ParsedMeal,
    ai_call_id: row.ai_call_id ?? undefined,
    created_at: tsToIso(row.created_at),
  };
}
