import type { Plan, SharedHours, ShareLink } from "@dosinex/recall";
import type { RecallSettings } from "@dosinex/recall/admin";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type Caller, type Harness, startApp, StubDosinex } from "../testing/harness.js";

let h: Harness;
let dosinex: StubDosinex;
let tobi: Caller;
let amina: Caller;
let n = 0;
const key = () => `hours-key-${++n}`;
const sql = (text: string, params: unknown[] = []) => h.db.system((q) => q.query(text, params));
const set = async (change: Partial<RecallSettings["features"]>, more: object = {}) => {
  const { settings, version } = (await h.admin().get("/v1/admin/settings")).body;
  const next = { ...settings, ...more, features: { ...settings.features, ...change } };
  expect((await h.admin().put("/v1/admin/settings", { settings: next, version })).status).toBe(200);
};
/** A paid pass, without the checkout. */
const pass = (email: string, days = 30, hours = 40) =>
  sql(
    `insert into passes (account_id, request_key, reference, days, amount_kobo, practices, live_seconds, status, starts_at, ends_at, settled_at)
     select id, $2, $2, $3, 100, 25, $4, 'paid', now(), now() + make_interval(days => $3), now() from accounts where email = $1`,
    [email, `rcl_${key().replaceAll("-", "").padEnd(32, "0")}`, days, hours * 3600],
  );
const view = async (who = tobi) => (await who.get<SharedHours>("/v1/hours")).body;
const plan = async (who: Caller) => (await who.get<Plan>("/v1/plan")).body;
const share = (hours = 10, name = "Amina", who = tobi, over: object = {}) =>
  who.post<ShareLink & { code?: string; message?: string }>("/v1/hours", { key: key(), name, hours, ...over });
const accept = (token: string, who = amina) => who.post("/v1/hours/accept", { token });
const look = async (token: string) => (await h.as(null).post("/v1/hours/look", { token })).body;
/** Shares and joins, and gives back the share's id. */
const joined = async (hours = 10, who = amina, name = "Amina") => {
  const { person, token } = (await share(hours, name)).body;
  expect((await accept(token, who)).status).toBe(200);
  return person.id;
};
const call = async (who: Caller) =>
  (await who.post("/v1/calls", { key: key(), kind: "interview", title: "Engineer", allowed: true })).body;
/** A call that has gone on for this long. `ended`: and is over. */
const talk = async (who: Caller, minutes: number, ended = true) => {
  const { id } = await call(who);
  await sql("update calls set created_at = now() - make_interval(mins => $2) where id = $1", [id, minutes + 1]);
  const said = (await who.post(`/v1/calls/${id}/beat`, { seconds: minutes * 60 })).body;
  if (ended) await who.post(`/v1/calls/${id}/end`, { seconds: minutes * 60, lines: [] });
  return { id, left: said.secondsLeft as number };
};

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  dosinex = new StubDosinex();
  h = await startApp({ dosinex });
  await set({ passes: true });
});
beforeEach(async () => {
  await sql("delete from passes");
  await sql("delete from accounts");
  Object.assign(dosinex, { letters: [], letterSays: "sent" });
  tobi = await h.signIn("tobi@example.com");
  amina = await h.signIn("amina@example.com");
  await sql("update accounts set name = 'Tobi Adeyemi' where email = 'tobi@example.com'");
  await pass("tobi@example.com");
});
afterAll(() => h.close());

describe("sharing hours of a pass", () => {
  it("gives hours by a link that works once, and both sides see the right numbers", async () => {
    const { person, token } = (await share(10)).body;
    expect(person).toMatchObject({ name: "Amina", state: "waiting", seconds: 36_000, usedSeconds: 0 });
    expect(await look(token)).toMatchObject({ state: "open", by: "Tobi", hours: 10 });
    // Held while the link waits, so they cannot be used twice.
    expect((await plan(tobi)).pass).toMatchObject({ liveSeconds: 30 * 3600, liveSecondsLeft: 30 * 3600 });
    expect((await plan(amina)).access).toBe("free");

    expect((await accept(token)).status).toBe(200);
    expect(await look(token)).toEqual({ state: "used" });
    expect((await accept(token)).status).toBe(200);
    expect(await plan(amina)).toMatchObject({ access: "pass", pass: { liveSecondsLeft: 36_000, practices: 0 } });

    expect((await talk(amina, 72)).left).toBe(36_000 - 72 * 60);
    const now = await view();
    expect(now.owner).toMatchObject({ seconds: 40 * 3600, ownSeconds: 0, leftSeconds: 30 * 3600, canGive: 30 });
    expect(now.owner!.people).toMatchObject([{ state: "on", usedSeconds: 4320, busy: false }]);
    // The owner sees hours, and never the calls.
    expect(JSON.stringify(now)).not.toContain("Engineer");
    expect((await view(amina)).from).toMatchObject([
      { by: "Tobi", seconds: 36_000, usedSeconds: 4320, calls: [{ title: "Engineer", seconds: 4320 }] },
    ]);
    // What the friend used takes nothing more from the owner.
    expect((await plan(tobi)).pass!.liveSecondsLeft).toBe(30 * 3600);
  });

  it("keeps only the link's fingerprint, and answers the same link again until it is used", async () => {
    const { person, token } = (await share()).body;
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(JSON.stringify(await sql("select to_jsonb(s) from shared_hours s"))).not.toContain(token);
    expect((await tobi.post(`/v1/hours/${person.id}/link`)).body.token).toBe(token);
    await accept(token);
    expect((await tobi.post(`/v1/hours/${person.id}/link`)).body.code).toBe("USED");
  });

  it("gives one share for a key, and never more than is left, however many presses arrive at once", async () => {
    const k = key();
    const [a, b] = await Promise.all([share(10, "Amina", tobi, { key: k }), share(10, "Amina", tobi, { key: k })]);
    expect(a.body.person.id).toBe(b.body.person.id);
    expect(a.body.token).toBe(b.body.token);
    const all = await Promise.all([20, 20, 20].map((x) => share(x, "Ben")));
    expect(all.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(all.find((r) => r.status === 409)!.body).toMatchObject({
      code: "TOO_MANY",
      message: "You have 10 hours left to give.",
    });
  });

  it("lets one person have a link that two open together", async () => {
    const ben = await h.signIn("friend@example.com");
    const { token } = (await share()).body;
    const all = await Promise.all([accept(token), accept(token, ben)]);
    expect(all.map((r) => r.status).sort()).toEqual([200, 410]);
  });

  it("stops at three people and the owner, and a place is free again when one leaves", async () => {
    const ids = [];
    for (const name of ["Amina", "Ben", "Chi"]) ids.push((await share(2, name)).body.person.id);
    expect((await share(2, "Efe")).body.code).toBe("FULL");
    expect((await view()).owner).toMatchObject({ canGive: 0, places: 3 });
    await tobi.post(`/v1/hours/${ids[0]}/stop`);
    expect((await share(2, "Efe")).status).toBe(201);
  });

  it("gives the hours back when a link is not used in 48 hours, and can make a new one", async () => {
    const { person, token } = (await share(10)).body;
    await sql("update shared_hours set expires_at = now() - interval '1 minute'");
    expect(await look(token)).toEqual({ state: "gone" });
    expect((await accept(token)).status).toBe(410);
    expect((await plan(tobi)).pass!.liveSecondsLeft).toBe(40 * 3600);
    expect((await view()).owner!.people).toMatchObject([{ state: "expired" }]);
    expect((await tobi.post(`/v1/hours/${person.id}/change`, { hours: 5 })).body.code).toBe("EXPIRED");
    const again = (await tobi.post(`/v1/hours/${person.id}/link`)).body;
    expect(again.token).not.toBe(token);
    expect((await accept(token)).status).toBe(410);
    expect((await accept(again.token)).status).toBe(200);
  });

  it("raises and lowers hours, but not below what was used or beyond what is left", async () => {
    const id = await joined(10);
    await talk(amina, 90);
    const change = (hours: unknown) => tobi.post(`/v1/hours/${id}/change`, { hours });
    expect((await change(1)).body).toMatchObject({ code: "ALREADY_USED", message: expect.stringContaining("2 hours") });
    expect((await change(41)).body).toMatchObject({ code: "TOO_MANY", message: expect.stringContaining("40 hours") });
    for (const bad of [0, 1.5, "ten", null]) expect((await change(bad)).status).toBe(400);
    expect((await change(12)).body.owner.people[0].seconds).toBe(12 * 3600);
    expect((await change(2)).body.owner.leftSeconds).toBe(38 * 3600);
    expect((await plan(amina)).pass!.liveSecondsLeft).toBe(1800);
  });

  it("does not take hours from someone who is talking, and returns what is unused after", async () => {
    const id = await joined(10);
    await talk(amina, 60, false);
    expect((await view()).owner!.people[0]!.busy).toBe(true);
    expect((await tobi.post(`/v1/hours/${id}/stop`)).body.code).toBe("BUSY");
    expect((await tobi.post(`/v1/hours/${id}/change`, { hours: 5 })).body.code).toBe("BUSY");
    // More is always welcome.
    expect((await tobi.post(`/v1/hours/${id}/change`, { hours: 11 })).status).toBe(200);
    await sql("update pass_uses set seen_at = now() - interval '2 minutes'");
    const after = (await tobi.post(`/v1/hours/${id}/stop`)).body.owner;
    expect(after).toMatchObject({ leftSeconds: 39 * 3600, pastSeconds: 3600, people: [] });
    expect((await plan(amina)).pass).toBeNull();
    expect((await tobi.post(`/v1/hours/${id}/stop`)).status).toBe(404);
  });

  it("runs out for the friend at their own hours, in words about sharing", async () => {
    await joined(1);
    expect((await talk(amina, 70)).left).toBe(0);
    const said = await amina.post("/v1/calls", { key: key(), kind: "interview", title: "Again", allowed: true });
    expect(said.body).toMatchObject({ code: "NEED_PASS", message: expect.stringContaining("shared with you") });
    // The owner's page never shows more than was given.
    expect((await view()).owner!.people[0]).toMatchObject({ seconds: 3600, usedSeconds: 3600 });
    expect((await plan(tobi)).pass!.liveSecondsLeft).toBe(39 * 3600);
  });

  it("leaves practices with the owner, while the friend keeps the free ones", async () => {
    await joined();
    const practise = () => amina.post("/v1/practices", { key: key(), jobTitle: "Designer", count: 3 });
    expect([(await practise()).status, (await practise()).status]).toEqual([201, 201]);
    expect((await practise()).body.message).toContain("free practices");
    expect((await plan(tobi)).pass).toMatchObject({ practices: 25, practicesLeft: 25 });
    // An admin decides how many are free.
    await set({}, { freePractices: 3 });
    expect((await practise()).status).toBe(201);
    await set({}, { freePractices: 2 });
  });

  it("adds shared hours to a pass of one's own, and uses the one that ends first", async () => {
    await pass("amina@example.com", 7, 1);
    await joined(10);
    expect((await plan(amina)).pass!.liveSecondsLeft).toBe(11 * 3600);
    await talk(amina, 60);
    expect((await view(amina)).from[0]!.usedSeconds).toBe(0);
    await talk(amina, 30);
    expect((await view(amina)).from[0]!.usedSeconds).toBe(1800);
  });

  it("refuses one's own link, a second share from the same person, and someone who needs none", async () => {
    const mine = (await share()).body;
    expect((await accept(mine.token, tobi)).body.code).toBe("OWN");
    await accept(mine.token);
    const second = (await share(5, "Amina again")).body;
    expect((await accept(second.token)).body.code).toBe("ALREADY");
    const tester = await h.signIn("ada@example.com");
    expect((await accept(second.token, tester)).body.code).toBe("FULL_ACCESS");
  });

  it("is only for a running 30-day pass", async () => {
    await pass("amina@example.com", 7, 10);
    expect((await view(amina)).owner).toBeNull();
    expect((await share(1, "Ben", amina)).body.code).toBe("NEED_PASS");
    // Hours received cannot be handed on.
    await joined(5);
    expect((await share(1, "Ben", amina)).body.code).toBe("NEED_PASS");
    await sql("update passes set starts_at = now() - interval '31 days', ends_at = now() - interval '1 day'");
    await sql("update shared_hours set ends_at = now() - interval '1 day'");
    expect((await view()).owner).toBeNull();
    expect((await plan(amina)).pass).toBeNull();
  });

  it("keeps used hours used when the friend closes their account", async () => {
    await joined(10);
    await talk(amina, 60);
    expect((await amina.del("/v1/me")).status).toBe(204);
    expect((await view()).owner).toMatchObject({ leftSeconds: 39 * 3600, pastSeconds: 3600, people: [] });
  });

  it("shows nobody anything that is not theirs", async () => {
    const { person, token } = (await share()).body;
    const ben = await h.signIn("friend@example.com");
    for (const [path, body] of [
      ["link", {}],
      ["email", { email: "x@example.com" }],
      ["change", { hours: 2 }],
      ["stop", {}],
    ] as const) {
      expect((await ben.post(`/v1/hours/${person.id}/${path}`, body)).status, path).toBe(404);
      expect((await h.as(null).post(`/v1/hours/${person.id}/${path}`, body)).status, path).toBe(401);
    }
    expect((await h.as(null).get("/v1/hours")).status).toBe(401);
    expect((await h.as(null).post("/v1/hours/accept", { token })).status).toBe(401);
    expect((await h.as(null, null).post("/v1/hours/look", { token })).status).toBe(401);
    expect(await look("x".repeat(32))).toEqual({ state: "gone" });
    expect(await look("nonsense")).toEqual({ state: "gone" });
    // The database itself hides the rows from everyone else, and the fingerprint from all.
    const [{ id }] = (await sql("select id from accounts where email = 'friend@example.com'")) as [{ id: string }];
    expect(await h.db.as(id, (q) => q.query("select id from shared_hours"))).toEqual([]);
    await expect(h.db.as(id, (q) => q.query("select token_hash from shared_hours"))).rejects.toThrow();
    await expect(h.db.as(id, (q) => q.query("update shared_hours set seconds = 1"))).rejects.toThrow();
  });
  it("checks the name and the hours", async () => {
    for (const [hours, name] of [
      [0, "Amina"],
      [2.5, "Amina"],
      [10, "A"],
      [10, "Win $500 at http://x.co"],
      [10, "x".repeat(61)],
    ] as const)
      expect((await share(hours, name)).status, `${hours} ${name}`).toBe(400);
  });
});

describe("sending the link by email", () => {
  const send = (id: string, email = "Amina.Bello@example.com") => tobi.post(`/v1/hours/${id}/email`, { email });
  it("sends once for each link, to the address typed, and never writes the link down", async () => {
    const { person, token } = (await share()).body;
    expect((await send(person.id)).body).toEqual({ sent: true });
    expect((await send(person.id)).status).toBe(200);
    const invites = () => dosinex.letters.filter((l) => l.kind === "shared");
    await vi.waitFor(() => expect(invites()).toHaveLength(1));
    expect(invites()[0]).toMatchObject({
      to: "amina.bello@example.com",
      kind: "shared",
      name: "Amina",
      by: "Tobi",
      hours: 10,
      token,
    });
    expect(JSON.stringify(await sql("select facts from letters"))).not.toContain(token);
    expect((await send(person.id, "other@example.com")).body.code).toBe("SENT");
    expect((await send(person.id, "not an email")).status).toBe(400);
    const { items } = (await h.admin().get("/v1/admin/emails?kind=shared")).body;
    expect(items).toMatchObject([{ kind: "shared", state: "sent", to: "amina.bello@example.com" }]);
  });
  it("does not send a link that was stopped or used meanwhile", async () => {
    dosinex.letterSays = "nothing";
    const { person } = (await share()).body;
    await send(person.id);
    await tobi.post(`/v1/hours/${person.id}/stop`);
    expect(await sql("select 1 from letters where kind = 'shared' and state = 'waiting'")).toEqual([]);
  });
  it("can be switched off by an admin, while the link itself still works", async () => {
    await set({ shareEmails: false });
    const { person, token } = (await share()).body;
    expect((await view()).owner!.emails).toBe(false);
    expect((await send(person.id)).body.code).toBe("PAUSED");
    expect((await accept(token)).status).toBe(200);
    await set({ shareEmails: true });
  });
  it("sends at most ten a day for one person", async () => {
    const { person } = (await share()).body;
    await sql(
      `insert into letters (account_id, kind, ref, facts, state, done_at)
         select id, 'shared', 'old:' || n, '{"to":"x@example.com"}', 'sent', now() from accounts, generate_series(1, 10) n where email = 'tobi@example.com'`,
    );
    expect((await send(person.id)).status).toBe(429);
  });
});

describe("sharing in the admin dashboard", () => {
  it("lists who shares with whom, finds them by either name, and never shows a call", async () => {
    const id = await joined(10);
    await talk(amina, 60);
    await share(3, "Ben");
    const list = async (q = "") => (await h.admin().get(`/v1/admin/shares?${q}`)).body;
    const all = await list();
    expect(all).toMatchObject({ total: 1, totalPages: 1 });
    expect(all.items[0]).toMatchObject({
      owner: { email: "tobi@example.com" },
      running: true,
      places: 2,
      sharedSeconds: 13 * 3600,
      usedSeconds: 3600,
      people: [
        { name: "Amina", state: "on", guest: { email: "amina@example.com" } },
        { name: "Ben", state: "waiting", guest: null },
      ],
    });
    expect(JSON.stringify(all)).not.toContain("Engineer");
    for (const [q, total] of [
      ["search=amina%40example", 1],
      ["search=Ben", 1],
      ["search=nobody", 0],
      ["state=ended", 0],
      ["state=running&sort=ending", 1],
      ["sort=hours", 1],
    ] as const)
      expect((await list(q)).total, q).toBe(total);
    expect((await tobi.get("/v1/admin/shares")).status).toBe(401);

    // An admin can stop it at once, even during a call.
    await talk(amina, 5, false);
    expect((await h.admin().post(`/v1/admin/shares/${id}/stop`)).body).toEqual({
      owner: "tobi@example.com",
      guest: "Amina",
    });
    expect((await h.admin().post(`/v1/admin/shares/${id}/stop`)).status).toBe(404);
    expect((await list()).items[0].people[0]).toMatchObject({ state: "stopped", seconds: 3900 });
  });
  it("can be paused: nothing new is shared, and what is shared goes on", async () => {
    const id = await joined(5);
    await set({ sharing: false });
    expect((await share()).body.code).toBe("PAUSED");
    // The prices stop saying that it can be shared.
    expect((await plan(amina)).sharing).toBe(false);
    expect((await view()).owner).toMatchObject({ canGive: 0, people: [{ id }] });
    expect((await plan(amina)).pass!.liveSecondsLeft).toBe(5 * 3600);
    expect((await tobi.post(`/v1/hours/${id}/stop`)).status).toBe(200);
    expect((await view()).owner).toBeNull();
    await set({ sharing: true });
    expect((await plan(amina)).sharing).toBe(true);
  });
});
