import { Router, Request, Response } from "express";
import { ParsedMealSchema } from "../services/ai/schemas";
import {
  listMeals,
  saveMeal,
  type MealSource,
} from "../services/bigquery/mealLogs";

const router = Router();

const VALID_SOURCES: MealSource[] = ["text", "photo", "manual"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** POST /meals — save a parsed meal to the user's log. */
router.post("/", async (req: Request, res: Response) => {
  const userId = req.userId;
  if (!userId) return res.status(401).json({ error: "Not authenticated" });

  const { source, meal, rawInput, aiCallId } = req.body ?? {};

  if (!VALID_SOURCES.includes(source)) {
    return res
      .status(400)
      .json({ error: `Body \`source\` must be one of: ${VALID_SOURCES.join(", ")}` });
  }

  // Validate the meal payload against the same schema the AI output uses.
  const parsed = ParsedMealSchema.safeParse(meal);
  if (!parsed.success) {
    return res
      .status(400)
      .json({ error: "Body `meal` is not a valid parsed meal", details: parsed.error.issues });
  }

  try {
    const saved = await saveMeal({
      userId,
      source,
      meal: parsed.data,
      rawInput: typeof rawInput === "string" ? rawInput : undefined,
      aiCallId: typeof aiCallId === "string" ? aiCallId : undefined,
    });
    res.status(201).json({ data: saved });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "unknown error" });
  }
});

/** GET /meals?date=YYYY-MM-DD — list the user's meals (optionally one day). */
router.get("/", async (req: Request, res: Response) => {
  const userId = req.userId;
  if (!userId) return res.status(401).json({ error: "Not authenticated" });

  const date = req.query.date;
  if (date !== undefined && (typeof date !== "string" || !DATE_RE.test(date))) {
    return res.status(400).json({ error: "`date` must be in YYYY-MM-DD format" });
  }

  try {
    const meals = await listMeals(userId, date as string | undefined);
    res.json({ data: meals });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "unknown error" });
  }
});

export default router;
