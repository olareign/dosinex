import type { Plan } from "@dosinex/recall";
import type { RecallSettings } from "@dosinex/recall/admin";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Brain } from "../brain/brain.js";
import { RulesBrain } from "../brain/rules-brain.js";
import { type Harness, SECRETS, startApp } from "../testing/harness.js";

type Caller = Awaited<ReturnType<Harness["signIn"]>>;

/** Answers every screenshot, except when told that it saw nothing. */
let sees = true;
class Seeing extends RulesBrain {
  override async help(ask: Parameters<Brain["help"]>[0]): ReturnType<Brain["help"]> {
    if (!ask.picture) return super.help(ask);
    if (!sees) return null;
    return { question: "An exercise", item: null, basis: "screen", points: [], say: "Use a map.", code: null };
  }
}

const HOUR = 3600;
let h: Harness;
let ada: Caller;
let bea: Caller;
let n = 0;
const key = () => `shot-key-${++n}`;
const sql = (text: string, params: unknown[] = []) => h.db.system((q) => q.query(text, params));
const set = async (change: (s: RecallSettings) => void) => {
  const now = (await h.admin().get("/v1/admin/settings")).body;
  change(now.settings);
  expect((await h.admin().put("/v1/admin/settings", now)).status).toBe(200);
};
const id = async (email: string) => (await sql("select id from accounts where email = $1", [email]))[0]!.id as string;
/** A running pass. `free` null is one from before screenshots were counted. */
const pass = async (email: string, free: number | null, hours = 3, days = 7) =>
  (
    await sql(
      `insert into passes (account_id, request_key, reference, days, amount_kobo, practices, live_seconds, screenshots, status, starts_at, ends_at, settled_at)
       values ($1, $2, $2, $3, 100, 3, $4, $5, 'paid', now() - interval '1 day', now() + make_interval(days => $3), now()) returning id`,
      [await id(email), key(), days, hours * HOUR, free],
    )
  )[0]!.id as string;
const plan = async (who = ada) => (await who.get<Plan>("/v1/plan")).body.pass!;
const call = async (who = ada) => {
  const r = await who.post("/v1/calls", { key: key(), kind: "interview", title: "Engineer", allowed: true });
  expect(r.status).toBe(201);
  return r.body.id as string;
};
/** Helps the call with something, and says why when it was refused. */
const help = async (on: string, who: Caller, body: object): Promise<string | null> => {
  const res = await fetch(`${h.base}/v1/calls/${on}/help`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-recall-web": SECRETS.web, Authorization: `Bearer ${who.token}` },
    body: JSON.stringify({ key: key(), ...body }),
  });
  return /NEED_PASS|NOTHING_SEEN|NO_SIGHT/.exec(await res.text())?.[0] ?? null;
};
const shot = (on: string, who = ada, k = key()) =>
  help(on, who, { key: k, picture: { type: "image/jpeg", data: `/9j/${"A".repeat(400)}` } });

beforeAll(async () => {
  h = await startApp({ brain: new Seeing() });
  await set((s) => {
    s.features.passes = true;
  });
});
beforeEach(async () => {
  sees = true;
  await sql("delete from passes");
  await sql("delete from accounts");
  ada = await h.signIn("paid-ada@example.com");
  bea = await h.signIn("paid-bea@example.com");
});
afterAll(() => h.close());

describe("screenshots in a pass", () => {
  it("are free at first, then take three minutes each, also while nothing is listened to", async () => {
    await pass("paid-ada@example.com", 2);
    const on = await call();
    expect((await plan()).screenshots).toEqual({ left: 2, of: 2, minutes: 3 });
    await shot(on);
    await shot(on);
    expect(await plan()).toMatchObject({ screenshots: { left: 0 }, liveSecondsLeft: 3 * HOUR });
    await shot(on);
    expect(await plan()).toMatchObject({ screenshots: { left: 0 }, liveSecondsLeft: 3 * HOUR - 180 });
    // It comes on top of the time listened.
    await sql("update calls set created_at = created_at - interval '20 minutes'");
    await ada.post(`/v1/calls/${on}/beat`, { seconds: 600 });
    expect((await plan()).liveSecondsLeft).toBe(3 * HOUR - 780);
  });

  it("are counted once for one press, however often it is sent", async () => {
    await pass("paid-ada@example.com", 0);
    const on = await call();
    const k = key();
    await Promise.all([shot(on, ada, k), shot(on, ada, k)]);
    await shot(on, ada, k);
    expect((await plan()).liveSecondsLeft).toBe(3 * HOUR - 180);
  });

  it("never give the last free one twice when two arrive together", async () => {
    await pass("paid-ada@example.com", 1);
    const on = await call();
    await Promise.all([shot(on), shot(on)]);
    expect(await plan()).toMatchObject({ screenshots: { left: 0 }, liveSecondsLeft: 3 * HOUR - 180 });
  });

  it("cost nothing when they could not be answered, and typed questions are never counted as one", async () => {
    await pass("paid-ada@example.com", 1);
    const on = await call();
    sees = false;
    await shot(on);
    await help(on, ada, { asked: true, lines: [{ who: "them", text: "Who are you?" }] });
    expect(await plan()).toMatchObject({ screenshots: { left: 1 }, liveSecondsLeft: 3 * HOUR });
  });

  it("take what is left and never more, and then the call stops helping", async () => {
    await pass("paid-ada@example.com", 0);
    const on = await call();
    await sql("update passes set live_seconds = 100");
    await shot(on);
    expect((await plan()).liveSecondsLeft).toBe(0);
    const [u] = await sql("select extra_seconds from pass_uses");
    expect(u!.extra_seconds).toBe(100);
    expect(await shot(on)).toBe("NEED_PASS");
  });

  it("are not counted on a pass from before, which keeps what it was sold with", async () => {
    await pass("paid-ada@example.com", null);
    const on = await call();
    for (let i = 0; i < 3; i++) await shot(on);
    expect(await plan()).toMatchObject({ screenshots: null, liveSecondsLeft: 3 * HOUR });
  });

  it("use up a second pass before any time is taken", async () => {
    await pass("paid-ada@example.com", 1);
    await pass("paid-ada@example.com", 1, 3, 30);
    const on = await call();
    await shot(on);
    await shot(on);
    expect(await plan()).toMatchObject({ screenshots: { left: 0, of: 2 }, liveSecondsLeft: 6 * HOUR });
    await shot(on);
    expect((await plan()).liveSecondsLeft).toBe(6 * HOUR - 180);
  });

  it("are one pot for everyone on a shared pass, and the minutes come from the hours of whoever took it", async () => {
    await pass("paid-ada@example.com", 2, 38, 30);
    const { token } = (await ada.post("/v1/hours", { key: key(), name: "Bea", hours: 2 })).body;
    expect((await bea.post("/v1/hours/accept", { token })).status).toBe(200);
    const [hers, mine] = [await call(bea), await call(ada)];
    await shot(hers, bea);
    expect((await plan(ada)).screenshots).toMatchObject({ left: 1, of: 2 });
    expect((await plan(bea)).screenshots).toMatchObject({ left: 1, of: 2 });
    await shot(mine);
    await shot(hers, bea);
    expect((await plan(bea)).liveSecondsLeft).toBe(2 * HOUR - 180);
    expect((await plan(ada)).liveSecondsLeft).toBe(36 * HOUR);
  });

  it("say nothing of somebody else's pass", async () => {
    await pass("paid-ada@example.com", 5);
    const on = await call();
    const other = await id("paid-bea@example.com");
    expect(await h.db.as(other, (q) => q.query("select * from my_screenshots($1)", [on]))).toEqual([]);
    expect(await h.db.as(other, (q) => q.query("select take_screenshot($1) as free", [on]))).toEqual([{ free: false }]);
    expect((await plan()).screenshots).toMatchObject({ left: 5 });
  });

  it("follow the admin's numbers, and a pass keeps the number it began with", async () => {
    await set((s) => {
      s.screenshotMinutes = 5;
      s.passes[0].freeScreenshots = 4;
    });
    const gift = { key: key(), days: 1, lasts: 1, liveHours: 3, practices: 1, note: "" };
    const person = (await h.admin().get("/v1/admin/people?search=paid-ada")).body.items[0];
    expect((await h.admin().post(`/v1/admin/people/${person.id}/passes`, gift)).status).toBeLessThan(300);
    await set((s) => {
      s.passes[0].freeScreenshots = 0;
    });
    expect((await plan()).screenshots).toEqual({ left: 4, of: 4, minutes: 5 });
    await sql("update passes set screenshots_used = 4");
    await shot(await call());
    expect((await plan()).liveSecondsLeft).toBe(3 * HOUR - 300);
    await set((s) => {
      s.screenshotMinutes = 3;
    });
  });
});
