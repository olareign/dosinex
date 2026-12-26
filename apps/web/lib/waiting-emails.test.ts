import { isSendWaiting, keepForLater, openOutgoing, signSendWaiting } from "@dosinex/shared/outgoing";
import { signServiceToken } from "@dosinex/shared/service-token";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "./db";

const SECRET = "s".repeat(40);
const gmail = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("./env", async (original) => ({
  ...(await original<object>()),
  usesConsoleMail: () => false,
  env: () => ({
    AUTH_RESEND_KEY: "re_x",
    RESEND_FROM: "Dosinex <no-reply@dosinex.test>",
    INTERNAL_API_SECRET: "s".repeat(40),
  }),
}));
vi.mock("./gmail", async (original) => ({ ...(await original<object>()), sendByGmail: gmail.send }));
const { sendEmail, EmailError } = await import("./email");
const { GmailError } = await import("./gmail");
const { sendOne, sendWaiting } = await import("./waiting-emails");
const { outgoing } = await import("./store/outgoing");
const { POST } = await import("@/app/api/mail/send-waiting/route");

const resend = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const says = (status: number) => async () => Response.json({ message: "m" }, { status });
const email = { to: "a@example.test", subject: "Hello", text: "Secret words", html: "<p>Secret words</p>" };
type Saved = { id: string; state: string; body: string | null; why: string | null; via: string | null };
const saved = () => db().query<Saved>("select id, state, body, why, via from outgoing_emails order by created_at, id");
const later = (minutes: number) => () => new Date(Date.now() + minutes * 60_000);
const run = (minutes = 0) => sendWaiting({ forMs: 60_000, now: later(minutes) });

beforeEach(() => {
  vi.stubGlobal("fetch", resend);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  resend.mockReset().mockImplementation(says(200));
  gmail.send.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe("sending an email", () => {
  it("uses Resend alone while it has room, keeps nothing, and counts it", async () => {
    expect(await sendEmail(email)).toBe("sent");
    expect(gmail.send).not.toHaveBeenCalled();
    expect(await saved()).toEqual([]);
    expect(await outgoing().counts(new Date())).toMatchObject({ resend: 1, gmail: 0, waiting: 0 });
  });
  it("hands over to Gmail the moment Resend is full", async () => {
    resend.mockImplementation(says(429));
    expect(await sendEmail(email)).toBe("sent");
    expect(gmail.send).toHaveBeenCalledOnce();
    expect(await outgoing().counts(new Date())).toMatchObject({ resend: 0, gmail: 1 });
  });
  it("does not use Gmail for any other problem, which could send it twice", async () => {
    for (const status of [403, 500]) {
      resend.mockImplementation(says(status));
      await expect(sendEmail(email)).rejects.toBeInstanceOf(EmailError);
    }
    resend.mockRejectedValue(new Error("timeout"));
    await expect(sendEmail(email)).rejects.toThrow("timeout");
    expect(gmail.send).not.toHaveBeenCalled();
    expect(await saved()).toEqual([]);
  });
  it("keeps it, encrypted, when both are full or Gmail is switched off", async () => {
    resend.mockImplementation(says(429));
    gmail.send.mockRejectedValue(new GmailError("limit", "full"));
    expect(await sendEmail(email)).toBe("waiting");
    const [row] = await saved();
    expect(row).toMatchObject({ state: "waiting", why: "limit" });
    expect(row.body).not.toContain("Secret");
    expect(openOutgoing(SECRET, row.id, row.body!).text).toBe("Secret words");
    // Its words cannot be moved onto another email.
    expect(() => openOutgoing(SECRET, crypto.randomUUID(), row.body!)).toThrow();

    gmail.send.mockClear();
    await outgoing().setGmail(false, new Date());
    expect(await sendEmail(email)).toBe("waiting");
    expect(gmail.send).not.toHaveBeenCalled();
  });
  it("refuses instead of keeping an email that is no use later", async () => {
    resend.mockImplementation(says(429));
    gmail.send.mockRejectedValue(new GmailError("gmail_login", "no"));
    await expect(sendEmail({ ...email, nowOnly: true })).rejects.toBeInstanceOf(EmailError);
    expect(await saved()).toEqual([]);
  });
  it("does not say it was refused when Gmail gave no answer", async () => {
    resend.mockImplementation(says(429));
    gmail.send.mockRejectedValue(new GmailError("no_answer", "?"));
    const err = await sendEmail(email).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(EmailError);
    expect(await saved()).toEqual([]);
  });
});

describe("the emails that wait", () => {
  const keep = (key?: string) => keepForLater(db(), SECRET, { ...email, key }, { nextAt: new Date(), why: "limit" });

  it("go out later, once, and their words are wiped", async () => {
    await keep();
    expect(await run(1)).toEqual({ sent: 1, left: 0 });
    expect(await saved()).toMatchObject([{ state: "sent", via: "resend", body: null }]);
    expect(await run(2)).toEqual({ sent: 0, left: 0 });
    expect(resend).toHaveBeenCalledOnce();
  });
  it("are never sent twice by two workers at once", async () => {
    for (let i = 0; i < 4; i++) await keep();
    const done = await Promise.all([run(1), run(1), run(1)]);
    expect(done.reduce((n, d) => n + d.sent, 0)).toBe(4);
    expect(resend).toHaveBeenCalledTimes(4);
  });
  it("are kept once when the same one is asked for again, and start over after a failure", async () => {
    await keep("recall-1");
    await keep("recall-1");
    const [first] = await saved();
    expect(await saved()).toHaveLength(1);
    await outgoing().stopped(first.id, "failed", "refused", new Date());
    await keep("recall-1");
    expect(await saved()).toMatchObject([{ state: "waiting" }]);
    expect(await run(1)).toEqual({ sent: 1, left: 0 });
  });
  it("rest for half an hour when there is still no room, without trying the others", async () => {
    await keep();
    await keep();
    resend.mockImplementation(says(429));
    gmail.send.mockRejectedValue(new GmailError("limit", "full"));
    expect(await run(1)).toEqual({ sent: 0, left: 2 });
    expect(resend).toHaveBeenCalledOnce();
    resend.mockImplementation(says(200));
    expect(await run(10)).toEqual({ sent: 1, left: 1 });
    expect(await run(40)).toEqual({ sent: 1, left: 0 });
  });
  it("stop after no clear answer, and are only repeated when an admin says so", async () => {
    await keep();
    resend.mockRejectedValue(new Error("timeout"));
    expect(await run(1)).toEqual({ sent: 0, left: 0 });
    expect(await saved()).toMatchObject([{ state: "unsure", why: "no_answer" }]);
    resend.mockImplementation(says(200));
    expect((await run(60)).sent).toBe(0);
    const [row] = await saved();
    expect(await sendOne(row.id)).toEqual({ to: "a@example.test", tried: "sent" });
    expect(await sendOne(row.id)).toBeNull();
  });
  it("count as unsure when the server was cut off while sending", async () => {
    await keep();
    await outgoing().claimNext(later(1)());
    await run(5);
    expect(await saved()).toMatchObject([{ state: "sending" }]);
    await run(20);
    expect(await saved()).toMatchObject([{ state: "unsure" }]);
    expect(resend).not.toHaveBeenCalled();
  });
  it("fail when refused, and after three days", async () => {
    await keep();
    resend.mockImplementation(says(422));
    await run(1);
    await keep();
    await run(3 * 24 * 60 + 5);
    expect((await saved()).map((r) => [r.state, r.why])).toEqual([
      ["failed", "refused"],
      ["failed", "too_old"],
    ]);
    expect(resend).toHaveBeenCalledOnce();
  });
  it("can be removed, and then never go", async () => {
    await keep();
    const [row] = await saved();
    expect(await outgoing().remove(row.id, new Date())).toEqual({ to: "a@example.test" });
    expect(await outgoing().remove(row.id, new Date())).toBeNull();
    expect((await run(1)).sent).toBe(0);
    expect(await saved()).toMatchObject([{ state: "removed", body: null }]);
  });
  it("are found by address, subject and status, and % means itself", async () => {
    await keep();
    const find = (q?: string, state?: "sent") => outgoing().search({ q, state, page: 0, pageSize: 10 });
    expect((await find("EXAMPLE")).total).toBe(1);
    expect((await find("%")).total).toBe(0);
    expect((await find(undefined, "sent")).total).toBe(0);
    expect(JSON.stringify(await find())).not.toContain("v1.");
  });
});

describe("POST /api/mail/send-waiting", () => {
  const call = (authorization?: string) =>
    POST(
      new Request("https://dosinex.test/api/mail/send-waiting", {
        method: "POST",
        headers: { ...(authorization && { authorization }) },
      }),
    );
  it("is only for our own API, not for a signed-in person's token", async () => {
    for (const bad of [undefined, "Bearer x", `Bearer ${signServiceToken("ada@example.test", SECRET)}`])
      expect((await call(bad)).status).toBe(401);
    expect(isSendWaiting(signSendWaiting("t".repeat(40)), SECRET)).toBe(false);
    const res = await call(`Bearer ${signSendWaiting(SECRET)}`);
    expect(await res.json()).toEqual({ sent: 0, left: 0 });
  });
});
