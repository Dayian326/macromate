/**
 * The single Postgres (Neon) connection pool for the API.
 *
 * Postgres holds live transactional app state: users + auth (managed by
 * better-auth). meal_logs is planned to move here; today it still lives in
 * BigQuery (services/bigquery/mealLogs.ts) alongside ai_calls, foods, prompts.
 *
 * Everything that needs Postgres imports `pool` from here; never construct
 * a second Pool.
 */
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  // Fail loud at startup rather than on first query — auth + persistence
  // are core, not optional like the BQ telemetry.
  throw new Error(
    "DATABASE_URL is not set — add your Neon Postgres connection string to apps/api/.env (see .env.example)."
  );
}

export const pool = new Pool({ connectionString });

export function pgEnabled(): boolean {
  return Boolean(connectionString);
}
