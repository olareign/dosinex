import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/app-config.js";
import { createMailer, type Mailer } from "../email/mailer.js";
import { testDb } from "../testing/pg.js";
import { type Letter, recallEmail, utc } from "./letters.js";
import { RecallLettersController } from "./recall.module.js";

const id = "11111111-1111-4111-8111-111111111111";
const welcome = { id, kind: "welcome", name: "Ada Obi" } as const;
const receipt: Letter = {
  id,
  kind: "receipt",
  name: "Ada Obi",
  reference: `rcl_${"a".repeat(32)}`,
  days: 1,
  amountKobo: 450_000,
  paidAt: "2026-12-24T12:05:00.000Z",
  endsAt: "2026-12-25T12:05:00.000Z",
  practices: 3,
  liveHours: 3,
};
const ending: Letter = { id, kind: "ending", name: "", endsAt: "2027-01-08T16:00:00.000Z" };
const HOME = "https://recall.test";

let db: Db;
beforeAll(async () => {
  db = await testDb();
  await db.query("insert into credentials (email, password_hash, updated_at) values ('ada@x.co', 'x', now())");
});
afterEach(() => vi.restoreAllMocks());
const at = (email: string) => ({ email }) as never;
const door = (mailer: Mailer) =>
  new RecallLettersController(db, { env: { RECALL_URL: HOME } } as unknown as AppConfig, mailer);
const resend = (status: number, body: unknown = {}) => {
  const send = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const env = { EMAIL_TYPE: "resend", RESEND_API_KEY: "re_x", RESEND_FROM: "Dosinex <hi@x.co>" } as const;
  return { send, door: door(createMailer(env, send)) };
};

describe("what Recall's emails say", () => {
  it("gives a receipt with the amount, the dates, what it includes and the reference", () => {
    const { subject, text, html } = recallEmail(receipt, HOME);
    expect(subject).toBe("Your receipt for the 1-day pass");
    for (const part of [
      "₦4,500",
      "24 Dec 2026, 12:05 PM UTC",
      "25 Dec 2026, 12:05 PM UTC",
      "3 hours",
      receipt.reference,
    ])
      for (const said of [text, html]) expect(said).toContain(part);
    expect(text).toContain("Hello Ada,");
    expect(html).toContain("https://recall.test/brand/recall-email.png");
  });
  it("links to passes when one is ending, and greets someone without a name", () => {
    const { text, subject } = recallEmail(ending, HOME);
    expect(subject).toBe("Your Recall pass ends on 8 Jan 2027, 4:00 PM UTC");
    expect(text).toMatch(/^Hello,\n/);
    expect(text).toContain("https://recall.test/plan");
  });
  it("never lets a name become part of the page, and says nothing about refunds", () => {
    expect(recallEmail({ ...welcome, name: "<img/src=x>" }, HOME).html).not.toContain("<img/src");
    for (const l of [welcome, receipt, ending]) expect(recallEmail(l, HOME).text).not.toMatch(/refund/i);
  });
  it("gives a code with no button, and says the Dosinex password stays", () => {
    const { subject, text, html } = recallEmail({ id, kind: "code", name: "", code: "042917", minutes: 30 }, HOME);
    expect(subject).toBe("042917 is your Recall code");
    for (const said of [text, html]) expect(said).toContain("042917");
    expect(text).toContain("Dosinex password stays as it is");
    expect(text).not.toContain("https://");
  });
  it("writes midnight and noon the way people read them", () => {
    expect(utc("2026-09-01T00:00:00Z")).toBe("1 Sep 2026, 12:00 AM UTC");
  });
});

describe("sending for Recall", () => {
  it("sends to the person in the signed request, with the letter's own key", async () => {
    const r = resend(200);
    expect(await r.door.send(at("ada@x.co"), { ...welcome, to: "eve@x.co" })).toEqual({ state: "sent" });
    const [, init] = r.send.mock.calls[0]!;
    expect(JSON.parse(init!.body as string)).toMatchObject({ to: "ada@x.co", subject: "Welcome to Recall" });
    expect((init!.headers as Record<string, string>)["Idempotency-Key"]).toBe(`recall-${id}`);
  });
  it("emails nobody without an account, and never the demo", async () => {
    const r = resend(200);
    for (const email of ["nobody@x.co", "tobi@demo.dosinex.invalid"])
      expect(await r.door.send(at(email), welcome)).toEqual({ state: "refused" });
    expect(r.send).not.toHaveBeenCalled();
  });
  it("sends an invitation to someone who has no account, and nothing else", async () => {
    const r = resend(200);
    const invite = {
      id,
      kind: "shared",
      name: "Amina",
      by: "Tobi",
      hours: 10,
      linkEndsAt: "2027-01-02T09:00:00.000Z",
      token: "k7Qm-9fXa_2LpTk7Qm-9fXa_2LpTabcd",
    };
    expect(await r.door.send(at("nobody@x.co"), invite)).toEqual({ state: "sent" });
    const mail = JSON.parse(r.send.mock.calls[0]![1]!.body as string);
    expect(mail).toMatchObject({ to: "nobody@x.co", subject: "Tobi shared 10 hours of Recall with you" });
    expect(mail.text).toContain(`/join/${invite.token}`);
    // A made-up sender or token cannot carry a message of its own.
    await r.door.send(at("nobody@x.co"), { ...invite, by: "Win cash http://x.co" });
    expect(JSON.parse(r.send.mock.calls[1]![1]!.body as string).subject).toBe(
      "Someone shared 10 hours of Recall with you",
    );
    await expect(r.door.send(at("nobody@x.co"), { ...invite, token: "../../evil" })).rejects.toThrow(
      BadRequestException,
    );
  });
  it("tells a refusal from not knowing, and a repeat from a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await resend(422).door.send(at("ada@x.co"), welcome)).toEqual({ state: "refused" });
    for (const status of [429, 500])
      await expect(resend(status).door.send(at("ada@x.co"), welcome)).rejects.toThrow(ServiceUnavailableException);
    await expect(
      resend(409, { name: "concurrent_idempotent_requests" }).door.send(at("ada@x.co"), welcome),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(await resend(409, { name: "invalid_idempotent_request" }).door.send(at("ada@x.co"), welcome)).toEqual({
      state: "sent",
    });
  });
  it("says so when email is switched off", async () => {
    expect(await door(createMailer({ EMAIL_TYPE: "off" })).send(at("ada@x.co"), welcome)).toEqual({ state: "off" });
  });
  it("takes only the emails it knows", async () => {
    const r = resend(200);
    for (const bad of [{ ...welcome, kind: "offer" }, { ...receipt, days: 2 }, { ...ending, endsAt: "soon" }, {}])
      await expect(r.door.send(at("ada@x.co"), bad)).rejects.toThrow(BadRequestException);
    expect(r.send).not.toHaveBeenCalled();
  });
});
