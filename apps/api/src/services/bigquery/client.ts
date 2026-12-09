/**
 * Node port of the `apps/ingest/bigquery_operations.py` client pattern.
 *
 * One file owns BigQuery client construction. Everything else imports
 * `getBigQuery()` and never constructs a client of its own.
 *
 * Two modes, controlled by env vars:
 *   - Local dev: GOOGLE_CLOUD_PROJECT set, BIGQUERY_ACCESS_SA unset.
 *     Uses Application Default Credentials directly (gcloud login).
 *   - Prod:      Both set. Default creds (Cloud Run SA) are
 *     short-lived-token-exchanged to BIGQUERY_ACCESS_SA so only that SA
 *     ever holds BQ permissions. Same pattern as the Python sidecar.
 */
import { BigQuery } from "@google-cloud/bigquery";
import { GoogleAuth, Impersonated } from "google-auth-library";

export const BQ_DATASET = "macro_mate";

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT ?? "";
const ACCESS_SA = process.env.BIGQUERY_ACCESS_SA ?? "";

let cached: BigQuery | null = null;

export function getBigQuery(): BigQuery {
  if (cached) return cached;

  if (!PROJECT_ID) {
    throw new Error(
      "GOOGLE_CLOUD_PROJECT not set — set it in apps/api/.env. See .env.example."
    );
  }

  if (ACCESS_SA) {
    const auth = new GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    });
    const impersonated = new Impersonated({
      sourceClient: auth as never,
      targetPrincipal: ACCESS_SA,
      targetScopes: [
        "https://www.googleapis.com/auth/bigquery",
        "https://www.googleapis.com/auth/cloud-platform",
      ],
      lifetime: 300,
    });
    cached = new BigQuery({
      projectId: PROJECT_ID,
      authClient: impersonated as never,
    });
    console.log(`[bq] client initialized (impersonating ${ACCESS_SA})`);
  } else {
    cached = new BigQuery({ projectId: PROJECT_ID });
    console.log("[bq] client initialized (using ADC directly, no impersonation)");
  }

  return cached;
}

export function bqEnabled(): boolean {
  return Boolean(PROJECT_ID);
}
