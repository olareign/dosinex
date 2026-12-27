import { ADMIN_ROLES, can, type AdminCapability, type AdminRole } from "@dosinex/shared";
import { keepForLater } from "@dosinex/shared/outgoing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { outgoing } from "@/lib/store";

const SECRET = "s".repeat(40);
const state = vi.hoisted(() => ({ role: "owner" as AdminRole | null, deliver: vi.fn(), gmail: vi.fn() }));
class Refused extends Error {}
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<object>()),
  env: () => ({ INTERNAL_API_SECRET: "s".repeat(40) }),
}));
vi.mock("@/lib/email", () => ({ deliver: state.deliver, EmailError: class extends Error {} }));
vi.mock("@/lib/gmail", async (original) => ({ ...(await original<object>()), sendByGmail: state.gmail }));
vi.mock("@/lib/admin-session", () => ({
  auth: () => null,
  requireAdmin: async (capability?: AdminCapability) => {
    if (!state.role || (capability && !can(state.role, capability))) throw new Refused();
    return { id: "00000000-0000-4000-8000-000000000001", name: "Ada", email: "ada@example.test", role: state.role };
  },
}));
const { GmailError } = await import("@/lib/gmail");
const actions = await import("./email-actions");

const waiting = async () => {
  await keepForLater(
    db(),
    SECRET,
    { to: "b@example.test", subject: "Hi", text: "T", html: "T" },
    { nextAt: new Date(Date.now() + 60_000), why: "limit" },
  );
  return (await outgoing().search({ page: 0, pageSize: 1 })).rows[0].id;
};
const history = async () =>
  (await db().query<{ detail: string }>("select detail from admin_history order by id")).map((h) => h.detail);

beforeEach(() => {
  state.role = "owner";
  state.deliver.mockReset().mockResolvedValue({ via: "resend" });
  state.gmail.mockReset().mockResolvedValue(undefined);
});

describe("the admin's email actions", () => {
  it("are for Owners only", async () => {
    const id = await waiting();
    for (const role of [null, ...ADMIN_ROLES.filter((r) => r !== "owner")]) {
      state.role = role;
      for (const act of [
        () => actions.setGmailAction(false),
        () => actions.sendEmailAgainAction(id),
        () => actions.removeEmailAction(id),
        () => actions.sendWaitingAction(),
        () => actions.testGmailAction(),
      ])
        await expect(act()).rejects.toBeInstanceOf(Refused);
    }
    expect(state.deliver).not.toHaveBeenCalled();
    expect(state.gmail).not.toHaveBeenCalled();
    expect(await history()).toEqual([]);
  });
  it("switch the backup, and record it only when it changed", async () => {
    await actions.setGmailAction(false);
    await actions.setGmailAction(false);
    expect(await outgoing().gmailOn()).toBe(false);
    expect(await history()).toEqual(["Switched the Gmail backup off"]);
    expect(await actions.setGmailAction("yes")).toMatchObject({ ok: false });
  });
  it("test Gmail with an email to the Owner who asked, without counting it as the backup taking over", async () => {
    await outgoing().setGmail(false, new Date());
    expect(await actions.testGmailAction()).toMatchObject({
      ok: true,
      message: expect.stringContaining("ada@example.test"),
    });
    expect(state.gmail).toHaveBeenCalledTimes(1);
    expect(state.gmail.mock.calls[0][0]).toMatchObject({ to: "ada@example.test", subject: "Your Gmail backup works" });
    expect(state.deliver).not.toHaveBeenCalled();
    expect((await outgoing().counts(new Date())).gmail).toBe(0);
    expect(await history()).toEqual(["Tested the Gmail backup: it works"]);
  });
  it("say what to do when the Gmail test fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const [reason, words] of [
      ["gmail_login", "app password"],
      ["limit", "Try again later"],
      ["refused", "refused"],
      ["no_answer", "may have arrived"],
    ] as const) {
      state.gmail.mockRejectedValueOnce(new GmailError(reason, "no"));
      expect(await actions.testGmailAction()).toMatchObject({ ok: false, error: expect.stringContaining(words) });
    }
    expect(await history()).toEqual(Array(4).fill("Tested the Gmail backup: it did not work"));
  });
  it("send the waiting ones now, even those resting", async () => {
    await waiting();
    expect(await actions.sendWaitingAction()).toEqual({ ok: true, message: "1 sent. Nothing is waiting." });
  });
  it("say plainly when there is still no room", async () => {
    await waiting();
    state.deliver.mockResolvedValue({ full: "limit" });
    expect(await actions.sendWaitingAction()).toMatchObject({ ok: false });
  });
  it("send one again or remove it, but not after it has gone", async () => {
    const id = await waiting();
    expect(await actions.sendEmailAgainAction(id)).toEqual({ ok: true, message: "Sent." });
    expect(await actions.sendEmailAgainAction(id)).toMatchObject({ ok: false });
    expect(await actions.removeEmailAction(id)).toMatchObject({ ok: false });
    expect(await actions.removeEmailAction("nope")).toMatchObject({ ok: false });
    expect(await history()).toEqual(["Sent an email again"]);
  });
});
