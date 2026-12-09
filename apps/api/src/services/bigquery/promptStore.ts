/**
 * Reads the active Gemini system prompt for each route from the BQ
 * `gemini_system_instructions` table, with a 5-minute in-memory cache.
 *
 * Falls back to the hardcoded prompts in `services/ai/prompts.ts` if BQ
 * is unreachable — so local dev without a configured BQ project still
 * works, and a transient BQ outage doesn't break user requests.
 *
 * The Python sidecar (apps/ingest/insert_instructions.py) is the writer
 * for this table. This file is read-only.
 */
import {
  COACH_PROMPT,
  PARSE_MEAL_PROMPT,
  PHOTO_MEAL_PROMPT,
} from "../ai/prompts";
import { RouteName } from "../ai/config";
import { BQ_DATASET, bqEnabled, getBigQuery } from "./client";

const TABLE = "gemini_system_instructions";
const CACHE_TTL_MS = 5 * 60 * 1000;

const FALLBACK: Record<RouteName, { version: string; text: string }> = {
  parseMeal: { version: PARSE_MEAL_PROMPT.version, text: PARSE_MEAL_PROMPT.system },
  photoMeal: { version: PHOTO_MEAL_PROMPT.version, text: PHOTO_MEAL_PROMPT.system },
  coach: { version: COACH_PROMPT.version, text: COACH_PROMPT.system },
};

interface CacheEntry {
  version: string;
  text: string;
  fetchedAt: number;
}

const cache = new Map<RouteName, CacheEntry>();

export interface ActivePrompt {
  version: string;
  text: string;
}

export async function getActivePrompt(route: RouteName): Promise<ActivePrompt> {
  const cached = cache.get(route);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { version: cached.version, text: cached.text };
  }

  if (!bqEnabled()) {
    return FALLBACK[route];
  }

  try {
    const bq = getBigQuery();
    const query = `
      SELECT instruction_id, instructions_text, version
      FROM \`${bq.projectId}.${BQ_DATASET}.${TABLE}\`
      WHERE route = @route AND is_active = TRUE
      ORDER BY version DESC, created_at DESC
      LIMIT 1
    `;
    const [rows] = await bq.query({
      query,
      params: { route },
      types: { route: "STRING" },
    });

    if (rows.length === 0) {
      // No row in BQ yet (insert_instructions.py hasn't been run).
      // Fall back silently so the API still works.
      return FALLBACK[route];
    }

    const row = rows[0] as { instruction_id: string; instructions_text: string; version: number };
    const versionStr = `${route}@bq.v${row.version}#${row.instruction_id.slice(0, 8)}`;
    const entry: CacheEntry = {
      version: versionStr,
      text: row.instructions_text,
      fetchedAt: Date.now(),
    };
    cache.set(route, entry);
    return { version: entry.version, text: entry.text };
  } catch (err) {
    console.warn(
      `[promptStore] BQ read failed for route=${route}, using fallback. Error:`,
      err instanceof Error ? err.message : err
    );
    return FALLBACK[route];
  }
}

/** For tests / on-demand refresh. */
export function clearPromptCache(): void {
  cache.clear();
}
