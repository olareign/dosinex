import { PGlite } from "@electric-sql/pglite";
import type { Db, Row, Statement } from "@dosinex/shared";
import { migrate, readMigrations } from "@dosinex/shared/migrate";

/** A real Postgres in the test process (PGlite) with every migration applied: the same schema production has. */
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
