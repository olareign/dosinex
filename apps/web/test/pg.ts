import { PGlite } from "@electric-sql/pglite";
import type { Db, Row, Statement } from "@/lib/db/types";
import { migrate, readMigrations } from "@/lib/db/migrate";

export { readMigrations };

/** A real Postgres running inside the test process (PGlite), with every migration applied. */
export async function testDb(): Promise<Db & { raw: PGlite }> {
  const raw = new PGlite();
  const db: Db & { raw: PGlite } = {
    raw,
    async query<T extends Row = Row>(text: string, params: readonly unknown[] = []) {
      return (await raw.query<T>(text, [...params])).rows;
    },
    async batch(statements: readonly Statement[]) {
      await raw.transaction(async (tx) => {
        for (const s of statements) await tx.query(s.text, [...(s.params ?? [])]);
      });
    },
  };
  await migrate(db, readMigrations());
  return db;
}
