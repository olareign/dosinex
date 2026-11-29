import { BullModule } from "@nestjs/bullmq";
import { type DynamicModule, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AppConfigModule, loadEnv } from "./config/app-config.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { BillingModule } from "./billing/billing.module.js";
import { LeadsModule } from "./leads/leads.module.js";
import { RedisModule } from "./redis/redis.module.js";
import { RemindersModule } from "./reminders/reminders.module.js";

/** Queues and their workers, only when Redis is configured and jobs are switched on. */
function jobModules(): DynamicModule[] {
  const env = loadEnv();
  if (!env.JOBS_ENABLED || !env.REDIS_URL) return [];
  return [
    BullModule.forRoot({ connection: { url: env.REDIS_URL, maxRetriesPerRequest: null } }),
    { module: RemindersModule },
  ];
}

@Module({
  imports: [
    AppConfigModule,
    // 120 requests a minute per address.
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 120 }] }),
    DatabaseModule,
    RedisModule,
    HealthModule,
    LeadsModule,
    BillingModule,
    ...jobModules(),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
