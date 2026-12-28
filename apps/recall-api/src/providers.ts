import { Inject, Injectable } from "@nestjs/common";
import type { Writer } from "@dosinex/recall";
import type { Account } from "./auth/auth.js";
import { costMicros, readTokens } from "./brain/cost.js";
import { BRAIN, type Brain } from "./brain/brain.js";
import { RulesBrain } from "./brain/rules-brain.js";
import { Database } from "./database/database.js";
import { DemoDosinex } from "./dosinex/demo-dosinex.js";
import { DOSINEX, type DosinexPort } from "./dosinex/dosinex.port.js";
import { readSettings } from "./settings.js";
import { VIDEO_STORE, type VideoStore } from "./videos/store.js";
import { VOICE, type Voice } from "./voice/voice.port.js";

const MONTH = "date_trunc('month', now() at time zone 'utc')::date";
export type ClaudeState = "on" | "off" | "limit" | "no_key";

/**
 * Everything that reaches outside Recall is handed out here, so there is one place that keeps the demo inside:
 * a demo account always gets the built-in rules and made-up CVs.
 */
@Injectable()
export class Providers {
  private readonly rules = new RulesBrain();
  private readonly demoDosinex = new DemoDosinex();
  constructor(
    @Inject(BRAIN) private readonly live: Brain,
    @Inject(DOSINEX) private readonly liveDosinex: DosinexPort,
    @Inject(Database) private readonly db: Database,
    @Inject(VOICE) private readonly liveVoice: Voice | null,
    @Inject(VIDEO_STORE) private readonly liveVideos: VideoStore | null,
  ) {}
  /** Whether Claude may be asked: there is a key, an admin has it on, and this month's money is not used up. */
  async claude(): Promise<{ state: ClaudeState; monthCost: number }> {
    return this.db.system(async (q) => {
      const { settings } = await readSettings(q);
      const [m] = await q.query<{ cost: number }>(
        `select coalesce(sum(cost_micros), 0)::float8 as cost from ai_days where day >= ${MONTH}`,
      );
      const monthCost = Number(m!.cost);
      const state =
        this.live.writer === "rules"
          ? "no_key"
          : !settings.features.claude
            ? "off"
            : monthCost >= settings.monthlyCapCents * 10_000
              ? "limit"
              : "on";
      return { state, monthCost };
    });
  }
  /** Never call this while holding a transaction: it opens its own. */
  async brain(account: Pick<Account, "id" | "isDemo">, onCost?: (micros: number) => void): Promise<Brain> {
    if (account.isDemo) return this.rules;
    const { state } = await this.claude();
    if (state === "no_key") return this.live;
    if (state !== "on") return this.rules;
    return (
      this.live.metered?.(async (task, tokens, by) => {
        onCost?.(costMicros(by, tokens));
        // A lost count must never cost the person their answer.
        await this.db
          .system((q) =>
            q.query(
              `insert into ai_days (day, task, account_id, calls, input_tokens, output_tokens, cost_micros)
               values ((now() at time zone 'utc')::date, $1, (select id from accounts where id = $2), 1, $3, $4, $5)
               on conflict (day, task, account_id) do update set calls = ai_days.calls + 1, last_at = now(),
                 input_tokens = ai_days.input_tokens + excluded.input_tokens,
                 output_tokens = ai_days.output_tokens + excluded.output_tokens,
                 cost_micros = ai_days.cost_micros + excluded.cost_micros`,
              [task, account.id, readTokens(tokens), tokens.output, costMicros(by, tokens)],
            ),
          )
          .catch((err) => console.error("[ai] could not count a call:", err instanceof Error ? err.name : "unknown"));
      }) ?? this.live
    );
  }
  /** Online listening and the natural voice, or null when the person's own device does both. Always null in the demo. */
  async voice(account: Pick<Account, "isDemo">): Promise<Voice | null> {
    if (account.isDemo || !this.liveVoice) return null;
    return (await this.db.system(readSettings)).settings.features.speaking ? this.liveVoice : null;
  }
  /** Where online videos are kept, or null when there is nowhere. Always null in the demo. */
  videos(account: Pick<Account, "isDemo">): VideoStore | null {
    return account.isDemo ? null : this.liveVideos;
  }
  dosinex(account: Pick<Account, "isDemo">): DosinexPort {
    return account.isDemo ? this.demoDosinex : this.liveDosinex;
  }
  /** Asks the AI, and falls back to the built-in rules when it is down, so practice never stops. */
  async think<T>(
    account: Pick<Account, "id" | "isDemo">,
    job: (brain: Brain) => Promise<T>,
    /** The brain, when it was already asked for while something else was going on. */
    ready = this.brain(account),
  ): Promise<{ result: T; by: Writer }> {
    const brain = await ready;
    try {
      return { result: await job(brain), by: brain.writer };
    } catch (err) {
      if (brain.writer === "rules") throw err;
      console.error("[ai] using the built-in rules instead:", err instanceof Error ? err.name : "unknown");
      return { result: await job(this.rules), by: "rules" };
    }
  }
}

/** Runs one job per key at a time; a second press of the same button waits for the first. */
export class Once {
  private readonly running = new Map<string, Promise<unknown>>();
  run<T>(key: string, job: () => Promise<T>): Promise<T> {
    const going = this.running.get(key) as Promise<T> | undefined;
    if (going) return going;
    const p = job().finally(() => this.running.delete(key));
    this.running.set(key, p);
    return p;
  }
}
