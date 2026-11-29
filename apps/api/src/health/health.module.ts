import { Controller, Get, HttpException, Inject, Module } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { DB } from "../database/database.module.js";
import { RedisClient } from "../redis/redis.module.js";
import { checkHealth } from "./health.service.js";

@Controller("health")
export class HealthController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(RedisClient) private readonly redis: RedisClient,
  ) {}

  /** Render's health check. 503 tells it not to route traffic here yet. */
  @Get()
  async check() {
    const health = await checkHealth(this.db, this.redis.client);
    if (health.status !== "ok") throw new HttpException(health, 503);
    return health;
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
