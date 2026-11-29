/**
 * Applies database migrations (packages/shared/migrations/*.sql) to the Postgres in DATABASE_URL. Safe to run again: applied
 * migrations are recorded and skipped.
 *
 *   pnpm db:migrate
 *
 * Reads DATABASE_URL from the environment or .env.local. Prints which database it is talking to (host only).
 */
import { existsSync } from "node:fs";
import { neonDb } from "../lib/db/neon";
import { MIGRATIONS_DIR, migrate, readMigrations } from "../lib/db/migrate";

function fail(message: string): never {
  console.error(`migrate: ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) fail("DATABASE_URL is not set");
  const files = readMigrations();

  console.log(`migrate: database ${new URL(url).host}, files from ${MIGRATIONS_DIR}`);
  const applied = await migrate(neonDb(url), files);
  console.log(applied.length ? `migrate: applied ${applied.join(", ")}` : "migrate: already up to date");
}

main().catch((err: unknown) => fail(err instanceof Error ? err.message : String(err)));
