import { z } from "zod";

/**
 * Source of truth for what a "meal" looks like once parsed by the model.
 * The Zod schema validates model output; the Gemini schema (below) constrains
 * generation. Keep them in sync.
 */
export const MealItemSchema = z.object({
  food: z.string(),
  grams: z.number().nonnegative(),
  kcal: z.number().nonnegative(),
  protein_g: z.number().nonnegative(),
  carbs_g: z.number().nonnegative(),
  fat_g: z.number().nonnegative(),
});

export const ParsedMealSchema = z.object({
  items: z.array(MealItemSchema),
  total_kcal: z.number().nonnegative(),
  total_protein_g: z.number().nonnegative(),
  total_carbs_g: z.number().nonnegative(),
  total_fat_g: z.number().nonnegative(),
  notes: z.string().optional(),
});

export type ParsedMeal = z.infer<typeof ParsedMealSchema>;

/**
 * Gemini `responseSchema` (OpenAPI-flavor JSON Schema). Mirrors ParsedMealSchema.
 * Used with responseMimeType="application/json" to force valid JSON output.
 */
export const MEAL_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          food: { type: "string" },
          grams: { type: "number" },
          kcal: { type: "number" },
          protein_g: { type: "number" },
          carbs_g: { type: "number" },
          fat_g: { type: "number" },
        },
        required: ["food", "grams", "kcal", "protein_g", "carbs_g", "fat_g"],
      },
    },
    total_kcal: { type: "number" },
    total_protein_g: { type: "number" },
    total_carbs_g: { type: "number" },
    total_fat_g: { type: "number" },
    notes: { type: "string" },
  },
  required: [
    "items",
    "total_kcal",
    "total_protein_g",
    "total_carbs_g",
    "total_fat_g",
  ],
} as const;
