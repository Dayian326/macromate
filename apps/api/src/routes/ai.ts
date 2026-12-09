import { Router, Request, Response } from "express";
import {
  askCoach,
  parseMealFromPhoto,
  parseMealFromText,
} from "../services/ai";

const router = Router();

router.post("/parse-meal", async (req: Request, res: Response) => {
  const { description } = req.body ?? {};
  if (typeof description !== "string" || description.trim().length === 0) {
    return res.status(400).json({ error: "Body must include `description` (string)" });
  }
  try {
    const meal = await parseMealFromText(description);
    res.json({ data: meal });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "unknown error" });
  }
});

router.post("/photo-meal", async (req: Request, res: Response) => {
  const { imageBase64, mimeType, hint } = req.body ?? {};
  if (typeof imageBase64 !== "string" || typeof mimeType !== "string") {
    return res
      .status(400)
      .json({ error: "Body must include `imageBase64` and `mimeType` (e.g. image/jpeg)" });
  }
  try {
    const meal = await parseMealFromPhoto(imageBase64, mimeType, hint);
    res.json({ data: meal });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "unknown error" });
  }
});

router.post("/coach", async (req: Request, res: Response) => {
  const { message, recentIntake } = req.body ?? {};
  if (typeof message !== "string" || message.trim().length === 0) {
    return res.status(400).json({ error: "Body must include `message` (string)" });
  }
  try {
    const reply = await askCoach(message, recentIntake);
    res.json({ data: reply });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "unknown error" });
  }
});

export default router;
