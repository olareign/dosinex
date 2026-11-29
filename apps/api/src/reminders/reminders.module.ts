import { InjectQueue, BullModule, Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Injectable, Module, type OnModuleInit } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import type { Queue } from "bullmq";
import { AppConfig } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { MailerService } from "../email/mailer.js";
import { sendDueReminders } from "./send-reminders.js";

export const REMINDERS_QUEUE = "reminders";

/** Runs the reminder sweep. BullMQ retries a failed run with backoff; repeated failures stay in the failed set. */
@Processor(REMINDERS_QUEUE)
export class RemindersProcessor extends WorkerHost {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(MailerService) private readonly mailer: MailerService,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {
    super();
  }

  async process() {
    const sent = await sendDueReminders(this.db, this.mailer, this.config.env.PUBLIC_WEB_URL);
    return { sent };
  }
}

/** Registers the hourly schedule once; upserting by id means a restart or a second instance keeps one schedule. */
@Injectable()
export class RemindersSchedule implements OnModuleInit {
  constructor(@InjectQueue(REMINDERS_QUEUE) private readonly queue: Queue) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      "reminders-hourly",
      { pattern: "5 * * * *" },
      {
        name: "sweep",
        opts: {
          attempts: 3,
          backoff: { type: "exponential", delay: 60_000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      },
    );
  }
}

@Module({
  imports: [BullModule.registerQueue({ name: REMINDERS_QUEUE })],
  providers: [MailerService, RemindersProcessor, RemindersSchedule],
})
export class RemindersModule {}
