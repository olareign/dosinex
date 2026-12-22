import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRedis } from "@/test/fake-redis";

const state = vi.hoisted(() => ({ redis: undefined as unknown, settle: vi.fn() }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  redis: () => state.redis,
}));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: () => Promise<T>) => fn, revalidateTag: vi.fn() }));
vi.mock("./billing-api", () => ({ settleMine: state.settle }));

const {
  checkPayment,
  closeAssessment,
  deleteRecruiter,
  getAssessmentDetail,
  getRecruiterDetail,
  giveRecruiterDays,
  setRecruiterSuspended,
  signOutRecruiter,
} = await import("./admin-hiring");
const { db } = await import("./db");
const { adminAccounts, adminHiring, credentialStore, recruiters } = await import("./store");

const ROOT = { id: "00000000-0000-4000-8000-000000000001", name: "Root", email: "root@example.com" };
const NOW = new Date("2026-12-22T10:00:00.000Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const PAGE = { page: 0, pageSize: 20 };
const REF = `dsx_${"a".repeat(32)}`;
const run = (sql: string, params: unknown[] = []) => db().query(sql, params);

async function recruiter(email: string, name: string, o: { trial?: string; paid?: string; demo?: boolean } = {}) {
  await run(
    "insert into recruiters (email, name, company, created_at, trial_until, paid_until, is_demo) values ($1, $2, 'Acme', $3, $4, $5, $6)",
    [email, name, day(-20), o.trial ?? day(5), o.paid ?? null, o.demo ?? false],
  );
}
async function assessment(n: number, email: string, title: string, closes: string | null) {
  await run("insert into roles (id, recruiter_email, title, created_at) values ($1, $2, 'Site engineer', $3)", [
    uid(n),
    email,
    day(-10),
  ]);
  await run(
    `insert into assessments (id, role_id, recruiter_email, title, time_limit_min, opens_at, closes_at, created_at, updated_at)
     values ($1, $2, $3, $4, 30, $5, $6, $5, $5)`,
    [uid(n + 1), uid(n), email, title, day(-5), closes],
  );
  await run(
    "insert into assessment_items (id, assessment_id, position, kind, prompt, points) values ($1, $2, 0, 'long', 'Tell us', 10)",
    [uid(n + 2), uid(n + 1)],
  );
}
async function member(slug: string) {
  await run(
    "insert into users (id, email, slug, name, role, created_at) values ($1, $2, $3, $4, 'engineer', $5) on conflict do nothing",
    [slug, `${slug}@example.com`, slug, `Name ${slug}`, day(-9)],
  );
  await run("insert into sites (slug, draft, draft_updated_at) values ($1, '{}', $2)", [slug, day(-9)]);
}
async function invite(n: number, assessmentId: string, email: string, slug: string, status: string, started?: string) {
  await run(
    `insert into assessment_invites (id, assessment_id, recruiter_email, slug, status, sent_at, started_at)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [uid(n), assessmentId, email, slug, status, day(-4), started ?? null],
  );
}
const idOf = async (q: string) => (await adminHiring().recruiters({ q, ...PAGE }, NOW)).rows[0]!.id;
const history = async () =>
  (await adminAccounts().history({ page: 0, pageSize: 20 })).rows.map((r) => [r.adminEmail, r.detail, r.target]);

beforeEach(() => {
  state.redis = new FakeRedis();
  state.settle.mockReset();
});

describe("recruiters", () => {
  it("lists real recruiters with their access, never demo ones, and finds by name, company or email", async () => {
    await recruiter("ada@example.com", "Ada");
    await recruiter("bola@example.com", "Bola", { trial: day(-1), paid: day(9) });
    await recruiter("chi@example.com", "Chi", { trial: day(-1) });
    await recruiter("hidden@example.com", "Hidden", { demo: true });
    const all = await adminHiring().recruiters(PAGE, NOW);
    expect(all.total).toBe(3);
    expect(Object.fromEntries(all.rows.map((r) => [r.name, r.status]))).toEqual({
      Ada: "trial",
      Bola: "paid",
      Chi: "ended",
    });
    expect((await adminHiring().recruiters({ status: "paid", ...PAGE }, NOW)).rows.map((r) => r.name)).toEqual([
      "Bola",
    ]);
    expect((await adminHiring().recruiters({ q: "chi@", ...PAGE }, NOW)).total).toBe(1);
    expect((await adminHiring().recruiters({ q: "%", ...PAGE }, NOW)).total).toBe(0);
    expect(all.rows[0]!.id).not.toContain("@");
  });

  it("suspends once, says so when it was already done, restores, and records who did it", async () => {
    await recruiter("ada@example.com", "Ada");
    const id = await idOf("ada");
    expect(await setRecruiterSuspended(id, true, ROOT)).toBe(true);
    expect(await setRecruiterSuspended(id, true, ROOT)).toBe(false);
    expect((await recruiters().get("ada@example.com"))?.suspendedAt).toBeTruthy();
    expect((await getRecruiterDetail(id, NOW))?.recruiter.status).toBe("suspended");
    expect(await setRecruiterSuspended(id, false, ROOT)).toBe(true);
    expect((await recruiters().get("ada@example.com"))?.suspendedAt).toBeUndefined();
    expect(await history()).toEqual([
      [ROOT.email, "Restored a recruiter", "Ada, Acme"],
      [ROOT.email, "Suspended a recruiter", "Ada, Acme"],
    ]);
  });

  it("adds free days after what is left, and counts both when two admins do it at once", async () => {
    await recruiter("ada@example.com", "Ada", { trial: "2099-01-01T00:00:00.000Z" });
    const id = await idOf("ada");
    await Promise.all([giveRecruiterDays(id, 7, ROOT), giveRecruiterDays(id, 14, ROOT)]);
    expect((await recruiters().get("ada@example.com"))?.trialUntil).toBe("2099-01-22T00:00:00.000Z");
  });

  it("signs out, and deletes the account with its hiring work but keeps payments", async () => {
    await recruiter("ada@example.com", "Ada");
    await assessment(10, "ada@example.com", "Quiz", day(2));
    await run(
      "insert into payments (reference, email, product, amount_kobo, status, created_at) values ($1, 'ada@example.com', 'recruiter_30', 2000000, 'paid', $2)",
      [REF, day(-3)],
    );
    const id = await idOf("ada");
    const before = await credentialStore().epoch("ada@example.com");
    await signOutRecruiter(id, ROOT);
    expect(await credentialStore().epoch("ada@example.com")).not.toBe(before);
    expect(await deleteRecruiter(id, ROOT)).toEqual({ ok: true });
    expect(await deleteRecruiter(id, ROOT)).toEqual({ ok: false, reason: "NOT_FOUND" });
    expect(await run("select 1 from assessments")).toHaveLength(0);
    expect((await adminHiring().payment(REF))?.name).toBe("Someone who left");
  });

  it("cannot reach a demo recruiter through any change", async () => {
    await recruiter("hidden@example.com", "Hidden", { demo: true });
    expect(await adminHiring().setSuspended("hidden@example.com", NOW)).toBe(false);
    expect(await adminHiring().giveDays("hidden@example.com", 7, NOW)).toBeNull();
    await adminHiring().purgeRecruiter("hidden@example.com");
    expect(await recruiters().get("hidden@example.com")).not.toBeNull();
  });
});

describe("assessments", () => {
  it("shows questions, people and status without any answer, and counts attempts whose time ran out", async () => {
    await recruiter("ada@example.com", "Ada");
    await assessment(10, "ada@example.com", "Quiz", day(2));
    for (const s of ["one", "two", "three"]) await member(s);
    await invite(21, uid(11), "ada@example.com", "one", "in_progress", day(-1));
    await invite(22, uid(11), "ada@example.com", "two", "in_progress", NOW.toISOString());
    await invite(23, uid(11), "ada@example.com", "three", "invited");
    await run("insert into assessment_answers (invite_id, item_id, value, updated_at) values ($1, $2, $3, $4)", [
      uid(21),
      uid(12),
      JSON.stringify({ text: "PRIVATE ANSWER" }),
      day(-1),
    ]);
    for (const kind of ["started", "blur", "offline", "paste"])
      await run("insert into assessment_events (invite_id, kind, detail, at) values ($1, $2, '', $3)", [
        uid(21),
        kind,
        day(-1),
      ]);
    const d = (await getAssessmentDetail(uid(11), NOW))!;
    expect(d.assessment).toMatchObject({ status: "open", questions: 1, invited: 3, submitted: 1 });
    expect(Object.fromEntries(d.people.map((p) => [p.slug, p.status]))).toEqual({
      one: "submitted",
      two: "in_progress",
      three: "invited",
    });
    const one = d.people.find((p) => p.slug === "one")!;
    expect(one).toMatchObject({ flags: 2, score: { confirmed: 0, max: 10, waiting: 1 } });
    expect(JSON.stringify(d)).not.toContain("PRIVATE ANSWER");
    // Looking never finishes someone's attempt for them.
    expect(await run("select status from assessment_invites where id = $1", [uid(21)])).toEqual([
      { status: "in_progress" },
    ]);
  });

  it("filters by status, hides demo ones, and closes an open one once", async () => {
    await recruiter("ada@example.com", "Ada");
    await recruiter("hidden@example.com", "Hidden", { demo: true });
    const later = new Date(Date.now() + 86_400_000).toISOString();
    await assessment(10, "ada@example.com", "Open one", later);
    await assessment(20, "ada@example.com", "Draft one", null);
    await assessment(30, "hidden@example.com", "Demo one", later);
    const titles = async (status?: "draft" | "open" | "closed") =>
      (await adminHiring().assessments({ status, ...PAGE }, new Date())).rows.map((r) => r.title).sort();
    expect(await titles()).toEqual(["Draft one", "Open one"]);
    expect(await titles("draft")).toEqual(["Draft one"]);
    expect(await getAssessmentDetail(uid(31))).toBeNull();
    expect(await closeAssessment(uid(11), ROOT)).toBe(true);
    expect(await closeAssessment(uid(11), ROOT)).toBe(false);
    expect(await closeAssessment(uid(21), ROOT)).toBe(false);
    expect(await titles("closed")).toEqual(["Open one"]);
    await expect(closeAssessment(uid(31), ROOT)).rejects.toThrow();
  });
});

describe("payments", () => {
  beforeEach(async () => {
    await member("one");
    await run(
      "insert into payments (reference, email, product, amount_kobo, status, created_at) values ($1, 'one@example.com', 'talent_7', 150000, 'pending', $2)",
      [REF, day(-3)],
    );
  });

  it("finds by name or reference but not by email, which Finance may not see", async () => {
    expect((await adminHiring().payments({ q: "name one", ...PAGE })).total).toBe(1);
    expect((await adminHiring().payments({ q: REF.slice(0, 12), ...PAGE })).total).toBe(1);
    expect((await adminHiring().payments({ q: "one@example", ...PAGE })).total).toBe(0);
    expect((await adminHiring().payments({ status: "paid", ...PAGE })).total).toBe(0);
    expect(await adminHiring().paymentsOfMember("one", 5)).toHaveLength(1);
    expect(await adminHiring().paymentsOfMember("two", 5)).toHaveLength(0);
  });

  it("only repeats what Paystack says, and records a settled answer", async () => {
    state.settle.mockResolvedValueOnce({ state: "pending", product: "talent_7" });
    expect(await checkPayment(REF, ROOT)).toMatch(/no final answer/);
    expect(await history()).toEqual([]);
    state.settle.mockResolvedValueOnce({ state: "paid", until: day(7), product: "talent_7" });
    expect(await checkPayment(REF, ROOT)).toMatch(/^Paid\./);
    expect(state.settle).toHaveBeenLastCalledWith("one@example.com", REF);
    expect(await history()).toEqual([[ROOT.email, "Checked a payment with Paystack: paid", REF]]);
    await expect(checkPayment(`dsx_${"b".repeat(32)}`, ROOT)).rejects.toThrow();
  });
});
