import { InjectQueue, BullModule, Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Injectable, Module, type OnModuleInit } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import type { Queue } from "bullmq";
import { DB } from "../database/database.module.js";
import { MediaService } from "./media.service.js";

export const MEDIA_QUEUE = "media-purge";

/** Deletes strict-check snapshots past 90 days, hourly. The delete is conditional, so a retry or a second worker is harmless. */
@Processor(MEDIA_QUEUE)
export class MediaPurgeProcessor extends WorkerHost {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }
  async process() {
    return { deleted: await new MediaService(this.db).purge() };
  }
}

@Injectable()
export class MediaPurgeSchedule implements OnModuleInit {
  constructor(@InjectQueue(MEDIA_QUEUE) private readonly queue: Queue) {}
  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      "media-purge-hourly",
      { pattern: "35 * * * *" },
      {
        name: "purge",
        opts: { attempts: 3, backoff: { type: "exponential", delay: 60_000 }, removeOnComplete: 50, removeOnFail: 200 },
      },
    );
  }
}

@Module({
  imports: [BullModule.registerQueue({ name: MEDIA_QUEUE })],
  providers: [MediaPurgeProcessor, MediaPurgeSchedule],
})
export class MediaPurgeModule {}
