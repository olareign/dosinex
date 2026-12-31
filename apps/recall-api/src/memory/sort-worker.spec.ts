import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RulesBrain } from "../brain/rules-brain.js";
import { ENV } from "../config/config.js";
import { Providers } from "../providers.js";
import { HISTORY, startApp, type Caller, type Harness } from "../testing/harness.js";
import { SortWorker } from "./sort-worker.js";

let h: Harness;
let ada: Caller;
let worker: SortWorker;
const brain = new RulesBrain();
const realSort = brain.sort.bind(brain);
let tries = 0;
const sql = (text: string, params: unknown[] = []) => h.db.system((q) => q.query(text, params));
const state = async () =>
  (await sql("select status, attempts from imports"))[0] as { status: string; attempts: number };
const itemCount = async () => Number((await sql("select count(*)::int as n from items"))[0]!.n);
/** Waits for the worker on its own, with no drain from the test. */
const until = async (check: () => Promise<boolean>, ms = 8_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("waited too long");
};
const ready = () => until(async () => (await state())?.status === "ready");
/** The first try fails, as an AI outage would. */
const failOnce = () => {
  tries = 0;
  brain.sort = async (...args: Parameters<typeof realSort>) => {
    if (++tries === 1) throw new Error("upstream");
    return realSort(...args);
  };
};
const failedOnce = async () => {
  failOnce();
  await ada.post("/v1/memory/imports/paste", { text: HISTORY });
  await until(async () => (await state())?.attempts === 1 && (await state()).status === "queued");
};

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  h = await startApp({ brain });
  ada = await h.signIn("ada@example.com");
  worker = h.app.get(SortWorker);
});
afterAll(async () => {
  worker.stop();
  await h.close();
});
beforeEach(async () => {
  worker.stop();
  await h.drain();
  brain.sort = realSort;
  tries = 0;
  await ada.del("/v1/memory");
  await sql("delete from usage_days");
  // Started as on the live server, with its timers.
  worker.start();
});

describe("sorting with no polling", () => {
  it("starts the moment something is uploaded", async () => {
    const at = Date.now();
    expect((await ada.post("/v1/memory/imports/paste", { text: HISTORY })).status).toBe(201);
    await ready();
    expect(Date.now() - at).toBeLessThan(5_000);
    expect(await itemCount()).toBe(4);
    expect(worker.retryIn()).toBeNull();
  });

  it("sets one timer for a failed try, no later than the try is due", async () => {
    await failedOnce();
    await until(async () => worker.retryIn() !== null);
    // Due 20 seconds after the first failure. The old round could add up to 15 seconds more.
    expect(worker.retryIn()).toBeGreaterThan(15_000);
    expect(worker.retryIn()).toBeLessThanOrEqual(20_500);
    // Time passes: the try is now due in a second, and the timer alone sorts it.
    await sql("update imports set run_after = now() + interval '1 second'");
    worker.kick();
    await until(async () => (worker.retryIn() ?? Infinity) <= 1_500);
    await ready();
    expect(tries).toBe(2);
    expect(await itemCount()).toBe(4);
  });

  it("loses nothing in a restart, whether the upload was waiting or being sorted", async () => {
    await failedOnce();
    // The server stops, then comes back while the upload is due.
    worker.stop();
    await sql("update imports set run_after = now() - interval '1 second'");
    worker.start();
    await ready();
    expect(await itemCount()).toBe(4);

    // Stopped while sorting: the claim runs out, then the upload is sorted with no one asking.
    await ada.del("/v1/memory");
    await failedOnce();
    worker.stop();
    await sql("update imports set status = 'sorting', run_after = now() + interval '2 seconds'");
    worker.start();
    await until(async () => worker.retryIn() !== null);
    expect(worker.retryIn()).toBeLessThanOrEqual(2_500);
    expect((await state()).status).toBe("sorting");
    await ready();
    expect(await itemCount()).toBe(4);
  });

  it("never sorts one upload twice with two servers at once", async () => {
    await failedOnce();
    worker.stop();
    const other = new SortWorker(h.db, h.app.get(Providers), h.app.get(ENV));
    await sql("update imports set run_after = now() - interval '1 second'");
    await Promise.all([worker.drain(), other.drain(), worker.drain(), other.drain()]);
    expect(tries).toBe(2);
    expect(await state()).toMatchObject({ status: "ready" });
    expect(await itemCount()).toBe(4);
  });

  it("keeps nothing from a try whose claim another server has taken over", async () => {
    worker.stop();
    brain.sort = async (...args: Parameters<typeof realSort>) => {
      // The claim ran out mid-sort and another server took the upload.
      await sql("update imports set attempts = attempts + 1");
      return realSort(...args);
    };
    await ada.post("/v1/memory/imports/paste", { text: HISTORY });
    await h.drain();
    expect(await state()).toMatchObject({ status: "sorting", attempts: 2 });
    expect(await itemCount()).toBe(0);
  });
});
