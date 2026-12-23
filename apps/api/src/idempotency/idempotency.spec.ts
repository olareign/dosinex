import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { testDb } from "../testing/pg.js";
import { once } from "./idempotency.js";

const id = { caller: "ada@example.test", key: "key-0000000000000001", request: "a" };
let db: Awaited<ReturnType<typeof testDb>>;
beforeAll(async () => {
  db = await testDb();
}, 60_000);
beforeEach(async () => {
  await db.query("truncate api_requests");
});

describe("a write with an idempotency key", () => {
  it("runs once when the same request arrives many times at once, and all get the first answer", async () => {
    let n = 0;
    const work = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { n: ++n };
    });
    const answers = await Promise.all(Array.from({ length: 5 }, () => once(db, id, work, { pollMs: 5 })));
    expect(work).toHaveBeenCalledTimes(1);
    expect(answers).toEqual(Array(5).fill({ n: 1 }));
    expect(await once(db, id, work)).toEqual({ n: 1 });
  });

  it("keeps people and keys apart, and refuses a key reused for something else", async () => {
    const work = vi.fn(async () => "ok");
    await once(db, id, work);
    await once(db, { ...id, caller: "ben@example.test" }, work);
    await once(db, { ...id, key: "key-0000000000000002" }, work);
    expect(work).toHaveBeenCalledTimes(3);
    await expect(once(db, { ...id, request: "b" }, work)).rejects.toThrow(/different request/);
  });

  it("can be tried again after a failure, and answers nothing the same as before", async () => {
    await expect(once(db, id, () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    const work = vi.fn(async () => undefined);
    expect(await once(db, id, work)).toBeUndefined();
    expect(await once(db, id, work)).toBeUndefined();
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("does not wait forever, and takes over from a server that died", async () => {
    await db.query("insert into api_requests (caller, key, request, created_at) values ($1, $2, $3, now())", [
      id.caller,
      id.key,
      id.request,
    ]);
    const work = vi.fn(async () => "ok");
    await expect(once(db, id, work, { waitMs: 20, pollMs: 5 })).rejects.toThrow(/already being handled/);
    const afterwards = () => new Date(Date.now() + 3 * 60_000);
    expect(await once(db, id, work, { now: afterwards })).toBe("ok");
  });
});
