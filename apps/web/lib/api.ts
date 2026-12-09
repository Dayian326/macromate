/**
 * The web app's single API client instance, configured with the base URL from
 * the environment. Import `api` anywhere and call `api.parseMeal(...)`, etc.
 *
 * Types and the client implementation live in @repo/api-client (shared with
 * native + extension). This file is just the web-specific wiring.
 */
import { createMacroMateClient } from "@repo/api-client";

export type { ParsedMeal, MealItem, CoachReply } from "@repo/api-client";

export const api = createMacroMateClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
});
