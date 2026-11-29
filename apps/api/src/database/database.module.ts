import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import pg from "pg";
import { AppConfig } from "../config/app-config.js";
import { pgDb, poolConfig } from "./pg-db.js";

export const DB = Symbol("DB");

@Injectable()
export class Database implements OnApplicationShutdown {
  readonly pool: pg.Pool;
  readonly db: Db;

  constructor(@Inject(AppConfig) config: AppConfig) {
    this.pool = new pg.Pool(poolConfig(config.env.DATABASE_URL));
    // A dropped idle connection must not crash the process; the next query opens a new one.
    this.pool.on("error", (err) => console.error("[db] idle connection error:", err.message));
    this.db = pgDb(this.pool);
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [Database, { provide: DB, inject: [Database], useFactory: (d: Database) => d.db }],
  exports: [Database, DB],
})
export class DatabaseModule {}
