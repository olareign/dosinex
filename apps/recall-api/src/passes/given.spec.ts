import type { Plan, SharedHours } from "@dosinex/recall";
import type { RecallPersonDetail, RecallSettings } from "@dosinex/recall/admin";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LettersService } from "../letters/letters.service.js";
import { type Caller, type Harness, startApp, StubDosinex } from "../testing/harness.js";

let h: Harness;
let dosinex: StubDosinex;
let tobi: Caller;
let id: string;
let n = 0;
const NOBODY = "00000000-0000-4000-8000-000000000000";
const key = () => `given-key-${++n}`;
const sql = (text: string, params: unknown[] = []) => h.db.system((q) => q.query(text, params));
const set = async (change: Partial<RecallSettings["features"]>) => {
  const { settings, version } = (await h.admin().get("/v1/admin/settings")).body;
  const next = { ...settings, features: { ...settings.features, ...change } };
  expect((await h.admin().put("/v1/admin/settings", { settings: next, version })).status).toBe(200);
};
const personId = async (email: string) =>
  (await h.admin().get(`/v1/admin/people?search=${encodeURIComponent(email)}`)).body.items[0].id as string;
const give = (over: object = {}, who = id) =>
  h.admin().post<RecallPersonDetail & { code?: string }>(`/v1/admin/people/${who}/passes`, {
    key: key(),
    days: 30,
    lasts: 90,
    liveHours: 12,
    practices: 6,
    note: "Early tester",
    ...over,
  });
const end = (pass: string, who = id) => h.admin().post(`/v1/admin/people/${who}/passes/${pass}/end`);
const plan = async (who = tobi) => (await who.get<Plan>("/v1/plan")).body;
const buy = async (days: number) => {
  await tobi.post("/v1/plan/buy", { key: key(), days, site: "https://recall.test" });
  const { reference, amountKobo } = dosinex.opened.at(-1)!;
  dosinex.said[reference] = { status: "success", amountKobo, currency: "NGN", reference, providerId: "7" };
  expect((await tobi.post("/v1/plan/settle", { reference })).body).toEqual({ state: "paid", days });
};
const daysLeft = (iso: string) => Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
const call = (who = tobi) => who.post("/v1/calls", { key: key(), kind: "interview", title: "Engineer", allowed: true });

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  dosinex = new StubDosinex();
  h = await startApp({ dosinex });
  await set({ passes: true });
});
beforeEach(async () => {
  await sql("delete from passes");
  await sql("delete from accounts");
  // One test removes someone, which outlives their account.
  await sql("update people set status = 'member' where status = 'removed'");
  Object.assign(dosinex, { said: {}, opened: [], letters: [], letterSays: "sent" });
  tobi = await h.signIn("tobi@example.com");
  id = await personId("tobi@example.com");
});
afterAll(() => h.close());

describe("giving a pass", () => {
  it("starts at once with the length, hours and practices the admin chose, and tags the account", async () => {
    expect((await plan()).pass).toBeNull();
    const { status, body } = await give();
    expect(status).toBe(201);
    expect(body).toMatchObject({ tier: "Gold", given: true });
    expect(body.passes).toEqual([
      expect.objectContaining({ days: 30, given: true, note: "Early tester", liveSeconds: 43_200, practices: 6 }),
    ]);
    const now = await plan();
    expect(now).toMatchObject({ access: "pass", pass: { tier: "Gold", given: true, liveSecondsLeft: 43_200 } });
    expect(daysLeft(now.pass!.endsAt)).toBe(90);
    expect((await tobi.get("/v1/me")).body.plan.pass).toMatchObject({ tier: "Gold" });
    expect((await tobi.get("/v1/videos")).body.can.minutes).toBe(20);
    expect((await call()).status).toBe(201);
  });
  it("gives one pass for one key, even when pressed twice at the same moment", async () => {
    const k = key();
    await Promise.all([give({ key: k }), give({ key: k })]);
    expect((await give({ key: k })).body.passes).toHaveLength(1);
    expect((await give()).body.passes).toHaveLength(2);
  });
  it("is no sale: not in income, buyers, payments or their own payments", async () => {
    await give();
    const income = (await h.admin().get("/v1/admin/income")).body;
    expect(income).toMatchObject({ buyers: 0, activePasses: 0 });
    expect(income.byDay.every((k: number) => k === 0)).toBe(true);
    expect((await h.admin().get("/v1/admin/payments")).body.total).toBe(0);
    expect((await h.admin().post("/v1/admin/payments/untold")).body).toEqual([]);
    expect((await plan()).payments).toEqual([]);
  });
  it("runs beside a pass they buy, and does not stretch it", async () => {
    await give({ lasts: 365 });
    await buy(1);
    const { passes } = (await h.admin().get<RecallPersonDetail>(`/v1/admin/people/${id}`)).body;
    expect(passes!.map((p) => [p.given, daysLeft(p.endsAt)])).toEqual([
      [false, 1],
      [true, 365],
    ]);
    // The better of the two names the account.
    expect((await plan()).pass).toMatchObject({ tier: "Gold", given: true });
  });
  it("still adds the time left on a pass they bought", async () => {
    await buy(7);
    await buy(1);
    expect(daysLeft((await plan()).pass!.endsAt)).toBe(8);
  });
  it("works while passes are not on sale", async () => {
    await set({ passes: false });
    await give({ days: 1, lasts: 3 });
    expect(await plan()).toMatchObject({ access: "open", pass: { tier: "Bronze" } });
    await set({ passes: true });
  });
  it("says what is wrong, and gives nothing", async () => {
    for (const bad of [
      { days: 90 },
      { days: 2 },
      { lasts: 0 },
      { lasts: 366 },
      { liveHours: 0 },
      { liveHours: 501 },
      { practices: -1 },
      { practices: 1.5 },
      { note: "x".repeat(201) },
      { key: "" },
    ])
      expect((await give(bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await give({}, NOBODY)).status).toBe(404);
    expect((await give({}, "nonsense")).status).toBe(404);
    await h.admin().post("/v1/admin/people", { email: "new@example.com" });
    expect(await give({}, await personId("new@example.com"))).toMatchObject({
      status: 409,
      body: { code: "NOT_JOINED" },
    });
    await h.admin().post(`/v1/admin/people/${id}/access`, { to: "removed" });
    expect(await give()).toMatchObject({ status: 409, body: { code: "REMOVED" } });
    expect((await sql("select 1 from passes")).length).toBe(0);
  });
  it("is only for the dashboard", async () => {
    for (const who of [h.as(null), tobi, h.admin({ secret: "z".repeat(40) })]) {
      expect((await who.post(`/v1/admin/people/${id}/passes`, {})).status).toBe(401);
      expect((await who.post(`/v1/admin/people/${id}/passes/${NOBODY}/end`, {})).status).toBe(401);
    }
  });
  it("is found by its colour in the list of people", async () => {
    await h.signIn("other@example.com");
    await give({ days: 7 });
    const found = async (pass: string) =>
      (await h.admin().get(`/v1/admin/people?pass=${pass}`)).body.items.map((p: { email: string }) => p.email);
    expect(await found("silver")).toEqual(["tobi@example.com"]);
    expect(await found("given")).toEqual(["tobi@example.com"]);
    expect(await found("gold")).toEqual([]);
    // A colour that does not exist filters nothing.
    expect(await found("nonsense")).toEqual(expect.arrayContaining(["tobi@example.com", "other@example.com"]));
  });
  it("reminds them before a long one ends, and not of a short one that has just begun", async () => {
    await set({ emails: true });
    const due = async () => {
      await h.app.get(LettersService).sendDue();
      return (await sql("select 1 from letters where kind = 'ending'")).length;
    };
    await give({ lasts: 2 });
    expect(await due()).toBe(0);
    await sql("delete from passes");
    await give({ lasts: 90 });
    await sql("update passes set starts_at = now() - interval '88 days', ends_at = now() + interval '2 days'");
    expect(await due()).toBe(1);
  });
});

describe("ending a given pass", () => {
  it("takes it away at once, tag included, and only once", async () => {
    const pass = (await give()).body.passes![0]!.id;
    const after = await end(pass);
    expect(after).toMatchObject({ status: 200, body: { passes: [], tier: null, given: false } });
    expect(await plan()).toMatchObject({ access: "free", pass: null });
    expect(await call()).toMatchObject({ status: 403, body: { code: "NEED_PASS" } });
    expect((await end(pass)).status).toBe(404);
  });
  it("lets a call that is on run to its end", async () => {
    const pass = (await give()).body.passes![0]!.id;
    const { id: on } = (await call()).body;
    await end(pass);
    expect((await tobi.post(`/v1/calls/${on}/beat`, { seconds: 1 })).body.secondsLeft).toBeGreaterThan(0);
  });
  it("ends what was shared from it too", async () => {
    const amina = await h.signIn("amina@example.com");
    const pass = (await give()).body.passes![0]!.id;
    const { token } = (await tobi.post("/v1/hours", { key: key(), name: "Amina", hours: 5 })).body;
    await amina.post("/v1/hours/accept", { token });
    expect((await plan(amina)).pass).toMatchObject({ liveSecondsLeft: 18_000, tier: null, given: false });
    await end(pass);
    expect((await plan(amina)).pass).toBeNull();
    expect((await amina.get<SharedHours>("/v1/hours")).body.from).toEqual([]);
  });
  it("never ends a pass that was paid for, or someone else's", async () => {
    await buy(7);
    const [paid] = await sql("select id from passes");
    expect((await end(paid!.id as string)).status).toBe(404);
    await h.signIn("other@example.com");
    const given = (await give()).body.passes!.find((p) => p.given)!.id;
    expect((await end(given, await personId("other@example.com"))).status).toBe(404);
    expect((await h.admin().get(`/v1/admin/people/${id}`)).body.passes).toHaveLength(2);
  });
});
