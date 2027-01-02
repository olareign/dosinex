import type { Page, PassPayment, Plan } from "@dosinex/recall";
import type { RecallSettings } from "@dosinex/recall/admin";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type Caller, type Harness, startApp, StubDosinex } from "../testing/harness.js";

let h: Harness;
let dosinex: StubDosinex;
let ada: Caller;
let n = 0;
const key = () => `some-key-${++n}`;
const sql = (text: string, params: unknown[] = []) => h.db.system((q) => q.query(text, params));
const set = async (change: Partial<RecallSettings["features"]>) => {
  const { settings, version } = (await h.admin().get("/v1/admin/settings")).body;
  const next = { ...settings, features: { ...settings.features, ...change } };
  expect((await h.admin().put("/v1/admin/settings", { settings: next, version })).status).toBe(200);
};
const plan = async (who = ada) => (await who.get<Plan>("/v1/plan")).body;
const buy = (days = 7, over: object = {}, who = ada) =>
  who.post("/v1/plan/buy", { key: key(), days, site: "https://recall.test", ...over });
const PRICE = { 1: 500_000, 7: 1_500_000, 30: 5_500_000 };
const say = (reference: string, over: object = {}) => {
  const { amountKobo } = dosinex.opened.find((o) => o.reference === reference)!;
  dosinex.said[reference] = { status: "success", amountKobo, currency: "NGN", reference, providerId: "77", ...over };
};
const settle = async (reference: string, who = ada) => (await who.post("/v1/plan/settle", { reference })).body;
/** Buys a pass and pays for it. */
const pay = async (days = 7, who = ada) => {
  await buy(days, {}, who);
  const { reference } = dosinex.opened.at(-1)!;
  say(reference);
  expect(await settle(reference, who)).toEqual({ state: "paid", days });
  return reference;
};
const practise = (who = ada, k = key()) =>
  who.post("/v1/practices", { key: k, jobTitle: "Product designer", count: 3 });
const call = (over: object = {}, who = ada) =>
  who.post("/v1/calls", { key: key(), kind: "interview", title: "Engineer", allowed: true, ...over });
const later = (minutes: number) =>
  sql("update calls set created_at = created_at - make_interval(mins => $1)", [minutes]);

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  dosinex = new StubDosinex();
  h = await startApp({ dosinex });
  await set({ passes: true });
});
beforeEach(async () => {
  await sql("delete from passes");
  await sql("delete from accounts");
  Object.assign(dosinex, { said: {}, opened: [], payOff: false, down: false });
  ada = await h.signIn("member@example.com");
});
afterAll(() => h.close());

describe("buying a pass", () => {
  it("opens one checkout for a key, at today's price, and brings the person back to their plan", async () => {
    const k = key();
    const [a, b] = await Promise.all([buy(30, { key: k }), buy(30, { key: k })]);
    expect(a.body.url).toBe(b.body.url);
    const { reference, amountKobo, back, email } = dosinex.opened[0]!;
    expect({ amountKobo, email }).toEqual({ amountKobo: PRICE[30], email: "member@example.com" });
    expect(back).toBe(`https://recall.test/plan?reference=${reference}`);
    expect((await sql("select 1 from passes")).length).toBe(1);
  });

  it("starts the pass only once Paystack says the exact amount was paid, however often it is asked", async () => {
    await buy(7);
    const { reference } = dosinex.opened[0]!;
    expect(await settle(reference)).toEqual({ state: "pending", days: 7 });
    expect((await plan()).pass).toBeNull();
    say(reference);
    const all = await Promise.all([1, 2, 3].map(() => settle(reference)));
    expect(all.map((x) => x.state)).toEqual(["paid", "paid", "paid"]);
    const now = await plan();
    expect(now).toMatchObject({ access: "pass", pass: { practicesLeft: 8, liveSecondsLeft: 10 * 3600 } });
    expect(Math.round((Date.parse(now.pass!.endsAt) - Date.now()) / 86_400_000)).toBe(7);
  });

  it.each([
    ["a smaller amount", { amountKobo: 100 }],
    ["another currency", { currency: "USD" }],
    ["another reference", { reference: "rcl_other" }],
  ])("gives nothing for %s and leaves it for a person to look at", async (_, wrong) => {
    await buy(7);
    const { reference } = dosinex.opened[0]!;
    say(reference, wrong);
    expect((await settle(reference)).state).toBe("review");
    expect((await plan()).pass).toBeNull();
  });

  it("keeps a payment open when nobody knows, and closes one that was not completed", async () => {
    await buy(7);
    const { reference } = dosinex.opened[0]!;
    dosinex.down = true;
    expect((await settle(reference)).state).toBe("pending");
    dosinex.down = false;
    say(reference, { status: "failed" });
    expect((await settle(reference)).state).toBe("failed");
  });

  it("finds a payment by itself when the person closed the page after paying", async () => {
    await buy(1);
    say(dosinex.opened[0]!.reference);
    await sql("update passes set created_at = now() - interval '5 minutes'");
    expect((await plan()).pass).toMatchObject({ practicesLeft: 3 });
  });

  it("says so when payments are off or away, and sells nothing until an admin allows it", async () => {
    dosinex.payOff = true;
    expect((await buy()).body.code).toBe("PAY_OFF");
    dosinex.payOff = false;
    dosinex.down = true;
    expect((await buy()).body.code).toBe("PAY_AWAY");
    dosinex.down = false;
    await set({ passes: false });
    expect((await buy()).body.code).toBe("NOT_SELLING");
    expect(await plan()).toMatchObject({ access: "open", selling: false });
    expect((await call()).status).toBe(201);
    await set({ passes: true });
  });

  it("refuses a length we do not sell and an address that is not a web page", async () => {
    expect((await buy(2)).status).toBe(400);
    expect((await buy(7, { site: "javascript:alert(1)" })).status).toBe(400);
  });

  it("sells three passes, and never one that is off sale or the old 90 days", async () => {
    expect((await plan()).passes.map((p) => p.days)).toEqual([1, 7, 30]);
    expect((await h.as(null).get("/v1/open")).body.passes.map((p: { days: number }) => p.days)).toEqual([1, 7, 30]);
    expect((await buy(90)).status).toBe(400);
    const { settings, version } = (await h.admin().get("/v1/admin/settings")).body;
    expect(settings.passes).toHaveLength(3);
    const off = { ...settings, passes: settings.passes.map((p: object, i: number) => ({ ...p, onSale: i !== 1 })) };
    await h.admin().put("/v1/admin/settings", { settings: off, version });
    expect((await buy(7)).body.code).toBe("NOT_ON_SALE");
    await h.admin().put("/v1/admin/settings", { settings, version: version + 1 });
    expect(await sql("select 1 from passes")).toEqual([]);
  });

  it("goes on working with settings saved while there was a 90-day pass", async () => {
    const [{ value }] = (await sql("select value from settings")) as [{ value: RecallSettings }];
    const old = [...value.passes, { days: 90, onSale: true, usdCents: 4000, ngnKobo: 4_600_000 }];
    await sql("update settings set value = jsonb_set(value, '{passes}', $1::jsonb)", [JSON.stringify(old)]);
    const p = await plan();
    expect(p.selling).toBe(true);
    expect(p.passes.map((x) => x.days)).toEqual([1, 7, 30]);
    expect((await h.admin().get("/v1/admin/settings")).body.settings.passes).toHaveLength(3);
  });

  it.each(["abandoned", "failed"] as const)(
    "starts the pass when money arrives after Paystack said %s",
    async (first) => {
      await buy(7);
      const { reference } = dosinex.opened[0]!;
      // They looked at their pass while Paystack's page was still open.
      say(reference, { status: first });
      expect((await settle(reference)).state).toBe("failed");
      expect((await plan()).pass).toBeNull();
      say(reference);
      await sql("update passes set created_at = now() - interval '5 minutes'");
      const now = await plan();
      expect(now.pass).toMatchObject({ practicesLeft: 8 });
      expect(now.payments).toMatchObject([{ status: "paid", receiptNo: expect.stringMatching(/^RCL-\d{6}$/) }]);
      // A late "no" never takes it back.
      say(reference, { status: "failed" });
      expect((await settle(reference)).state).toBe("paid");
    },
  );
  it("leaves a late payment of the wrong amount for a person to look at, and a late silence as it was", async () => {
    await buy(7);
    const { reference } = dosinex.opened[0]!;
    say(reference, { status: "abandoned" });
    await settle(reference);
    dosinex.down = true;
    expect((await settle(reference)).state).toBe("failed");
    dosinex.down = false;
    say(reference, { amountKobo: 100 });
    expect((await settle(reference)).state).toBe("review");
  });
  it("numbers receipts one after another, even when several are paid at once", async () => {
    const people = await Promise.all(["n1", "n2", "n3"].map((x) => h.signIn(`${x}@example.com`)));
    for (const who of people) await buy(1, {}, who);
    const refs = dosinex.opened.map((o) => o.reference);
    refs.forEach((r) => say(r));
    await Promise.all([...people, ...people].map((who, i) => settle(refs[i % 3]!, who)));
    const nos = (await sql("select receipt_no from passes order by 1")).map((r) => Number(r.receipt_no));
    expect(nos[2]! - nos[0]!).toBe(2);
    expect(new Set(nos).size).toBe(3);
    const [counter] = await sql("select last_no from receipt_counter");
    expect(Number(counter!.last_no)).toBe(nos[2]);
  });

  it("gives what the admin set, and a pass already sold keeps what it was sold with", async () => {
    await pay(7);
    const { body } = await h.admin().get("/v1/admin/settings");
    const { passes } = body.settings as RecallSettings;
    const change = async (liveHours: number, practices: number) => {
      const now = (await h.admin().get("/v1/admin/settings")).body;
      now.settings.passes[1] = { ...passes[1], liveHours, practices };
      expect((await h.admin().put("/v1/admin/settings", now)).status).toBe(200);
    };
    await change(5, 2);
    expect((await plan()).pass).toMatchObject({ practices: 8, liveSeconds: 10 * 3600 });
    await pay(7);
    expect((await plan()).pass).toMatchObject({ practices: 10, liveSeconds: 15 * 3600 });
    await change(10, 8);
  });

  it("belongs to one person: to anyone else the payment does not exist", async () => {
    const reference = await pay(7);
    const ben = await h.signIn("other@example.com");
    expect((await ben.post("/v1/plan/settle", { reference })).status).toBe(404);
    expect(await plan(ben)).toMatchObject({ access: "free", payments: [] });
    const ids = await sql("select id from accounts order by email");
    const other = ids[1]!.id as string;
    expect(await h.db.as(other, (q) => q.query("select * from passes"))).toEqual([]);
    expect(await h.db.as(other, (q) => q.query("select * from pass_uses"))).toEqual([]);
    await expect(
      h.db.as(other, (q) => q.query("update passes set practices = 999 where account_id = $1", [other])),
    ).rejects.toThrow();
    expect((await h.as(null).get("/v1/plan")).status).toBe(401);
  });

  it("adds days and allowance to a pass that still runs", async () => {
    await pay(7);
    await pay(30);
    const { pass } = await plan();
    expect(pass).toMatchObject({ practices: 33, liveSeconds: 48 * 3600 });
    expect(Math.round((Date.parse(pass!.endsAt) - Date.now()) / 86_400_000)).toBe(37);
  });
});

describe("someone's own payments", () => {
  const list = async (query = "", who = ada) => (await who.get<Page<PassPayment>>(`/v1/plan/payments${query}`)).body;
  it("lists each one with where it is, and finds, filters, sorts and pages them", async () => {
    const paid = await pay(1);
    await buy(30);
    await buy(7);
    say(dosinex.opened[2]!.reference, { status: "failed" });
    await settle(dosinex.opened[2]!.reference);
    const kinds = (p: Page<PassPayment>) => p.items.map((x) => x.days);
    const all = await list();
    expect(all.total).toBe(3);
    expect(all.items.map((x) => x.status).sort()).toEqual(["failed", "paid", "pending"]);
    expect(kinds(await list("?sort=oldest"))).toEqual([1, 30, 7]);
    expect(kinds(await list("?sort=highest"))).toEqual([30, 7, 1]);
    expect(kinds(await list("?status=paid"))).toEqual([1]);
    expect(kinds(await list("?search=gold"))).toEqual([30]);
    expect(kinds(await list(`?search=${paid}`))).toEqual([1]);
    expect(kinds(await list(`?search=${(await list("?status=paid")).items[0]!.receiptNo}`))).toEqual([1]);
    expect(kinds(await list("?search=%25"))).toEqual([]);
    expect(await list("?pageSize=2&page=2")).toMatchObject({ total: 3, totalPages: 2, items: [{}] });
    expect((await list("?status=nonsense&sort=x&page=-1")).total).toBe(3);
  });
  it("gives a receipt to the person who paid, and to nobody else", async () => {
    const reference = await pay(7);
    const { body } = await ada.get(`/v1/plan/payments/${reference}`);
    expect(body).toMatchObject({
      reference,
      email: "member@example.com",
      amountKobo: PRICE[7],
      status: "paid",
      practices: 8,
      liveSeconds: 36_000,
      receiptNo: expect.stringMatching(/^RCL-/),
      paidAt: expect.any(String),
      endsAt: expect.any(String),
    });
    const ben = await h.signIn("other@example.com");
    expect((await ben.get(`/v1/plan/payments/${reference}`)).status).toBe(404);
    expect((await list("", ben)).total).toBe(0);
    for (const path of ["", `/${reference}`])
      expect((await h.as(null).get(`/v1/plan/payments${path}`)).status).toBe(401);
    const found = (await h.admin().get(`/v1/admin/payments?search=${body.receiptNo}`)).body.items;
    expect(found).toMatchObject([{ reference, receiptNo: body.receiptNo }]);
  });
  it("says nothing about dates or a number before it is paid", async () => {
    await buy(7);
    const { body } = await ada.get(`/v1/plan/payments/${dosinex.opened[0]!.reference}`);
    expect(body).toMatchObject({ status: "pending", receiptNo: null, paidAt: null, endsAt: null });
  });
});

describe("using a pass", () => {
  it("gives two free practices, then asks for a pass, even when the last one is pressed twice", async () => {
    const k = key();
    expect((await practise(ada, k)).status).toBe(201);
    expect((await practise(ada, k)).status).toBe(201);
    const both = await Promise.all([practise(), practise()]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 403]);
    expect(both.find((r) => r.status === 403)!.body.code).toBe("NEED_PASS");
    await pay(1);
    expect((await practise()).status).toBe(201);
    expect(await plan()).toMatchObject({ pass: { practicesLeft: 2 }, freePracticesLeft: 0 });
  });

  it("needs a pass for a real call but not for the sample, which stops after a few questions", async () => {
    expect((await call()).body.code).toBe("NEED_PASS");
    const c = await call({ sample: true });
    expect(c.body.sample).toBe(true);
    expect((await ada.post(`/v1/calls/${c.body.id}/beat`, { seconds: 60 })).body).toEqual({ secondsLeft: null });
  });

  it("counts listening time, never backwards and never more than has gone by", async () => {
    await pay(1);
    const { id } = (await call()).body;
    const beat = async (seconds: number) => (await ada.post(`/v1/calls/${id}/beat`, { seconds })).body.secondsLeft;
    expect(await beat(5000)).toBeGreaterThan(3 * 3600 - 10);
    await later(60);
    expect(await beat(1800)).toBe(3 * 3600 - 1800);
    expect(await beat(10)).toBe(3 * 3600 - 1800);
    await ada.del(`/v1/calls/${id}`);
    expect((await plan()).pass!.liveSecondsLeft).toBe(3 * 3600 - 1800);
    const ben = await h.signIn("other@example.com");
    expect((await ben.post(`/v1/calls/${id}/beat`, { seconds: 1 })).status).toBe(404);
  });

  it("stops the help when the time is used up, and still writes the remarks", async () => {
    await pay(1);
    const { id } = (await call()).body;
    await later(300);
    expect((await ada.post(`/v1/calls/${id}/beat`, { seconds: 4 * 3600 })).body.secondsLeft).toBe(0);
    const lines = [{ who: "them", text: "Tell me about a time something went wrong." }];
    expect((await ada.post(`/v1/calls/${id}/help`, { key: key(), lines })).body.code).toBe("NEED_PASS");
    expect((await ada.post(`/v1/calls/${id}/end`, { seconds: 4 * 3600, lines })).body.ended).toBe(true);
    expect((await call()).body.code).toBe("NEED_PASS");
  });

  it("carries on through a call when the pass ends in the middle of it", async () => {
    await pay(1);
    const { id } = (await call()).body;
    await later(10);
    await sql("update passes set starts_at = now() - interval '1 day', ends_at = now() - interval '1 minute'");
    expect((await ada.post(`/v1/calls/${id}/beat`, { seconds: 300 })).body.secondsLeft).toBe(3 * 3600 - 300);
    expect((await call()).body.code).toBe("NEED_PASS");
  });

  it("uses nothing for a call that is only written down, and asks for a pass when it starts", async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const c = await ada.post("/v1/calls/planned", { key: key(), kind: "interview", title: "Engineer", at });
    expect(c.status).toBe(201);
    const open = () => ada.post(`/v1/calls/${c.body.id}/open`, { allowed: true });
    expect((await open()).body.code).toBe("NEED_PASS");
    await pay(1);
    expect((await open()).body.plannedFor).toBeNull();
    // The day it was written down does not count as listening.
    await sql("update calls set created_at = now() - interval '1 day'");
    await ada.post(`/v1/calls/${c.body.id}/beat`, { seconds: 7200 });
    expect((await plan()).pass!.liveSecondsLeft).toBeGreaterThan(3 * 3600 - 30);
  });

  it("counts nothing for people an admin let in", async () => {
    await h.admin().post("/v1/admin/people", { email: "member@example.com" });
    expect((await plan()).access).toBe("tester");
    for (let i = 0; i < 3; i++) expect((await practise()).status).toBe(201);
    expect((await call()).status).toBe(201);
    expect((await sql("select 1 from pass_uses")).length).toBe(0);
  });

  it("shows a made-up pass in the demo and never sells there", async () => {
    const demo = h.as((await h.as(null).post("/v1/auth/demo")).body.token);
    const p = await plan(demo);
    expect(p).toMatchObject({ access: "pass", payments: [{ status: "paid", receiptNo: null }, { status: "failed" }] });
    expect(p.pass!.liveSecondsLeft).toBeLessThan(p.pass!.liveSeconds);
    expect((await buy(7, {}, demo)).body.code).toBe("DEMO");
    expect(dosinex.opened).toEqual([]);
  });
});

describe("what the admin sees", () => {
  it("adds up only real, paid passes and lists every checkout", async () => {
    await h.as(null).post("/v1/auth/demo");
    const reference = await pay(30);
    await buy(1);
    const { body } = await h.admin().get("/v1/admin/income?days=7");
    expect(body).toMatchObject({ buyers: 1, activePasses: 1, selling: true, before: 0 });
    expect(body.byDay).toEqual([0, 0, 0, 0, 0, 0, PRICE[30]]);
    expect(body.byPass["30"]).toEqual({ sold: 1, kobo: PRICE[30] });
    const list = (await h.admin().get("/v1/admin/payments")).body;
    expect(list.items.map((p: { status: string }) => p.status)).toEqual(["pending", "paid"]);
    expect((await h.admin().get("/v1/admin/payments?status=paid&search=member&days=30")).body.items).toMatchObject([
      { reference, person: { email: "member@example.com" } },
    ]);
    expect((await h.admin().get("/v1/admin/payments?search=nobody")).body.total).toBe(0);
  });

  it("settles from Paystack's message and hands each sale out once", async () => {
    await buy(7);
    const { reference } = dosinex.opened[0]!;
    say(reference);
    const check = () => h.admin().post("/v1/admin/payments/check", { reference });
    expect((await Promise.all([check(), check()])).map((r) => r.body.state)).toEqual(["paid", "paid"]);
    const [a, b] = await Promise.all([1, 2].map(() => h.admin().post("/v1/admin/payments/untold")));
    expect([...a!.body, ...b!.body]).toMatchObject([{ reference, days: 7, amountKobo: PRICE[7] }]);
    expect((await h.admin().post("/v1/admin/payments/check", { reference: `rcl_${"0".repeat(32)}` })).status).toBe(404);
  });

  it("is for Dosinex's admins only", async () => {
    for (const path of ["income", "payments"]) {
      expect((await ada.get(`/v1/admin/${path}`)).status).toBe(401);
      expect((await h.as(null).get(`/v1/admin/${path}`)).status).toBe(401);
    }
    for (const path of ["payments/check", "payments/untold"])
      expect((await ada.post(`/v1/admin/${path}`)).status).toBe(401);
  });

  it("keeps the sale without the person when they close their account", async () => {
    await pay(7);
    expect((await ada.del("/v1/me")).status).toBe(204);
    const list = (await h.admin().get("/v1/admin/payments")).body;
    expect(list.items).toMatchObject([{ status: "paid", person: null }]);
  });
});

describe("live time used", () => {
  it("adds up real calls for the top of every page, for the person who made them only", async () => {
    // An earlier test let this person in, which counts nothing.
    await sql("delete from people");
    ada = await h.signIn("member@example.com");
    await pay(7);
    const { id } = (await call()).body;
    await later(30);
    expect((await ada.post(`/v1/calls/${id}/beat`, { seconds: 600 })).status).toBeLessThan(300);
    const mine = (await ada.get("/v1/me")).body.plan;
    expect(mine).toMatchObject({ access: "pass", usedSeconds: 600 });
    expect(mine.pass.liveSeconds - mine.pass.liveSecondsLeft).toBe(600);
    await sql("update calls set sample = true where id = $1", [id]);
    expect((await ada.get("/v1/me")).body.plan.usedSeconds).toBe(0);
    await sql("update calls set sample = false where id = $1", [id]);
    const bo = await h.signIn("bo@example.com");
    expect((await bo.get("/v1/me")).body.plan.usedSeconds).toBe(0);
  });
});
