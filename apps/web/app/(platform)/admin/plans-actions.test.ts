import { ADMIN_ROLES, can, DEFAULT_SETTINGS, type AdminCapability, type AdminRole } from "@dosinex/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { platformSettings } from "@/lib/store";

const state = vi.hoisted(() => ({ role: "owner" as AdminRole | null, confirm: vi.fn() }));
class Refused extends Error {}
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/lib/admin-session", () => ({
  auth: () => ({ confirm: state.confirm }),
  requireAdmin: async (capability?: AdminCapability) => {
    if (!state.role || (capability && !can(state.role, capability))) throw new Refused();
    return { id: "00000000-0000-4000-8000-000000000001", name: "Ada", email: "ada@example.test", role: state.role };
  },
}));

const { savePlansAction } = await import("./plans-actions");
const dearer = () => {
  const next = structuredClone(DEFAULT_SETTINGS);
  next.prices.talent_30.amountKobo = 4_000_00;
  return next;
};

beforeEach(() => {
  state.role = "owner";
  state.confirm.mockReset().mockResolvedValue({ ok: true });
});

describe("saving plans and features", () => {
  it("is for Owners only", async () => {
    for (const role of [null, ...ADMIN_ROLES.filter((r) => r !== "owner")]) {
      state.role = role;
      await expect(savePlansAction(dearer(), 0, "123456")).rejects.toBeInstanceOf(Refused);
    }
    expect((await platformSettings().read()).version).toBe(0);
  });

  it("needs a right code, refuses a stale page, and saves otherwise", async () => {
    state.confirm.mockResolvedValueOnce({ ok: false, reason: "wrong" });
    expect(await savePlansAction(dearer(), 0, "000000")).toMatchObject({ ok: false });
    expect((await platformSettings().read()).version).toBe(0);

    expect(await savePlansAction(dearer(), 0, "123456")).toMatchObject({ ok: true });
    expect((await platformSettings().read()).settings.prices.talent_30.amountKobo).toBe(4_000_00);
    expect(await savePlansAction(DEFAULT_SETTINGS, 0, "123456")).toMatchObject({ ok: false });
  });

  it("refuses values that make no sense, and a save that changes nothing", async () => {
    const free = structuredClone(DEFAULT_SETTINGS);
    free.prices.talent_7.amountKobo = 0;
    expect(await savePlansAction(free, 0, "123456")).toMatchObject({ ok: false });
    expect(await savePlansAction(DEFAULT_SETTINGS, 0, "123456")).toMatchObject({ ok: false });
    expect(state.confirm).not.toHaveBeenCalled();
  });
});
