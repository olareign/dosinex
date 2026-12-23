import { Inject, Injectable } from "@nestjs/common";
import type { Writer } from "@dosinex/recall";
import type { Account } from "./auth/auth.js";
import { BRAIN, type Brain } from "./brain/brain.js";
import { RulesBrain } from "./brain/rules-brain.js";
import { DemoDosinex } from "./dosinex/demo-dosinex.js";
import { DOSINEX, type DosinexPort } from "./dosinex/dosinex.port.js";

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
  ) {}
  brain(account: Pick<Account, "isDemo">): Brain {
    return account.isDemo ? this.rules : this.live;
  }
  dosinex(account: Pick<Account, "isDemo">): DosinexPort {
    return account.isDemo ? this.demoDosinex : this.liveDosinex;
  }
  /** Asks the AI, and falls back to the built-in rules when it is down, so practice never stops. */
  async think<T>(
    account: Pick<Account, "isDemo">,
    job: (brain: Brain) => Promise<T>,
  ): Promise<{ result: T; by: Writer }> {
    const brain = this.brain(account);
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
