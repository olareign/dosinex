import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type Harness, startApp, StubDosinex } from "../testing/harness.js";
import { LettersService } from "./letters.service.js";

let h: Harness;
let dosinex: StubDosinex;
let letters: LettersService;
const sql = (text: string, params: unknown[] = []) => h.db.system((q) => q.query(text, params));
const until = async (check: () => Promise<boolean> | boolean, ms = 8_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("waited too long");
};

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  dosinex = new StubDosinex();
  h = await startApp({ dosinex });
  letters = h.app.get(LettersService);
  // Started as on the live server, with its timers.
  letters.start();
});
afterAll(async () => {
  letters.stop();
  await h.close();
});

describe("emails with no polling", () => {
  it("goes out right after a sign-in, with no round to wait for", async () => {
    await h.signIn("new@example.com");
    await until(() => dosinex.letters.some((l) => l.to === "new@example.com" && l.kind === "welcome"));
    expect(letters.retryIn()).toBeNull();
  });

  it("sets one timer for an email that got no answer, sooner than the old ten-minute round", async () => {
    dosinex.letterSays = "nothing";
    await h.signIn("quiet@example.com");
    await until(() => letters.retryIn() !== null);
    expect(letters.retryIn()).toBeGreaterThan(4 * 60_000);
    expect(letters.retryIn()).toBeLessThanOrEqual(5 * 60_000 + 1_000);

    // Time passes: its next try is a second away, and the timer alone sends it, with the same id.
    const [{ id }] = (await sql("select id from letters where state = 'waiting'")) as { id: string }[];
    await sql("update letters set last_try_at = now() - interval '5 minutes' + interval '1 second'");
    dosinex.letterSays = "sent";
    await (letters as unknown as { planRetry(): Promise<void> }).planRetry();
    expect(letters.retryIn()).toBeLessThanOrEqual(2_100);
    expect(dosinex.letters.some((l) => l.id === id)).toBe(false);
    await until(() => dosinex.letters.some((l) => l.id === id), 10_000);
    expect((await sql("select state from letters where id = $1", [id]))[0]).toEqual({ state: "sent" });
    await until(() => letters.retryIn() === null);
  });

  it("sets no timer while emails are off", async () => {
    const { settings, version } = (await h.admin().get("/v1/admin/settings")).body;
    await h.admin().put("/v1/admin/settings", {
      settings: { ...settings, features: { ...settings.features, emails: true } },
      version,
    });
    dosinex.letterSays = "nothing";
    await h.signIn("later@example.com");
    await until(() => letters.retryIn() !== null);
    letters.stop();
    letters.start();
    const now = (await h.admin().get("/v1/admin/settings")).body;
    await h.admin().put("/v1/admin/settings", {
      settings: { ...now.settings, features: { ...now.settings.features, emails: false } },
      version: now.version,
    });
    letters.sendSoon();
    await new Promise((r) => setTimeout(r, 500));
    expect(letters.retryIn()).toBeNull();
    dosinex.letterSays = "sent";
  });
});
