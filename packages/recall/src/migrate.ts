import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/*
 * Forward-only migrations for Recall's own database: NNNN_what.sql, each applied once, whole, in its own transaction.
 * Never edit a file that has been applied anywhere: add a new one.
 */
export type Migration = { name: string; sql: string };

/** The little a migration needs: a query, and a way to run a whole file and record it as one transaction. */
export interface MigrationTarget {
  query(text: string, params?: readonly unknown[]): Promise<Record<string, unknown>[]>;
  runFile(sql: string, record: { text: string; params: readonly unknown[] }): Promise<void>;
}

export const MIGRATIONS_DIR = fileURLToPath(new URL("../migrations/", import.meta.url));

export function readMigrations(dir: string = MIGRATIONS_DIR): Migration[] {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort()
    .map((name) => ({ name, sql: readFileSync(path.join(dir, name), "utf8") }));
}

export async function migrate(target: MigrationTarget, migrations: readonly Migration[]): Promise<string[]> {
  await target.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await target.query("select name from schema_migrations")).map((r) => r.name));
  const applied: string[] = [];
  for (const m of migrations) {
    if (done.has(m.name)) continue;
    await target.runFile(m.sql, { text: "insert into schema_migrations (name) values ($1)", params: [m.name] });
    applied.push(m.name);
  }
  return applied;
}
