import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Mail = { to: string; subject: string; text: string; html: string };
const state = vi.hoisted(() => ({
  mails: [] as { to: string; subject: string; text: string; html: string }[],
  fail: null as (() => Error) | null,
}));
vi.mock("./email", async (real) => ({
  ...(await real<typeof import("./email")>()),
  sendEmail: async (m: Mail) => {
    if (state.fail) throw state.fail();
    state.mails.push(m);
  },
}));

const { db } = await import("./db");
const { EmailError } = await import("./email");
const { sendPaidNotices, sendPlanReminders } = await import("./billing-notices");
const { admin } = await import("./store");

const now = new Date("2026-12-24T03:45:00Z");
const inDays = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString();
const user = (name: string, proUntil: string | null, over: { plan?: string; demo?: boolean } = {}) =>
  db().query(
    `insert into users (id, email, slug, role, name, created_at, pro_until, plan, is_demo)
     values ($1, $2, $1, 'engineer', $1, $3, $4, $5, $6)`,
    [name, `${name}@x.test`, inDays(-60), proUntil, over.plan ?? "free", over.demo ?? false],
  );
const recruiter = (name: string, trial: string, paid: string | null, suspended: string | null = null) =>
  db().query(
    `insert into recruiters (email, name, company, created_at, trial_until, paid_until, suspended_at)
     values ($1, $2, 'Acme', $3, $4, $5, $6)`,
    [`${name}@x.test`, name, inDays(-60), trial, paid, suspended],
  );
const owner = (name: string, role = "owner", status = "active") =>
  db().query(
    "insert into admins (id, email, name, role, status, password_hash, created_at) values ($1, $2, $3, $4, $5, 'x', $6)",
    [randomUUID(), `${name}@dosinex.test`, name, role, status, inDays(-60)],
  );
const paid = (ref: string, email: string, settled: string, status = "paid") =>
  db().query(
    `insert into payments (reference, email, product, amount_kobo, status, created_at, settled_at)
     values ($1, $2, 'talent_30', 300000, $3, $4, $4)`,
    [ref, email, status, settled],
  );
const to = () => state.mails.map((m) => m.to).sort();

beforeEach(() => {
  state.mails = [];
  state.fail = null;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("plan reminders", () => {
  it("reminds about three days before and on the last day, once each", async () => {
    await user("ada", inDays(2.5));
    expect(await sendPlanReminders(now)).toBe(1);
    expect(await sendPlanReminders(now)).toBe(0);
    expect(state.mails[0]!.subject).toMatch(/^Your Pro plan ends on 26 Dec 2026, \d+:\d+ (AM|PM) WAT$/);
    expect(state.mails[0]!.text).toContain("/dashboard/billing");
    expect(await sendPlanReminders(new Date(inDays(2)))).toBe(1);
    expect(await sendPlanReminders(new Date(inDays(2.4)))).toBe(0);
    expect(await sendPlanReminders(new Date(inDays(3)))).toBe(0);
  });
  it("starts again after a renewal, for the new end", async () => {
    await user("ada", inDays(2));
    await sendPlanReminders(now);
    await db().query("update users set pro_until = $1", [inDays(32)]);
    expect(await sendPlanReminders(now)).toBe(0);
    expect(await sendPlanReminders(new Date(inDays(29.5)))).toBe(1);
  });
  it("leaves out demo people, Pro without an end, plans far off or over, and paused recruiters", async () => {
    await user("demo", inDays(2), { demo: true });
    await user("forever", inDays(2), { plan: "pro" });
    await user("far", inDays(3.1));
    await user("over", inDays(-0.1));
    await user("free", null);
    await recruiter("paused", inDays(-9), inDays(2), inDays(-1));
    // The paid month outlasts the trial, so the trial's end is not news.
    await recruiter("paying", inDays(2), inDays(20));
    expect(await sendPlanReminders(now)).toBe(0);
  });
  it("tells a trial from a paid month", async () => {
    await recruiter("trial", inDays(2), null);
    await recruiter("paying", inDays(-9), inDays(2));
    await sendPlanReminders(now);
    expect(state.mails.map((m) => m.subject.split(" ends")[0]).sort()).toEqual([
      "Your Recruiter plan",
      "Your free trial",
    ]);
    expect(state.mails.every((m) => m.text.includes("/recruit/billing"))).toBe(true);
  });
  it("stays quiet while payments are switched off, and keeps the reminder for later", async () => {
    await user("ada", inDays(2));
    await db().query("insert into platform_settings (id, value, updated_at) values (1, $1::jsonb, $2)", [
      JSON.stringify({ features: { payments: false } }),
      now.toISOString(),
    ]);
    expect(await sendPlanReminders(now)).toBe(0);
    await db().query("delete from platform_settings");
    expect(await sendPlanReminders(now)).toBe(1);
  });
  it("sends one each when two runs start together", async () => {
    await user("ada", inDays(2));
    const both = await Promise.all([sendPlanReminders(now), sendPlanReminders(now)]);
    expect(both.sort()).toEqual([0, 1]);
  });
});

describe("paid notices", () => {
  it("tells every active Owner once, with who, what and how much", async () => {
    await owner("olu");
    await owner("ann");
    await owner("money", "finance");
    await owner("gone", "owner", "disabled");
    await user("ada", null);
    await paid("dsx_1", "ada@x.test", inDays(-0.01));
    expect(await sendPaidNotices(now)).toBe(2);
    expect(await sendPaidNotices(now)).toBe(0);
    expect(to()).toEqual(["ann@dosinex.test", "olu@dosinex.test"]);
    expect(state.mails[0]).toMatchObject({ subject: "₦3,000 received: Pro for 30 days" });
    expect(state.mails[0]!.text).toContain("ada paid ₦3,000 for Pro for 30 days on");
    expect(state.mails[0]!.text).toContain("dsx_1");
  });
  it("says nothing about old, unpaid or demo payments", async () => {
    await owner("olu");
    await paid("dsx_old", "ada@x.test", inDays(-5));
    await paid("dsx_failed", "ada@x.test", inDays(-0.1), "failed");
    await paid("dsx_review", "ada@x.test", inDays(-0.1), "review");
    expect(await sendPaidNotices(now)).toBe(0);
  });
  it("tries again after a refusal, but not when the answer never came", async () => {
    await owner("olu");
    await paid("dsx_1", "ada@x.test", inDays(-0.1));
    state.fail = () => new EmailError("Resend responded 500", 500);
    expect(await sendPaidNotices(now)).toBe(0);
    state.fail = null;
    expect(await sendPaidNotices(now)).toBe(1);
    await paid("dsx_2", "ada@x.test", inDays(-0.1));
    state.fail = () => new TypeError("fetch failed");
    expect(await sendPaidNotices(now)).toBe(0);
    state.fail = null;
    expect(await sendPaidNotices(now)).toBe(0);
  });
  it("keeps names from breaking the email, and closing an account removes its reminders", async () => {
    await user("ada", inDays(2));
    await db().query("update users set name = '<b>Ada</b>'");
    await sendPlanReminders(now);
    expect(state.mails[0]!.html).toContain("&lt;b&gt;Ada&lt;/b&gt;");
    await admin().purgeAccount({ email: "ada@x.test", slug: "ada" });
    expect(await db().query("select * from billing_notices")).toEqual([]);
  });
});
