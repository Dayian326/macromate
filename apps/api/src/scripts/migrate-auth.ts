/**
 * Creates/updates better-auth's tables (user, session, account, verification)
 * in Postgres. Idempotent — safe to re-run. Run with `npm run auth:migrate`.
 *
 * Uses better-auth's built-in Kysely migrator (works because we pass a pg Pool
 * as the database; Drizzle/Prisma setups would use the CLI's `generate` instead).
 */
import "dotenv/config";
import { getMigrations } from "better-auth/db/migration";
import { auth } from "../lib/auth";

async function main() {
  const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(
    auth.options
  );

  const newTables = toBeCreated.map((t) => t.table);
  const alteredTables = toBeAdded.map((t) => t.table);

  if (newTables.length === 0 && alteredTables.length === 0) {
    console.log("[auth:migrate] Schema already up to date — nothing to do.");
  } else {
    if (newTables.length) console.log("[auth:migrate] creating tables:", newTables.join(", "));
    if (alteredTables.length) console.log("[auth:migrate] altering tables:", alteredTables.join(", "));
    await runMigrations();
    console.log("[auth:migrate] done.");
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("[auth:migrate] FAILED:", err);
  process.exit(1);
});
