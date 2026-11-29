// Run before the server starts (see the Dockerfile): node dist/database/migrate-cli.js
import { MIGRATIONS_DIR, migrate, readMigrations } from "@dosinex/shared/migrate";
import pg from "pg";
import { pgDb, poolConfig } from "./pg-db.js";

// Set on a host whose schema changes are applied by hand (a backup first); the server then starts on the schema it finds.
if (process.env.SKIP_MIGRATIONS === "true") {
  console.log("migrate: skipped (SKIP_MIGRATIONS=true)");
  process.exit(0);
}

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("migrate: DATABASE_URL is not set");
  process.exit(1);
}

// One client, so the advisory lock and every migration share a session: two instances starting together wait in turn.
const client = new pg.Client(poolConfig(url));
await client.connect();
try {
  console.log(`migrate: database ${new URL(url).host}, files from ${MIGRATIONS_DIR}`);
  await client.query("select pg_advisory_lock(727275)");
  const applied = await migrate(pgDb(client), readMigrations());
  console.log(applied.length ? `migrate: applied ${applied.join(", ")}` : "migrate: already up to date");
} catch (err) {
  console.error(`migrate: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await client.query("select pg_advisory_unlock(727275)").catch(() => undefined);
  await client.end();
}
