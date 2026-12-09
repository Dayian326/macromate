/**
 * The better-auth server instance — the single source of identity for
 * Macro-Mate (web + native + extension all authenticate through this).
 *
 * better-auth detects the `pg` Pool and uses it via Kysely (no ORM needed).
 * It manages its own tables (user, session, account, verification) in Postgres;
 * run `npm run auth:migrate` to create/update them.
 *
 * Endpoints are served under `${BETTER_AUTH_URL}/api/auth/*` (mounted in
 * main.ts). Clients use @repo/api-client's auth methods, never these directly.
 */
import { betterAuth } from "better-auth";
import { pool } from "./db";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3001",
  secret: process.env.BETTER_AUTH_SECRET,

  // Email + password is on from day one. Email verification is off for now
  // (no mailer wired yet) — turn on requireEmailVerification once we have one.
  emailAndPassword: {
    enabled: true,
  },

  // Google sign-in turns on automatically once both env vars are set
  // (created in the GCP console — see the Google sign-in step).
  socialProviders:
    GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: GOOGLE_CLIENT_ID,
            clientSecret: GOOGLE_CLIENT_SECRET,
          },
        }
      : undefined,

  // Origins allowed to call auth with credentials. Native + extension origins
  // get added here when those clients are wired.
  trustedOrigins: [process.env.WEB_ORIGIN ?? "http://localhost:3000"],
});
