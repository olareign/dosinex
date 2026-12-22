import { ADMIN_ROLES, can, type AdminCapability, type AdminRole } from "@dosinex/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminKeys } from "@/lib/admin-auth/secrets";
import { adminAuth } from "@/lib/admin-auth/service";
import { db } from "@/lib/db";
import { adminAccounts } from "@/lib/store";
import type { AdminRecord } from "@/lib/store/admins";

const state = vi.hoisted(() => ({ me: null as unknown, confirm: vi.fn(), send: vi.fn() }));
class Refused extends Error {}
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin-session", () => ({
  auth: () => ({
    ...adminAuth({
      store: adminAccounts(),
      keys: adminKeys("k".repeat(40)),
      send: state.send,
      origin: "https://dosinex.test",
    }),
    confirm: state.confirm,
  }),
  requireAdmin: async (capability?: AdminCapability) => {
    const me = state.me as AdminRecord | null;
    if (!me || (capability && !can(me.role, capability))) throw new Refused();
    return me;
  },
}));

const team = await import("./team-actions");
const store = adminAccounts();
const CODE = "123456";
const SYSTEM = { id: "00000000-0000-4000-8000-0000000000ff", name: "Setup", email: "setup@example.com" };

async function add(n: number, role: AdminRole, active = true): Promise<AdminRecord> {
  const id = `00000000-0000-4000-8000-00000000000${n}`;
  await store.invite(
    { id, email: `p${n}@example.com`, name: `Person ${n}`, role },
    { tokenHash: `t${n}`, expiresAt: new Date(Date.now() + 60_000) },
    SYSTEM,
    new Date(),
  );
  if (active)
    await db().query("update admins set status = 'active', password_hash = 'x', totp_secret = 'x' where id = $1", [id]);
  return (await store.get(id))!;
}

beforeEach(async () => {
  state.confirm.mockReset().mockResolvedValue({ ok: true });
  state.send.mockReset().mockResolvedValue(undefined);
  state.me = await add(1, "owner");
});

const person = { name: "Bisi Ade", email: "bisi@example.com", role: "manager" };

describe("the team is for Owners", () => {
  it("refuses every other role and anyone signed out, whatever they call", async () => {
    const other = await add(2, "support");
    for (const role of [null, ...ADMIN_ROLES.filter((r) => r !== "owner")]) {
      state.me = role && { ...(await store.get(other.id))!, role };
      for (const call of [
        () => team.inviteAdminAction(person, CODE),
        () => team.inviteAgainAction(other.id, CODE),
        () => team.setRoleAction(other.id, "owner", CODE),
        () => team.disableAdminAction(other.id, CODE),
        () => team.enableAdminAction(other.id, CODE),
        () => team.resetTwoStepAction(other.id, CODE),
      ])
        await expect(call()).rejects.toBeInstanceOf(Refused);
    }
    expect(await store.list()).toHaveLength(2);
    expect((await store.get(other.id))?.role).toBe("support");
  });

  it("changes nothing without the right code", async () => {
    const other = await add(2, "support");
    state.confirm.mockResolvedValue({ ok: false, reason: "wrong" });
    expect(await team.inviteAdminAction(person, CODE)).toMatchObject({ ok: false });
    expect(await team.setRoleAction(other.id, "owner", CODE)).toMatchObject({ ok: false });
    expect(await team.disableAdminAction(other.id, CODE)).toMatchObject({ ok: false });
    expect(await team.resetTwoStepAction(other.id, CODE)).toMatchObject({ ok: false });
    expect(await store.get(other.id)).toMatchObject({ role: "support", status: "active", twoStep: true });
    expect(state.send).not.toHaveBeenCalled();
  });
});

describe("inviting", () => {
  it("emails the link and does not show it", async () => {
    const r = await team.inviteAdminAction(person, CODE);
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("bisi@example.com") });
    expect(JSON.stringify(r)).not.toContain("token=");
    expect(state.send).toHaveBeenCalledOnce();
  });

  it("gives the Owner the link to pass on when the email fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.send.mockRejectedValue(new Error("mail is down"));
    expect(await team.inviteAdminAction(person, CODE)).toMatchObject({
      ok: true,
      link: expect.stringContaining("https://dosinex.test/admin/invite?token="),
    });
  });

  it("marks each wrong field, and refuses someone already there, without using up a code", async () => {
    expect(await team.inviteAdminAction({ name: "B", email: "nope", role: "boss" }, CODE)).toMatchObject({
      ok: false,
      fields: { name: expect.any(String), email: expect.any(String), role: expect.any(String) },
    });
    expect(await team.inviteAdminAction({ ...person, email: "P1@example.com" }, CODE)).toMatchObject({
      ok: false,
      fields: { email: expect.any(String) },
    });
    expect(state.confirm).not.toHaveBeenCalled();
  });

  it("sends again only to someone who has not joined", async () => {
    const waiting = await add(2, "support", false);
    const joined = await add(3, "support");
    expect(await team.inviteAgainAction(waiting.id, CODE)).toMatchObject({ ok: true });
    expect(await team.inviteAgainAction(joined.id, CODE)).toMatchObject({ ok: false });
  });
});

describe("changing people", () => {
  it("changes a role, turns access off and on, resets two-step, and records each under the Owner's name", async () => {
    const other = await add(2, "support");
    expect(await team.setRoleAction(other.id, "manager", CODE)).toEqual({
      ok: true,
      message: "Person 2 is now Manager.",
    });
    expect(await team.resetTwoStepAction(other.id, CODE)).toMatchObject({ ok: true });
    expect((await store.get(other.id))?.twoStep).toBe(false);
    expect(await team.disableAdminAction(other.id, CODE)).toMatchObject({ ok: true });
    expect((await store.get(other.id))?.status).toBe("disabled");
    expect(await team.enableAdminAction(other.id, CODE)).toMatchObject({ ok: true });
    const { rows } = await store.history({ q: "p2@example.com", page: 0, pageSize: 10 });
    expect(rows.filter((r) => r.adminEmail === "p1@example.com").map((r) => r.detail)).toEqual([
      "Turned Person 2's admin account back on",
      "Turned Person 2's admin account off and signed them out",
      "Reset two-step sign-in for Person 2",
      "Changed Person 2 from Support to Manager",
    ]);
  });

  it("never lets anyone change their own account", async () => {
    await add(2, "owner");
    const me = (state.me as AdminRecord).id;
    for (const r of [
      await team.setRoleAction(me, "support", CODE),
      await team.disableAdminAction(me, CODE),
      await team.resetTwoStepAction(me, CODE),
    ])
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("another Owner") });
    expect(state.confirm).not.toHaveBeenCalled();
  });

  it("refuses an unknown person, a made-up role and a role they already have", async () => {
    const other = await add(2, "support");
    expect(await team.disableAdminAction("nope", CODE)).toMatchObject({ ok: false });
    expect(await team.disableAdminAction("00000000-0000-4000-8000-00000000000a", CODE)).toMatchObject({ ok: false });
    expect(await team.setRoleAction(other.id, "boss", CODE)).toMatchObject({ ok: false });
    expect(await team.setRoleAction(other.id, "support", CODE)).toMatchObject({ ok: false });
  });
});
