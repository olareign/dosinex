import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type Harness, startApp } from "../testing/harness.js";

let h: Harness;
beforeAll(async () => {
  h = await startApp();
});
afterAll(() => h.close());

describe("health", () => {
  it("answers without the database, so the host's checks never keep it awake", async () => {
    const touch = vi.spyOn(h.db, "system");
    const asked = vi.spyOn(h.db, "as");
    const r = await h.as(null, null).get("/health");
    expect(r).toEqual({ status: 200, body: { ok: true } });
    expect(touch).not.toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
    touch.mockRestore();
    asked.mockRestore();
  });

  it("checks the database at its own address, and says so when it does not answer", async () => {
    expect(await h.as(null, null).get("/health/db")).toEqual({ status: 200, body: { ok: true, database: true } });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const down = vi.spyOn(h.db, "system").mockRejectedValue(new Error("asleep"));
    expect((await h.as(null, null).get("/health/db")).status).toBeGreaterThanOrEqual(500);
    expect((await h.as(null, null).get("/health")).status).toBe(200);
    down.mockRestore();
  });
});
