import { isSendWaiting, keepForLater } from "@dosinex/shared/outgoing";
import type { Db } from "@dosinex/shared";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { testDb } from "../testing/pg.js";
import { sendWaitingIfDue } from "./send-waiting.js";

const secret = "s".repeat(40);
const env = { INTERNAL_API_SECRET: secret, PUBLIC_WEB_URL: "https://dosinex.test" };
const email = { to: "a@example.test", subject: "Hi", text: "Hello", html: "<p>Hello</p>" };

describe("asking the web app to send what is waiting", () => {
  let db: Db;
  beforeAll(async () => {
    db = await testDb();
  }, 60_000);
  beforeEach(() => db.query("delete from outgoing_emails"));

  it("only asks when an email is due, and proves who is asking", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("{}"));
    expect(await sendWaitingIfDue(db, env, fetchFn)).toBe(false);
    const later = new Date(Date.now() + 60 * 60_000);
    await keepForLater(db, secret, email, { nextAt: later, why: "limit" });
    expect(await sendWaitingIfDue(db, env, fetchFn)).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();

    await keepForLater(db, secret, email, { nextAt: new Date(Date.now() - 1000), why: "limit" });
    expect(await sendWaitingIfDue(db, env, fetchFn)).toBe(true);
    const [url, init] = fetchFn.mock.calls[0];
    expect(String(url)).toBe("https://dosinex.test/api/mail/send-waiting");
    expect(init.redirect).toBe("error");
    expect(isSendWaiting(init.headers.Authorization.slice(7), secret)).toBe(true);
  });
  it("fails out loud when the web app does not answer well, so the queue tries again", async () => {
    await keepForLater(db, secret, email, { nextAt: new Date(0), why: "limit" });
    const fetchFn = vi.fn().mockResolvedValue(new Response("", { status: 503 }));
    await expect(sendWaitingIfDue(db, env, fetchFn)).rejects.toThrow("503");
  });
});
