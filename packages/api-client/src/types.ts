/**
 * Wire types for the Macro-Mate API. This package is the SINGLE SOURCE OF
 * TRUTH for these shapes across web, native, and the extension.
 *
 * The API validates with Zod (apps/api/src/services/ai/schemas.ts). These
 * interfaces must stay structurally compatible with those schemas. If you
 * change one, change the other.
 */

export interface MealItem {
  food: string;
  grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface ParsedMeal {
  items: MealItem[];
  total_kcal: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  notes?: string;
}

export interface CoachReply {
  reply: string;
}

/** Request body for POST /ai/photo-meal. */
export interface PhotoMealInput {
  /** Base64-encoded image bytes (no data: URI prefix). */
  imageBase64: string;
  /** e.g. "image/jpeg", "image/png". */
  mimeType: string;
  /** Optional free-text hint, e.g. "this is a lunch portion". */
  hint?: string;
}

/** Request body for POST /ai/coach. */
export interface CoachInput {
  message: string;
  /** Recent parsed meals to give the coach context. */
  recentIntake?: ParsedMeal[];
}

export type MealSource = "text" | "photo" | "manual";

/** Request body for POST /meals. */
export interface SaveMealInput {
  source: MealSource;
  meal: ParsedMeal;
  /** Original text or photo reference that produced this meal. */
  rawInput?: string;
  /** Links this saved meal back to the ai_calls trace, if known. */
  aiCallId?: string;
}

/** A meal as stored in and returned by the API. */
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
