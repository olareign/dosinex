import { InjectQueue, BullModule, Processor, WorkerHost } from "@nestjs/bullmq";
import { Inject, Injectable, Module, type OnModuleInit } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import type { Queue } from "bullmq";
import { AppConfig } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { sendWaitingIfDue } from "./send-waiting.js";

export const WAITING_EMAILS_QUEUE = "waiting-emails";

/** Every ten minutes. Each email is claimed in the database before it is sent, so a retry or a second worker is harmless. */
@Processor(WAITING_EMAILS_QUEUE)
export class WaitingEmailsProcessor extends WorkerHost {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {
    super();
  }
  async process() {
    return { asked: await sendWaitingIfDue(this.db, this.config.env) };
  }
}

@Injectable()
export class WaitingEmailsSchedule implements OnModuleInit {
  constructor(@InjectQueue(WAITING_EMAILS_QUEUE) private readonly queue: Queue) {}
  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      "waiting-emails",
      { pattern: "*/10 * * * *" },
      {
        name: "send",
        opts: { attempts: 3, backoff: { type: "exponential", delay: 30_000 }, removeOnComplete: 50, removeOnFail: 200 },
      },
    );
  }
}

@Module({
  imports: [BullModule.registerQueue({ name: WAITING_EMAILS_QUEUE })],
  providers: [WaitingEmailsProcessor, WaitingEmailsSchedule],
})
export class WaitingEmailsModule {}
