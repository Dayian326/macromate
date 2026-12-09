/**
 * Per-route model configuration.
 *
 * Why this exists: each route gets the cheapest current-generation model
 * that does its job well — Flash-Lite for text extraction, Flash where
 * vision quality or conversation matters. Model generations retire fast
 * (the 2.5 family we started on is being phased out through 2026), so when
 * these age out, change the value here — nothing else. Defaults verified
 * against the live project 2026-08-23.
 */
export type RouteName = "parseMeal" | "photoMeal" | "coach";

export interface RouteModelConfig {
  model: string;
  temperature: number;
  maxOutputTokens: number;
}

export const MODEL_CONFIG: Record<RouteName, RouteModelConfig> = {
  parseMeal: {
    model: process.env.AI_MODEL_PARSE_MEAL ?? "gemini-3.5-flash-lite",
    temperature: 0.1,
    maxOutputTokens: 1024,
  },
  photoMeal: {
    model: process.env.AI_MODEL_PHOTO_MEAL ?? "gemini-3.7-flash",
    temperature: 0.1,
    maxOutputTokens: 1024,
  },
  coach: {
    model: process.env.AI_MODEL_COACH ?? "gemini-3.7-flash",
    temperature: 0.6,
    maxOutputTokens: 2048,
  },
};

export const VERTEX_PROJECT = process.env.GOOGLE_CLOUD_PROJECT ?? "";
// "global" because the Gemini 3 models the defaults use are only served there.
export const VERTEX_LOCATION = process.env.GOOGLE_CLOUD_LOCATION ?? "global";
