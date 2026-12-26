import { beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "s".repeat(40);
const jobs = vi.hoisted(() => ({ hiring: vi.fn(), plans: vi.fn(), paid: vi.fn(), passes: vi.fn(), recall: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: () => ({ CRON_SECRET: SECRET, DATABASE_URL: "postgresql://x" }) }));
vi.mock("@/lib/waiting-emails", () => ({ sendWaiting: async () => ({ sent: 6, left: 0 }) }));
vi.mock("@/lib/hiring", () => ({ sendReminders: jobs.hiring }));
vi.mock("@/lib/billing-notices", () => ({ sendPlanReminders: jobs.plans, sendPaidNotices: jobs.paid }));
vi.mock("@/lib/recall-paid", () => ({ tellAboutPasses: jobs.passes, sendRecallEmails: jobs.recall }));
const { GET } = await import("./route");
const call = (authorization = `Bearer ${SECRET}`) =>
  GET(new Request("https://dosinex.test/api/cron/reminders", { headers: { authorization } }));

beforeEach(() => {
  jobs.hiring.mockResolvedValue(1);
  jobs.plans.mockResolvedValue(2);
  jobs.paid.mockResolvedValue(3);
  jobs.passes.mockResolvedValue(4);
  jobs.recall.mockResolvedValue(5);
});

describe("GET /api/cron/reminders", () => {
  it("refuses anyone without the secret and sends nothing", async () => {
    expect((await call("Bearer no")).status).toBe(401);
    expect(jobs.hiring).not.toHaveBeenCalled();
  });
  it("runs every kind of email and counts them", async () => {
    expect(await (await call()).json()).toEqual({
      ok: true,
      waiting: 6,
      sent: 1,
      plans: 2,
      paid: 3,
      passes: 4,
      recall: 5,
    });
  });
  it("carries on when one kind fails, and says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    jobs.plans.mockRejectedValue(new Error("no table"));
    const res = await call();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, waiting: 6, sent: 1, paid: 3, passes: 4, recall: 5 });
  });
});
