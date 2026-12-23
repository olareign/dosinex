import { DEFAULT_SETTINGS } from "@dosinex/shared";
import { describe, expect, it } from "vitest";
import { db } from "../db";
import { settingsStore } from "./settings";

const store = settingsStore(db);
const actor = { id: "00000000-0000-4000-8000-000000000001", name: "Ada", email: "ada@example.test" };
const now = new Date("2026-12-23T12:00:00Z");
const history = async () =>
  (await db().query<{ detail: string }>("select detail from admin_history")).map((r) => r.detail);

describe("saving plans and features", () => {
  it("starts from the defaults, then keeps what was saved and records it", async () => {
    expect(await store.read()).toEqual({ settings: DEFAULT_SETTINGS, version: 0 });
    const next = structuredClone(DEFAULT_SETTINGS);
    next.features.tailoring = false;
    expect(await store.save(next, 0, actor, "AI CV tailoring: switched off", now)).toBe(true);
    expect(await store.read()).toEqual({ settings: next, version: 1 });
    expect(await history()).toEqual(["AI CV tailoring: switched off"]);
  });

  it("refuses a save made from an out-of-date page, and records nothing for it", async () => {
    await store.save(DEFAULT_SETTINGS, 0, actor, "first", now);
    await store.save(DEFAULT_SETTINGS, 1, actor, "second", now);
    expect(await store.save(DEFAULT_SETTINGS, 1, actor, "stale", now)).toBe(false);
    expect(await store.save(DEFAULT_SETTINGS, 0, actor, "stale", now)).toBe(false);
    expect((await history()).sort()).toEqual(["first", "second"]);
  });
});
