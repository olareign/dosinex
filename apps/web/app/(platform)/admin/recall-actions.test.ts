import { DEFAULT_RECALL_SETTINGS as SHIPPED } from "@dosinex/recall/admin";
import { verifyToken } from "@dosinex/recall/tokens";
import { ADMIN_ROLES, can, type AdminCapability, type AdminRole } from "@dosinex/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminAccounts } from "@/lib/store";

const SECRET = "r".repeat(40);
const ID = "11111111-1111-4111-8111-111111111111";
const state = vi.hoisted(() => ({
  role: "owner" as AdminRole | null,
  confirm: vi.fn(),
  env: {} as Record<string, string | undefined>,
}));
class Refused extends Error {}
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", async (real) => ({
  ...(await real<typeof import("@/lib/env")>()),
  env: () => state.env,
}));
vi.mock("@/lib/admin-session", () => ({
  auth: () => ({ confirm: state.confirm }),
  requireAdmin: async (capability?: AdminCapability) => {
    if (!state.role || (capability && !can(state.role, capability))) throw new Refused();
    return { id: "00000000-0000-4000-8000-000000000001", name: "Ada", email: "ada@example.test", role: state.role };
  },
}));
const actions = await import("./recall-actions");

/** Recall, as far as the dashboard can tell. Remembers what it was asked. */
const asked: { method: string; path: string; body: unknown; token: string }[] = [];
let answer: (path: string, method: string) => { status: number; body: unknown };
const person = { id: ID, email: "ruth@example.test", name: "Ruth" };
beforeEach(() => {
  asked.length = 0;
  state.role = "owner";
  state.env = { RECALL_API_URL: "https://recall-api.example.test", RECALL_SHARED_SECRET: SECRET };
  state.confirm.mockReset().mockResolvedValue({ ok: true });
  answer = (path) =>
    path.endsWith("/again")
      ? { status: 200, body: { state: "sent" } }
      : path.endsWith("/sign-out")
        ? { status: 200, body: { ended: 2 } }
        : path.endsWith("/settings")
          ? { status: 200, body: { settings: SHIPPED, version: 3 } }
          : { status: 200, body: person };
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    const method = init.method ?? "GET";
    asked.push({
      method,
      path: url.pathname,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      token: String((init.headers as Record<string, string>).Authorization).replace("Bearer ", ""),
    });
    const a = answer(url.pathname, method);
    return new Response(JSON.stringify(a.body), { status: a.status });
  });
});
const written = () => asked.filter((a) => a.method !== "GET");
const newest = async () => (await adminAccounts().history({ page: 0, pageSize: 1 })).rows[0];
const GIFT = { key: "one-press-1", days: 30, lasts: 90, liveHours: 12, practices: 6, note: "Early tester" };
const cheaper = { ...SHIPPED, monthlyCapCents: 5000 };

describe("who may change Recall", () => {
  const can_: [string, () => Promise<unknown>, AdminRole[]][] = [
    ["give access", () => actions.inviteToRecallAction("new@example.test"), ["owner", "manager"]],
    ["remove access", () => actions.recallAccessAction(ID, "removed"), ["owner", "manager"]],
    ["delete online videos", () => actions.recallClearVideosAction(ID), ["owner", "manager"]],
    ["give a pass", () => actions.giveRecallPassAction(ID, GIFT), ["owner", "manager"]],
    ["end a pass", () => actions.endRecallPassAction(ID, ID), ["owner", "manager"]],
    ["sign out", () => actions.recallSignOutAction(ID), ["owner", "manager", "support"]],
    ["give back today's amount", () => actions.recallRefillAction(ID), ["owner", "manager", "support"]],
    ["send an email again", () => actions.sendRecallEmailAction(ID), ["owner", "manager", "support"]],
    ["change settings", () => actions.saveRecallSettingsAction(cheaper, 3, "123456"), ["owner"]],
  ];
  it.each(can_)("%s", async (_, run, allowed) => {
    for (const role of [null, ...ADMIN_ROLES]) {
      state.role = role;
      asked.length = 0;
      if (role && allowed.includes(role)) expect(await run()).toMatchObject({ ok: true });
      else {
        await expect(run()).rejects.toBeInstanceOf(Refused);
        expect(asked).toEqual([]);
      }
    }
  });
});

describe("asking Recall", () => {
  it("signs every question for this and nothing else, and names the admin", async () => {
    await actions.recallRefillAction(ID);
    const { token } = asked[0];
    expect(verifyToken(token, { aud: "dosinex-admin", secret: SECRET })).toMatchObject({ sub: "ada@example.test" });
    expect(verifyToken(token, { aud: "recall-handoff", secret: SECRET })).toBeNull();
  });

  it("writes what was done in admin history, and nothing when it failed", async () => {
    await actions.recallAccessAction(ID, "removed");
    expect(await newest()).toMatchObject({
      adminName: "Ada",
      detail: "Removed access to Recall",
      target: "ruth@example.test",
    });
    answer = () => ({ status: 503, body: {} });
    expect(await actions.recallAccessAction(ID, "free")).toMatchObject({ ok: false });
    expect(await newest()).toMatchObject({ detail: "Removed access to Recall" });
  });

  it("says in the history which pass was given and why, and refuses numbers that make no sense", async () => {
    expect(await actions.giveRecallPassAction(ID, GIFT)).toMatchObject({ ok: true, message: "Gold pass given." });
    expect(written().at(-1)).toMatchObject({ path: `/v1/admin/people/${ID}/passes`, body: GIFT });
    expect(await newest()).toMatchObject({
      detail: "Gave a Gold Recall pass (90 days, 12 live hours, 6 practices): Early tester",
      target: "ruth@example.test",
    });
    await actions.endRecallPassAction(ID, ID);
    expect(await newest()).toMatchObject({ detail: "Ended a Recall pass an admin gave" });
    asked.length = 0;
    for (const bad of [{ days: 90 }, { lasts: 0 }, { liveHours: 0 }, { practices: 501 }, { key: "" }])
      expect(await actions.giveRecallPassAction(ID, { ...GIFT, ...bad })).toMatchObject({ ok: false });
    expect(await actions.endRecallPassAction(ID, "../x")).toMatchObject({ ok: false });
    expect(asked).toEqual([]);
  });

  it("passes on Recall's own words, and says plainly when it is away or not connected", async () => {
    answer = () => ({ status: 404, body: { code: "NOT_FOUND", message: "That person is not here any more." } });
    expect(await actions.recallRefillAction(ID)).toEqual({ ok: false, error: "That person is not here any more." });
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("ECONNREFUSED 10.0.0.1")));
    expect(await actions.recallRefillAction(ID)).toMatchObject({ error: expect.stringContaining("did not answer") });
    state.env = {};
    expect(await actions.recallRefillAction(ID)).toMatchObject({ error: expect.stringContaining("not connected") });
  });

  it("does not call an email sent when it failed again", async () => {
    answer = () => ({ status: 200, body: { state: "failed" } });
    expect(await actions.sendRecallEmailAction(ID)).toMatchObject({ ok: false });
    answer = () => ({ status: 200, body: { state: "waiting" } });
    expect(await actions.sendRecallEmailAction(ID)).toMatchObject({ message: expect.stringContaining("keeps trying") });
  });

  it("refuses made-up ids and bad emails before asking anyone", async () => {
    for (const id of ["../settings", "", null])
      expect(await actions.recallAccessAction(id, "free")).toMatchObject({ ok: false });
    expect(await actions.recallAccessAction(ID, "everything")).toMatchObject({ ok: false });
    expect(await actions.inviteToRecallAction("nope")).toMatchObject({ error: expect.stringContaining("full email") });
    expect(asked).toEqual([]);
  });
});

describe("saving Recall's settings", () => {
  it("needs a right code, and says each change in the history", async () => {
    state.confirm.mockResolvedValueOnce({ ok: false, reason: "wrong" });
    expect(await actions.saveRecallSettingsAction(cheaper, 3, "000000")).toMatchObject({ ok: false });
    expect(written()).toEqual([]);
    expect(await actions.saveRecallSettingsAction(cheaper, 3, "123456")).toMatchObject({ ok: true });
    expect(written()).toMatchObject([{ method: "PUT", body: { settings: cheaper, version: 3 } }]);
    expect(await newest()).toMatchObject({ detail: "Changed Recall: Monthly Claude limit: $20 to $50" });
  });

  it("never asks for a code when the page is old, nothing changed, or a number makes no sense", async () => {
    for (const [value, version] of [
      [cheaper, 2],
      [SHIPPED, 3],
      [{ ...SHIPPED, monthlyCapCents: 0 }, 3],
      [cheaper, "3"],
    ] as const)
      expect(await actions.saveRecallSettingsAction(value, version, "123456")).toMatchObject({ ok: false });
    expect(state.confirm).not.toHaveBeenCalled();
    expect(written()).toEqual([]);
  });
});
