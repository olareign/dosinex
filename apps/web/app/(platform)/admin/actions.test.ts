import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ADMIN_ROLES, can, type AdminCapability, type AdminRole } from "@dosinex/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  role: "owner" as string | null,
  confirm: vi.fn(),
  admin: {
    setSuspended: vi.fn(),
    setPlan: vi.fn(),
    signOutEverywhere: vi.fn(),
    resetAllowances: vi.fn(),
    deleteAccount: vi.fn(),
    removeItem: vi.fn(),
    deleteLead: vi.fn(),
    reindexPages: vi.fn(),
    setRecruiterSuspended: vi.fn(),
    signOutRecruiter: vi.fn(),
    giveRecruiterDays: vi.fn(),
    deleteRecruiter: vi.fn(),
    closeAssessment: vi.fn(),
    checkPayment: vi.fn(),
  },
}));

class Refused extends Error {}
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin-session", () => ({
  auth: () => ({ confirm: state.confirm }),
  requireAdmin: async (capability?: AdminCapability) => {
    if (!state.role || (capability && !can(state.role as AdminRole, capability))) throw new Refused();
    return { id: "a1", name: "Root", email: "root@example.com", role: state.role };
  },
}));
vi.mock("@/lib/admin", () => state.admin);
vi.mock("@/lib/admin-hiring", () => state.admin);

const actions = await import("./actions");
const { SiteError } = await import("@/lib/site");
const { ApiError } = await import("@/lib/api");

const LEAD = "00000000-0000-4000-8000-000000000001";
const CODE = "123456";
const RECRUITER = "0123456789abcdef0123";
const REF = `dsx_${"a".repeat(32)}`;
const untouched = () => {
  for (const fn of Object.values(state.admin)) expect(fn).not.toHaveBeenCalled();
};

beforeEach(() => {
  state.role = "owner";
  state.confirm.mockReset().mockResolvedValue({ ok: true });
  for (const fn of Object.values(state.admin)) fn.mockReset();
  state.admin.deleteAccount.mockResolvedValue({ ok: true });
  state.admin.removeItem.mockResolvedValue(true);
  state.admin.deleteLead.mockResolvedValue(true);
  state.admin.reindexPages.mockResolvedValue({ added: 2, total: 5 });
  state.admin.setRecruiterSuspended.mockResolvedValue(true);
  state.admin.deleteRecruiter.mockResolvedValue({ ok: true });
  state.admin.closeAssessment.mockResolvedValue(true);
  state.admin.checkPayment.mockResolvedValue("Paid.");
});

/** Every action with valid input, and exactly who may use it. */
const O: AdminRole[] = ["owner"];
const OM: AdminRole[] = ["owner", "manager"];
const OMS: AdminRole[] = ["owner", "manager", "support"];
const calls: [string, AdminRole[], (code?: unknown) => Promise<{ ok: boolean }>][] = [
  ["setSuspendedAction", OM, () => actions.setSuspendedAction("ada", true)],
  ["setPlanAction", O, (c = CODE) => actions.setPlanAction("ada", "pro", c)],
  ["signOutEverywhereAction", OMS, () => actions.signOutEverywhereAction("ada")],
  ["resetAllowancesAction", OMS, () => actions.resetAllowancesAction("ada")],
  ["deleteAccountAction", O, (c = CODE) => actions.deleteAccountAction("ada", "ada", c)],
  ["removeItemAction", OM, () => actions.removeItemAction("ada", "projects", "p-001")],
  ["deleteLeadAction", O, () => actions.deleteLeadAction("ada", LEAD)],
  ["setRecruiterSuspendedAction", OM, () => actions.setRecruiterSuspendedAction(RECRUITER, true)],
  ["signOutRecruiterAction", OMS, () => actions.signOutRecruiterAction(RECRUITER)],
  ["giveRecruiterDaysAction", O, (c = CODE) => actions.giveRecruiterDaysAction(RECRUITER, 14, c)],
  ["deleteRecruiterAction", O, (c = CODE) => actions.deleteRecruiterAction(RECRUITER, "DELETE", c)],
  ["closeAssessmentAction", OM, () => actions.closeAssessmentAction(LEAD)],
  ["checkPaymentAction", ["owner", "finance"], () => actions.checkPaymentAction(REF)],
  ["reindexPagesAction", O, (c = CODE) => actions.reindexPagesAction(c)],
];
const risky = calls.filter(([name]) =>
  [
    "setPlanAction",
    "deleteAccountAction",
    "reindexPagesAction",
    "giveRecruiterDaysAction",
    "deleteRecruiterAction",
  ].includes(name),
);

describe("who may do what", () => {
  it("covers every action there is", () => {
    expect(calls.map(([name]) => name).sort()).toEqual(Object.keys(actions).sort());
  });

  it.each(calls)("%s: only the right roles, and nobody signed out", async (_name, allowed, call) => {
    for (const role of [null, ...ADMIN_ROLES]) {
      state.role = role;
      for (const fn of Object.values(state.admin)) fn.mockClear();
      if (role && allowed.includes(role)) {
        expect(await call()).toMatchObject({ ok: true });
        const used = Object.values(state.admin).find((fn) => fn.mock.calls.length > 0)!;
        expect(used.mock.calls[0]).toContainEqual(expect.objectContaining({ email: "root@example.com" }));
      } else {
        await expect(call()).rejects.toBeInstanceOf(Refused);
        untouched();
      }
    }
  });

  it("checks the person on every console page, not only in the layout", () => {
    const dir = join(__dirname, "(console)");
    const pages = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx"));
    expect(pages.length).toBeGreaterThanOrEqual(14);
    for (const page of pages) expect(readFileSync(join(dir, page), "utf8"), page).toContain("await requireAdmin(");
  });
});

describe("risky changes need a fresh code", () => {
  it.each(risky)("%s does nothing without the right one", async (_name, _roles, call) => {
    expect(await call("12")).toEqual({ ok: false, error: "Type all 6 digits from your app." });
    expect(state.confirm).not.toHaveBeenCalled();
    for (const reason of ["wrong", "used", "paused"]) {
      state.confirm.mockResolvedValue({ ok: false, reason });
      expect(await call()).toMatchObject({ ok: false });
    }
    untouched();
  });
});

describe("input checks", () => {
  it("refuses bad values without touching anything or using up a code", async () => {
    expect(await actions.setSuspendedAction("Not A Slug!", true)).toMatchObject({ ok: false });
    expect(await actions.setSuspendedAction("ada", "yes")).toMatchObject({ ok: false });
    expect(await actions.setPlanAction("ada", "gold", CODE)).toMatchObject({ ok: false });
    expect(await actions.removeItemAction("ada", "passwords", "x")).toMatchObject({ ok: false });
    expect(await actions.deleteLeadAction("ada", "not-a-uuid")).toMatchObject({ ok: false });
    expect(await actions.signOutEverywhereAction(42)).toMatchObject({ ok: false });
    expect(await actions.setRecruiterSuspendedAction("someone@example.com", true)).toMatchObject({ ok: false });
    expect(await actions.signOutRecruiterAction(null)).toMatchObject({ ok: false });
    expect(await actions.giveRecruiterDaysAction(RECRUITER, 3650, CODE)).toMatchObject({ ok: false });
    expect(await actions.deleteRecruiterAction(RECRUITER, "delete", CODE)).toMatchObject({ ok: false });
    expect(await actions.closeAssessmentAction("1")).toMatchObject({ ok: false });
    expect(await actions.checkPaymentAction("../../x")).toMatchObject({ ok: false });
    expect(await actions.deleteAccountAction("ada", "", CODE)).toMatchObject({ ok: false });
    expect(await actions.deleteAccountAction("ada", "bob", CODE)).toMatchObject({ ok: false });
    expect(state.confirm).not.toHaveBeenCalled();
    untouched();
  });
});

describe("results", () => {
  it("explains why an account could not be deleted", async () => {
    state.admin.deleteAccount.mockResolvedValue({ ok: false, reason: "ADMIN" });
    expect(await actions.deleteAccountAction("ada", "ada", CODE)).toMatchObject({
      error: expect.stringMatching(/also an admin/),
    });
    state.admin.deleteAccount.mockResolvedValue({ ok: false, reason: "NOT_FOUND" });
    expect(await actions.deleteAccountAction("ada", "ada", CODE)).toMatchObject({
      error: expect.stringMatching(/no longer exists/),
    });
  });

  it("turns a missing account into a message, and says when something was already gone", async () => {
    state.admin.setPlan.mockRejectedValue(new SiteError("NOT_FOUND", "gone"));
    expect(await actions.setPlanAction("ada", "pro", CODE)).toEqual({ ok: false, error: "That no longer exists." });
    state.admin.removeItem.mockResolvedValue(false);
    state.admin.deleteLead.mockResolvedValue(false);
    expect(await actions.removeItemAction("ada", "projects", "p-001")).toMatchObject({ ok: false });
    expect(await actions.deleteLeadAction("ada", LEAD)).toMatchObject({ ok: false });
  });

  it("says when a recruiter or assessment was already changed, and when payments can't be reached", async () => {
    state.admin.setRecruiterSuspended.mockResolvedValue(false);
    state.admin.closeAssessment.mockResolvedValue(false);
    state.admin.deleteRecruiter.mockResolvedValue({ ok: false, reason: "ADMIN" });
    state.admin.checkPayment.mockRejectedValue(new ApiError("down", 503));
    expect(await actions.setRecruiterSuspendedAction(RECRUITER, true)).toMatchObject({ ok: false });
    expect(await actions.closeAssessmentAction(LEAD)).toMatchObject({ ok: false });
    expect(await actions.deleteRecruiterAction(RECRUITER, "DELETE", CODE)).toMatchObject({ ok: false });
    expect(await actions.checkPaymentAction(REF)).toMatchObject({ error: expect.stringMatching(/payment service/) });
  });

  it("lets an unexpected failure surface instead of hiding it", async () => {
    state.admin.signOutEverywhere.mockRejectedValue(new Error("database down"));
    await expect(actions.signOutEverywhereAction("ada")).rejects.toThrow("database down");
  });
});
