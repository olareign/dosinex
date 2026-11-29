import type { Db, Row, Statement } from "@dosinex/shared";
import pg from "pg";

/** Neon wants TLS; a local Postgres usually has none. `sslmode=require` in the string decides. */
export function poolConfig(connectionString: string): pg.PoolConfig {
  const ssl = /sslmode=(require|verify-full|verify-ca)/.test(connectionString)
    ? { rejectUnauthorized: true }
    : undefined;
  return { connectionString, ssl, max: 5, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 };
}

/** The shared `Db` shape over a node-postgres pool (or one client), so the web app's queries run here unchanged. */
export function pgDb(pool: pg.Pool | pg.Client): Db {
  return {
    async query<T extends Row = Row>(text: string, params: readonly unknown[] = []) {
      return (await pool.query(text, [...params])).rows as T[];
    },
    async batch(statements: readonly Statement[]) {
      const client = pool instanceof pg.Pool ? await pool.connect() : pool;
      try {
        await client.query("begin");
        for (const s of statements) await client.query(s.text, [...(s.params ?? [])]);
        await client.query("commit");
      } catch (err) {
        await client.query("rollback");
        throw err;
      } finally {
        if (pool instanceof pg.Pool) (client as pg.PoolClient).release();
      }
    },
  };
}
