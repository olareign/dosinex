import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import type { MigrationTarget } from "@dosinex/recall/migrate";
import pg from "pg";

export type Row = Record<string, unknown>;
export interface Q {
  query<T extends Row = Row>(text: string, params?: readonly unknown[]): Promise<T[]>;
}
interface Engine extends MigrationTarget {
  transaction<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Neon wants TLS; a local Postgres usually has none. `sslmode=require` in the address decides. */
export function pgOptions(connectionString: string): pg.PoolConfig {
  const ssl = /sslmode=(require|verify-full|verify-ca)/.test(connectionString)
    ? { rejectUnauthorized: true }
    : undefined;
  return { connectionString, ssl, max: 8, idleTimeoutMillis: 240_000, connectionTimeoutMillis: 10_000 };
}

export function pgEngine(pool: pg.Pool): Engine {
  const over = (c: pg.Pool | pg.PoolClient): Q => ({
    query: async <T extends Row>(text: string, params: readonly unknown[] = []) =>
      (await c.query(text, [...params])).rows as T[],
  });
  const transaction = async <T>(fn: (q: Q) => Promise<T>) => {
    const client = await pool.connect();
    try {
      await client.query("begin");
      const out = await fn(over(client));
      await client.query("commit");
      return out;
    } catch (err) {
      await client.query("rollback").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  };
  return {
    query: over(pool).query,
    transaction,
    async runFile(sql, record) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query(sql);
        await client.query(record.text, [...record.params]);
        await client.query("commit");
      } catch (err) {
        await client.query("rollback").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

function pgliteEngine(dir: string | undefined): Engine {
  const lite = new PGlite(dir);
  const over = (c: PGlite | Transaction): Q => ({
    query: async <T extends Row>(text: string, params: readonly unknown[] = []) =>
      (await c.query<T>(text, [...params])).rows,
  });
  return {
    query: over(lite).query,
    transaction: (fn) => lite.transaction((tx) => fn(over(tx))),
    runFile: (sql, record) =>
      lite.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.query(record.text, [...record.params]);
      }),
    close: () => lite.close(),
  };
}

/**
 * The only way to the database. `as` is how all business code reads and writes: one transaction, as the restricted
 * role, confined by row-level security to one account. `system` is for sign-in, the sorting queue and start-up.
 */
@Injectable()
export class Database implements OnApplicationShutdown {
  readonly engine: Engine;
  constructor(url: string) {
    if (url.startsWith("pglite:")) {
      const where = url.slice("pglite:".length);
      this.engine = pgliteEngine(where === "memory" || where === "" ? undefined : where);
    } else {
      const pool = new pg.Pool(pgOptions(url));
      pool.on("error", (err) => console.error("[db] idle connection error:", err.message));
      this.engine = pgEngine(pool);
    }
  }
  system<T>(fn: (q: Q) => Promise<T>): Promise<T> {
    return this.engine.transaction(fn);
  }
  as<T>(accountId: string, fn: (q: Q) => Promise<T>): Promise<T> {
    return this.engine.transaction(async (q) => {
      // Both at once: every trip to the database is felt on every page.
      await q.query("select set_config('app.account_id', $1, true), set_config('role', 'recall_app', true)", [
        accountId,
      ]);
      return fn(q);
    });
  }
  onApplicationShutdown() {
    return this.engine.close();
  }
}

export const isUnique = (err: unknown): boolean => (err as { code?: unknown } | null)?.code === "23505";
export const iso = (v: unknown): string => new Date(v as string | Date).toISOString();
