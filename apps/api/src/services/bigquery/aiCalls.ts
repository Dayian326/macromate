/**
 * Inserts AI call traces into the `macro_mate.ai_calls` BQ table.
 *
 * Schema (defined in apps/ingest/bigquery_operations.py — keep in sync):
 *   request_id, route, model, prompt_version, input, output (JSON strings),
 *   latency_ms, input_tokens, output_tokens, error, timestamp
 *
 * Failures here NEVER propagate to the caller. We log and swallow — a
 * BQ outage shouldn't take down user requests just because we couldn't
 * record telemetry.
 */
import { RouteName } from "../ai/config";
import { BQ_DATASET, bqEnabled, getBigQuery } from "./client";

const TABLE = "ai_calls";

export interface AiCallRow {
  request_id: string;
  route: RouteName;
  model: string;
  prompt_version: string;
  input: unknown;
  output: unknown;
  latency_ms: number;
  input_tokens?: number;
  output_tokens?: number;
  error?: string;
  timestamp: string;
}

export async function insertAiCall(record: AiCallRow): Promise<void> {
  if (!bqEnabled()) return;

  try {
    const bq = getBigQuery();
    await bq
      .dataset(BQ_DATASET)
      .table(TABLE)
      .insert({
        request_id: record.request_id,
        route: record.route,
        model: record.model,
        prompt_version: record.prompt_version,
        input: record.input != null ? JSON.stringify(record.input) : null,
        output: record.output != null ? JSON.stringify(record.output) : null,
        latency_ms: record.latency_ms,
        input_tokens: record.input_tokens ?? null,
        output_tokens: record.output_tokens ?? null,
        error: record.error ?? null,
        timestamp: record.timestamp,
      });
  } catch (err) {
    console.warn(
      `[aiCalls] BQ insert failed for request_id=${record.request_id}:`,
      err instanceof Error ? err.message : err
    );
  }
}
