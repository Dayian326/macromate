// Must be first: populates process.env before any route module reads it at
// import time (e.g. services/ai/config.ts captures GOOGLE_CLOUD_PROJECT on load).
import "dotenv/config";

import express, { Express, Request, Response } from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth";
import aiRouter from "./routes/ai";
import mealsRouter from "./routes/meals";
import { devAuth } from "./middleware/auth";

const app: Express = express();
const PORT = process.env.PORT || 3001;
const WEB_ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:3000";

// CORS must allow credentials (session cookies) from the web origin.
// `credentials: true` is incompatible with a wildcard origin, so we name it.
app.use(cors({ origin: WEB_ORIGIN, credentials: true }));

// better-auth's handler MUST be mounted before express.json() — it parses the
// raw request body itself, and the JSON middleware would consume it first.
// Serves /api/auth/* (sign-up, sign-in, session, OAuth callbacks, etc.).
app.all("/api/auth/*", toNodeHandler(auth));

// 12mb covers a base64-encoded phone photo with headroom; tune if needed.
app.use(express.json({ limit: "12mb" }));
app.use(express.urlencoded({ extended: true, limit: "12mb" }));

// Health check route
app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok", message: "API is running" });
});

// API routes
app.get("/api", (_req: Request, res: Response) => {
  res.json({ message: "Welcome to Macro-Mate API" });
});

app.use("/ai", aiRouter);

// Persistence routes require a user. devAuth sets req.userId (dev stub — swap
// for real Firebase token verification later; see middleware/auth.ts).
app.use("/meals", devAuth, mealsRouter);

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Route not found" });
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: express.NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: "Something went wrong!" });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

