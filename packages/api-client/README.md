# @repo/api-client

The single typed client for the Macro-Mate API, shared by `apps/web`,
`apps/native`, and (eventually) `apps/extension`. **This package owns the wire
types** (`ParsedMeal`, `MealItem`, etc.) — don't redefine them in the apps.

## Usage

```ts
import { createMacroMateClient } from "@repo/api-client";

const api = createMacroMateClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001",
});

const meal = await api.parseMeal("2 eggs and a slice of toast");
// meal.total_kcal, meal.items[0].protein_g, ...
```

Each app creates one client with its own base URL (web reads
`NEXT_PUBLIC_API_URL`, native reads its own env). In environments without a
global `fetch`, pass one: `createMacroMateClient({ baseUrl, fetch })`.

## Methods

| Method | Endpoint | Returns |
|---|---|---|
| `parseMeal(description)` | `POST /ai/parse-meal` | `ParsedMeal` |
| `parseMealFromPhoto({ imageBase64, mimeType, hint? })` | `POST /ai/photo-meal` | `ParsedMeal` |
| `askCoach({ message, recentIntake? })` | `POST /ai/coach` | `CoachReply` |

Non-2xx responses throw `ApiError` (has a `.status` field).

## Keeping types in sync

These types mirror the Zod schemas in
`apps/api/src/services/ai/schemas.ts`. If the API response shape changes,
update both. (A future improvement is generating these from the Zod schemas.)

## Build

```sh
npm run build   # tsup → dist/ (cjs + esm + .d.ts)
npm run dev     # watch mode
```
