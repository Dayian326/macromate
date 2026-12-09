import { insertAiCall } from "../bigquery/aiCalls";
import { RouteName } from "./config";

/**
 * Records every AI call. Writes to BigQuery (`macro_mate.ai_calls`) when
 * GOOGLE_CLOUD_PROJECT is configured, and also echoes to stdout for local
 * dev visibility. BQ failures are swallowed inside insertAiCall().
 *
 * Set LOG_AI_CALLS_STDOUT=false to silence the stdout echo.
 */
export interface AiCallRecord {
  route: RouteName;
  model: string;
  request_id: string;
  prompt_version: string;
  input: unknown;
  output: unknown;
  latency_ms: number;
  input_tokens?: number;
  output_tokens?: number;
  error?: string;
  timestamp: string;
}

const STDOUT_ENABLED = process.env.LOG_AI_CALLS_STDOUT !== "false";

export async function logAiCall(record: AiCallRecord): Promise<void> {
  if (STDOUT_ENABLED) {
    console.log(JSON.stringify({ type: "ai_call", ...record }));
  }
  await insertAiCall(record);
}
