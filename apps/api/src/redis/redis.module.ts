import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { Redis } from "ioredis";
import { AppConfig } from "../config/app-config.js";

/** One Redis connection for health checks; BullMQ opens its own. Null when REDIS_URL is not set. */
@Injectable()
export class RedisClient implements OnApplicationShutdown {
  readonly client: Redis | null;

  constructor(@Inject(AppConfig) config: AppConfig) {
    const url = config.env.REDIS_URL;
    this.client = url
      ? new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 2, enableOfflineQueue: false })
      : null;
    this.client?.on("error", (err) => console.error("[redis] connection error:", err.message));
  }

  async onApplicationShutdown() {
    await this.client?.quit().catch(() => undefined);
  }
}

@Global()
@Module({ providers: [RedisClient], exports: [RedisClient] })
export class RedisModule {}
