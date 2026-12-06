import { neon } from "@neondatabase/serverless";
import { Pool } from "pg";
import type { Db, Row, Statement } from "./types";

function isLocalDatabase(url: string): boolean {
  const host = new URL(url).hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local.test");
}

/** Neon over HTTP in deployed environments; direct TCP for local Docker Postgres. */
export function neonDb(url: string): Db {
  if (process.env.NODE_ENV !== "production" && isLocalDatabase(url)) {
    const pool = new Pool({ connectionString: url });
    return {
      async query<T extends Row = Row>(text: string, params: readonly unknown[] = []) {
        return (await pool.query<T>(text, [...params])).rows;
      },
      async batch(statements: readonly Statement[]) {
        if (statements.length === 0) return;
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          for (const statement of statements) await client.query(statement.text, [...(statement.params ?? [])]);
          await client.query("COMMIT");
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      },
    };
  }

  const sql = neon(url);
  return {
    async query<T extends Row = Row>(text: string, params: readonly unknown[] = []) {
      return (await sql.query(text, [...params])) as T[];
    },
    async batch(statements: readonly Statement[]) {
      if (statements.length === 0) return;
      await sql.transaction(statements.map((s) => sql.query(s.text, [...(s.params ?? [])])));
    },
  };
}
