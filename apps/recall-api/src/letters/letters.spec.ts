import type { RecallSettings } from "@dosinex/recall/admin";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type Harness, startApp, StubDosinex } from "../testing/harness.js";

let h: Harness;
let dosinex: StubDosinex;
let n = 0;
const sql = (text: string, params: unknown[] = []) => h.db.system((q) => q.query(text, params));
const set = async (change: Partial<RecallSettings["features"]>) => {
  const { settings, version } = (await h.admin().get("/v1/admin/settings")).body;
  const next = { ...settings, who: "anyone", features: { ...settings.features, ...change } };
  expect((await h.admin().put("/v1/admin/settings", { settings: next, version })).status).toBe(200);
};
const EMAIL = "member@example.com";
const kinds = () => dosinex.letters.map((l) => l.kind);
const states = async () => (await sql("select kind, state, why from letters order by created_at, kind")) as object[];
/** Buys a pass, pays, and hears from Paystack three times at once. */
const pay = async (days: number, email = EMAIL) => {
  const me = await h.signIn(email);
  await me.post("/v1/plan/buy", { key: `some-key-${++n}`, days, site: "https://recall.test" });
  const { reference, amountKobo } = dosinex.opened.at(-1)!;
  dosinex.said[reference] = { status: "success", amountKobo, currency: "NGN", reference, providerId: "7" };
  await Promise.all([1, 2, 3].map(() => me.post("/v1/plan/settle", { reference })));
  await h.post();
  return reference;
};
const endsIn = (hours: number) =>
  sql("update passes set starts_at = now() - interval '6 days', ends_at = now() + make_interval(hours => $1)", [hours]);
/** Time passes since the last try. */
const later = (hours: number) =>
  sql(
    "update letters set first_try_at = first_try_at - make_interval(hours => $1), last_try_at = last_try_at - make_interval(hours => $1)",
    [hours],
  );

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  dosinex = new StubDosinex();
  h = await startApp({ dosinex });
});
beforeEach(async () => {
  await h.post();
  await sql("delete from passes");
  await sql("delete from accounts");
  await sql("delete from people where status <> 'free'");
  await set({ passes: true, emails: true });
  Object.assign(dosinex, { said: {}, opened: [], letters: [], letterSays: "sent", down: false });
});
afterAll(() => h.close());

describe("what people are sent", () => {
  it("welcomes someone once, however often they sign in", async () => {
    await Promise.all([h.signIn(EMAIL), h.signIn(EMAIL)]);
    await h.signIn(EMAIL);
    await h.post();
    expect(dosinex.letters).toEqual([
      { to: EMAIL, id: expect.any(String) as string, kind: "welcome", name: "Ada Obi" },
    ]);
  });
  it("welcomes nobody who joined long ago", async () => {
    await sql("insert into accounts (email, name, created_at) values ($1, 'Ada', now() - interval '40 days')", [EMAIL]);
    await h.signIn(EMAIL);
    await h.post();
    expect(dosinex.letters).toEqual([]);
  });
  it("sends one receipt for a payment, with what was paid and what it gives", async () => {
    const reference = await pay(7);
    expect(kinds()).toEqual(["welcome", "receipt"]);
    const { paidAt, endsAt, ...rest } = dosinex.letters[1]!;
    expect(rest).toMatchObject({
      to: EMAIL,
      reference,
      days: 7,
      amountKobo: 1_000_000,
      practices: 8,
      liveHours: 12,
    });
    expect(Date.parse(endsAt as string) - Date.parse(paidAt as string)).toBe(7 * 86_400_000);
  });
  it("sends no receipt for the wrong amount", async () => {
    const me = await h.signIn(EMAIL);
    await me.post("/v1/plan/buy", { key: "the-wrong-one", days: 7, site: "https://recall.test" });
    const { reference } = dosinex.opened[0]!;
    dosinex.said[reference] = { status: "success", amountKobo: 1, currency: "NGN", reference, providerId: "7" };
    await me.post("/v1/plan/settle", { reference });
    await h.post();
    expect(kinds()).toEqual(["welcome"]);
  });
  it("says a pass is ending once, close to the end, and again only after more time was bought", async () => {
    await pay(7);
    await endsIn(30);
    await h.post();
    expect(kinds()).not.toContain("ending");
    await endsIn(23);
    await h.post();
    await h.post();
    expect(kinds().filter((k) => k === "ending").length).toBe(1);
    await pay(30);
    await h.post();
    expect(kinds().filter((k) => k === "ending").length).toBe(1);
    await sql("update passes set ends_at = now() + interval '70 hours' where days = 30");
    await h.post();
    expect(kinds().filter((k) => k === "ending").length).toBe(2);
  });
  it("sends no reminder for a one-day pass, to someone let in for free, or while nothing is sold", async () => {
    await pay(1);
    await h.post();
    await pay(7, "ada@example.com");
    await endsIn(5);
    await h.post();
    expect(kinds()).not.toContain("ending");
    await sql("delete from passes where days = 1");
    await pay(7);
    await endsIn(5);
    await set({ passes: false });
    await h.post();
    expect(kinds()).not.toContain("ending");
  });
  it("never writes to the demo", async () => {
    expect((await h.as(null).post("/v1/auth/demo")).status).toBe(201);
    await sql("update passes set ends_at = now() + interval '5 hours'");
    await h.post();
    expect(dosinex.letters).toEqual([]);
    expect(await states()).toEqual([]);
  });
  it("writes and sends nothing while an admin has emails off", async () => {
    await set({ emails: false });
    await pay(7);
    expect(await states()).toEqual([]);
    expect(dosinex.letters).toEqual([]);
  });
});

describe("when an email does not go out", () => {
  it("never stops a sign-in or a payment, and tries again with the same id", async () => {
    dosinex.letterSays = "nothing";
    const reference = await pay(7);
    expect((await sql("select status from passes where reference = $1", [reference]))[0]).toEqual({ status: "paid" });
    expect(await states()).toMatchObject([{ state: "waiting" }, { state: "waiting" }]);
    const ids = (await sql("select id from letters order by id")).map((r) => r.id);
    dosinex.letterSays = "sent";
    await h.post();
    // Too soon: the first try may still be on its way.
    expect(dosinex.letters).toEqual([]);
    await later(1);
    await h.post();
    expect(dosinex.letters.map((l) => l.id).sort()).toEqual(ids);
  });
  it("stops after most of a day without an answer, and shows it to the admin", async () => {
    dosinex.letterSays = "nothing";
    await h.signIn(EMAIL);
    await h.post();
    await later(21);
    dosinex.letterSays = "sent";
    await h.post();
    expect(dosinex.letters).toEqual([]);
    expect(await states()).toEqual([{ kind: "welcome", state: "failed", why: "unsure" }]);
    expect((await h.admin().get("/v1/admin/counts")).body).toEqual({ waiting: 0, failedEmails: 1 });
    expect((await h.admin().get("/v1/admin/summary")).body.failedEmails).toBe(1);
  });
  it("lets the admin find it and send it again, once, as a new email", async () => {
    dosinex.letterSays = "refused";
    await h.signIn(EMAIL);
    await h.post();
    const list = async (q = "") => (await h.admin().get(`/v1/admin/emails?${q}`)).body;
    const [failed] = (await list("state=failed&search=MEMBER")).items;
    expect(failed).toMatchObject({ kind: "welcome", why: "refused", person: { email: EMAIL, name: "Ada Obi" } });
    dosinex.letterSays = "sent";
    const both = await Promise.all([1, 2].map(() => h.admin().post(`/v1/admin/emails/${failed.id}/again`)));
    expect(both.map((r) => r.status).sort()).toEqual([200, 404]);
    expect(both.find((r) => r.status === 200)!.body).toEqual({ state: "sent" });
    expect(dosinex.letters.length).toBe(1);
    expect(dosinex.letters[0]!.id).not.toBe(failed.id);
    expect(await list("state=sent&kind=welcome")).toMatchObject({ total: 1, items: [{ why: null }] });
    expect((await list("search=%25")).total).toBe(0);
  });
  it("sends only that one, and not while emails are off", async () => {
    dosinex.letterSays = "refused";
    await h.signIn(EMAIL);
    await h.post();
    const [{ id }] = (await sql("select id from letters")) as { id: string }[];
    dosinex.letterSays = "sent";
    await set({ emails: false });
    expect((await h.admin().post(`/v1/admin/emails/${id}/again`)).body.message).toContain("switched off");
    expect(await states()).toMatchObject([{ state: "failed" }]);
    await set({ emails: true });
    await sql("insert into letters (account_id, kind, ref) select id, 'ending', '1' from accounts where email = $1", [
      EMAIL,
    ]);
    expect((await h.admin().post(`/v1/admin/emails/${id}/again`)).body).toEqual({ state: "sent" });
    expect(kinds()).toEqual(["welcome"]);
  });
  it("goes with the account, and only an admin sees the list", async () => {
    const me = await h.signIn(EMAIL);
    await h.post();
    for (const who of [me, h.as(null)]) expect((await who.get("/v1/admin/emails")).status).toBe(401);
    await me.del("/v1/me");
    expect(await states()).toEqual([]);
  });
});
