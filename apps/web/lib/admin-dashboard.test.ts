import type { AdminRole } from "@dosinex/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRedis } from "@/test/fake-redis";

const state = vi.hoisted(() => ({ redis: undefined as unknown }));
vi.mock("@/lib/redis", async (original) => ({ ...(await original<object>()), redis: () => state.redis }));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: () => Promise<T>) => fn, revalidateTag: vi.fn() }));

const { attentionFrom, changeWords, getDashboard, greeting, monthStart, teamStatus, trend } =
  await import("./admin-dashboard");
const { db } = await import("./db");
const { admin: adminStore, adminAccounts } = await import("./store");
const { onboard } = await import("./accounts");
type AdminRecord = import("./store/admins").AdminRecord;

const NOW = new Date("2026-12-22T09:00:00.000Z");
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const person = (over: Partial<AdminRecord> = {}): AdminRecord => ({
  id: "00000000-0000-4000-8000-000000000001",
  email: "ada@example.com",
  name: "Ada Obi",
  role: "owner",
  status: "active",
  hasPassword: true,
  twoStep: true,
  invitedBy: "",
  createdAt: ago(1),
  ...over,
});
async function pay(reference: string, status: string, kobo: number, daysAgo: number, email = "tolu@example.com") {
  await db().query(
    "insert into payments (reference, email, product, amount_kobo, status, created_at) values ($1,$2,'talent_30',$3,$4,$5)",
    [reference, email, kobo, status, ago(daysAgo)],
  );
}
const member = (slug: string, email: string, daysAgo: number) =>
  onboard({
    userId: `u-${slug}`,
    email,
    role: "engineer",
    input: { slug, name: "Tolu Ade", firstName: "Tolu", headline: "Engineer" },
    now: new Date(ago(daysAgo)),
  });

beforeEach(() => {
  state.redis = new FakeRedis();
});

describe("time in Lagos", () => {
  it("starts the month and the day an hour before UTC does", () => {
    expect(monthStart(NOW).toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(monthStart(new Date("2026-12-31T23:30:00.000Z")).toISOString()).toBe("2026-12-31T23:00:00.000Z");
    expect(greeting(new Date("2026-12-22T10:59:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-12-22T11:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-22T16:00:00Z"))).toBe("Good evening");
  });
});

describe("teamStatus", () => {
  it("is red only when an Owner has to do something", () => {
    const waiting = { status: "invited", hasPassword: false, twoStep: false } as const;
    expect(teamStatus(person(), NOW)).toEqual({ label: "Active", tone: "blue" });
    expect(teamStatus(person({ twoStep: false }), NOW).tone).toBe("amber");
    expect(teamStatus(person({ status: "disabled" }), NOW)).toEqual({ label: "Off", tone: "grey" });
    expect(teamStatus(person({ ...waiting, inviteExpiresAt: ago(-1) }), NOW).label).toBe("Invited");
    expect(teamStatus(person({ ...waiting, inviteExpiresAt: ago(1) }), NOW)).toEqual({
      label: "Invite expired",
      tone: "red",
    });
    expect(teamStatus(person(waiting), NOW).tone).toBe("red");
  });
});

describe("trends", () => {
  it("compares this week with the one before, in words", () => {
    const t = trend("Views", [1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2]);
    expect(t).toMatchObject({ total: 14, before: 7, days: [2, 2, 2, 2, 2, 2, 2] });
    expect(changeWords(t)).toEqual({ text: "Up 100%", tone: "green" });
    expect(changeWords({ total: 3, before: 4 })).toEqual({ text: "Down 25%", tone: "amber" });
    expect(changeWords({ total: 0, before: 0 }).text).toBe("No change");
    expect(changeWords({ total: 1000, before: 1001 }).text).toBe("No change");
    expect(changeWords({ total: 2, before: 0 }).text).toBe("New");
  });

  it("counts each day's sign-ups, leaving out the demo", async () => {
    await member("tolu", "tolu@example.com", 0);
    await member("old", "old@example.com", 13);
    await member("ancient", "ancient@example.com", 14);
    await member("pretend", "pretend@example.com", 0);
    await db().query("update users set is_demo = true where email = 'pretend@example.com'");
    const { signups, enquiries, published } = await adminStore().daily(14, NOW);
    expect(signups).toHaveLength(14);
    expect(signups[13]).toBe(1);
    expect(signups[0]).toBe(1);
    expect(enquiries).toEqual(Array(14).fill(0));
    expect(published).toEqual(Array(14).fill(0));
  });
});

describe("payments", () => {
  it("adds up this month by what happened, and finds what needs a person", async () => {
    await member("tolu", "tolu@example.com", 20);
    await pay("a", "paid", 300_000, 2);
    await pay("b", "paid", 750_000, 40); // last month
    await pay("c", "review", 100_000, 3);
    await pay("d", "failed", 50_000, 1);
    await pay("e", "pending", 50_000, 0.5); // still time
    await pay("f", "pending", 50_000, 2);
    await pay("g", "pending", 50_000, 45); // long abandoned
    const p = await adminStore().payments(monthStart(NOW), NOW);
    expect(p.month).toEqual({ paid: 300_000, check: 100_000, notCompleted: 150_000 });
    expect(p.unconfirmed).toBe(1);
    expect(p.review).toEqual([expect.objectContaining({ reference: "c", name: "Tolu Ade" })]);
    expect(JSON.stringify(p)).not.toContain("@");
  });
});

describe("attentionFrom", () => {
  it("shows emails that did not go out, and a Gmail backup that cannot sign in", () => {
    const from = (stopped: number, gmailBroken: boolean) =>
      attentionFrom(null, null, NOW, undefined, { stopped, gmailBroken, byGmail: 0, waiting: 0 }).map((i) => [
        i.title,
        i.tone,
      ]);
    expect(from(0, false)).toEqual([]);
    expect(from(2, true)).toEqual([
      ["2 emails did not go out", "red"],
      ["The Gmail backup cannot sign in", "amber"],
    ]);
  });
  it("puts what needs you now first, and is empty when all is well", () => {
    const review = [{ reference: "c", name: "Tolu Ade", amountKobo: 100_000, at: ago(3) }];
    const items = attentionFrom(
      { month: { paid: 0, check: 0, notCompleted: 0 }, review, unconfirmed: 2 },
      [person(), person({ id: "2", status: "invited", hasPassword: false, twoStep: false })],
      NOW,
    );
    expect(items.map((i) => i.tone)).toEqual(["red", "red", "amber"]);
    expect(attentionFrom(null, [person()], NOW)).toEqual([]);
  });
  it("says when Gmail has taken over and when emails are waiting", () => {
    const from = (byGmail: number, waiting: number) =>
      attentionFrom(null, null, NOW, undefined, { stopped: 0, gmailBroken: false, byGmail, waiting }).map((i) => [
        i.title,
        i.note,
        i.tone,
      ]);
    expect(from(0, 0)).toEqual([]);
    expect(from(1, 0)).toEqual([
      ["Resend is full, so Gmail took over", "Gmail has sent 1 email today. Nothing is waiting.", "amber"],
    ]);
    expect(from(3, 2)).toEqual([
      [
        "Resend is full, so Gmail took over",
        "Gmail has sent 3 emails today. 2 emails waiting. They go out by themselves when there is room.",
        "amber",
      ],
    ]);
    expect(from(0, 1)).toEqual([
      ["1 email waiting to go out", "They go out by themselves when there is room.", "amber"],
    ]);
  });

  it("says how many Recall emails did not go out", () => {
    expect(attentionFrom(null, null, NOW, { failedEmails: 2 })).toMatchObject([
      { title: "2 Recall emails did not go out", tone: "red", href: "/admin/recall/emails?state=failed" },
    ]);
  });
});

describe("Recall's online listening", () => {
  const listening = (why: string, people: number) =>
    attentionFrom(null, null, NOW, { failedEmails: 0, listening: { why, people, lastAt: NOW.toISOString() } });
  it("says when it has run out of credit, and what to do", () => {
    expect(listening("quota_exceeded", 2)).toMatchObject([
      {
        title: "Recall’s online listening has run out of credit",
        note: expect.stringContaining("2 people’s calls"),
        tone: "red",
        href: "/admin/recall",
      },
    ]);
  });
  it("does not blame the credit for anything else, and is quiet when all is well", () => {
    expect(listening("auth_error", 1)).toMatchObject([
      { title: "Recall’s online listening is refused", note: expect.stringContaining("1 person’s call") },
    ]);
    expect(attentionFrom(null, null, NOW, { failedEmails: 0, listening: null })).toEqual([]);
  });
});

describe("what each role's overview holds", () => {
  it("only reads what the role may see", async () => {
    await member("tolu", "tolu@example.com", 0);
    await pay("c", "review", 100_000, 3);
    const see = async (role: AdminRole) => {
      const d = await getDashboard(person({ role }), NOW);
      return {
        payments: d.payments !== null,
        team: d.team !== null,
        history: d.history !== null,
        trends: d.trends !== null,
        attention: d.attention.length,
      };
    };
    const none = { payments: false, team: false, history: false, trends: false, attention: 0 };
    expect(await see("owner")).toEqual({ payments: true, team: true, history: true, trends: true, attention: 1 });
    expect(await see("manager")).toEqual({ ...none, trends: true });
    expect(await see("support")).toEqual(none);
    expect(await see("finance")).toEqual({ ...none, payments: true, attention: 1 });
    expect(await adminAccounts().list()).toEqual([]);
  });
});
