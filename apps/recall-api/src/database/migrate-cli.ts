// Run before the server starts: node dist/database/migrate-cli.js
import { migrate, readMigrations } from "@dosinex/recall/migrate";
import pg from "pg";
import { pgEngine, pgOptions } from "./database.js";

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("migrate: DATABASE_URL is not set");
  process.exit(1);
}
if (url.startsWith("pglite:")) {
  console.log("migrate: pglite applies its own migrations when the API starts");
  process.exit(0);
}
// The lock is held on its own connection, so two copies starting together wait in turn.
const lock = new pg.Client(pgOptions(url));
const engine = pgEngine(new pg.Pool(pgOptions(url)));
try {
  await lock.connect();
  await lock.query("select pg_advisory_lock(727301)");
  const applied = await migrate(engine, readMigrations());
  console.log(applied.length ? `migrate: applied ${applied.join(", ")}` : "migrate: already up to date");
} catch (err) {
  console.error(`migrate: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await lock.end().catch(() => undefined);
  await engine.close();
}
