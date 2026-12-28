import { DEFAULT_RECALL_SETTINGS as SHIPPED, type RecallSettings } from "@dosinex/recall/admin";
import { signToken } from "@dosinex/recall/tokens";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../auth/auth.js";
import type { Brain } from "../brain/brain.js";
import { ClaudeBrain } from "../brain/claude-brain.js";
import { RulesBrain } from "../brain/rules-brain.js";
import { writes } from "../testing/claude.js";
import type { Meter } from "../brain/cost.js";
import { type Caller, type Harness, HISTORY, SECRETS, STATE, startApp, StubDosinex } from "../testing/harness.js";

/** Stands in for Claude: thinks like the rules, and reports the tokens a real call would. */
class PaidBrain extends RulesBrain {
  override readonly writer = "ai" as never;
  readonly model = "claude-sonnet-5-6";
  metered(meter: Meter): Brain {
    const used = { input: 100_000, output: 10_000 }; // $0.30 a call
    const by = { model: this.model };
    const paid = new PaidBrain();
    paid.questions = async (i) => (await meter("questions", used, by), new RulesBrain().questions(i));
    paid.feedback = async (i) => (await meter("feedback", used, by), new RulesBrain().feedback(i));
    paid.cues = async (t, x) => (await meter("cues", used, by), new RulesBrain().cues(t, x));
    paid.sort = async (t, a) => (await meter("sort", used, by), new RulesBrain().sort(t, a));
    return paid;
  }
}

let h: Harness;
let admin: Caller;
beforeAll(async () => {
  h = await startApp({ brain: new PaidBrain(), dosinex: new StubDosinex() });
  admin = h.admin();
});
afterEach(async () => {
  await h.db.system(async (q) => {
    for (const t of ["app_installs", "ai_days", "settings", "people", "accounts"]) await q.query(`delete from ${t}`);
  });
  await h.app.get(AuthService).onApplicationBootstrap();
});
afterAll(() => h.close());

const ID = "00000000-0000-4000-8000-000000000000";
const job = (key: string) => ({ key: `practice-${key}`, jobTitle: "Product designer", count: 3 });
const save = async (change: Partial<RecallSettings>) => {
  const { body } = await admin.get("/v1/admin/settings");
  return admin.put("/v1/admin/settings", { settings: { ...body.settings, ...change }, version: body.version });
};
const find = async (email: string) =>
  (await admin.get(`/v1/admin/people?search=${encodeURIComponent(email)}`)).body.items[0];
const refused = (email: string) => h.as(null).post("/v1/auth/handoff", { token: h.handoff(email), state: STATE });
const feedbackTo = async (me: Caller, practice: any, key = "answer-one-key") =>
  me.post(`/v1/questions/${practice.questions[0].id}/answers`, {
    key,
    text: "The payout job ran twice, so I stopped the queue and added a key to every payout. It never came back.",
    how: "typed",
  });

describe("who may ask", () => {
  const paths: ["get" | "post" | "put", string][] = [
    ["get", "/v1/admin/summary"],
    ["get", "/v1/admin/people"],
    ["post", "/v1/admin/people"],
    ["get", `/v1/admin/people/${ID}`],
    ["post", `/v1/admin/people/${ID}/access`],
    ["post", `/v1/admin/people/${ID}/sign-out`],
    ["post", `/v1/admin/people/${ID}/refill`],
    ["post", "/v1/admin/answers/try"],
    ["get", "/v1/admin/settings"],
    ["put", "/v1/admin/settings"],
  ];
  it("answers only a fresh token Dosinex signed for this", async () => {
    const ada = await h.signIn("ada@example.com");
    const wrong = [
      h.as(null),
      h.as(null, null),
      ada,
      h.admin({ secret: "z".repeat(40) }),
      h.admin({ now: new Date(Date.now() - 120_000) }),
      h.admin({ aud: "recall-handoff" }),
      h.admin({ aud: "dosinex-recall" }),
    ];
    for (const [method, path] of paths)
      for (const who of wrong) expect((await who[method](path)).status, `${method} ${path}`).toBe(401);
  });
  it("does not let an admin token open anyone's memory", async () => {
    const token = signToken({ aud: "dosinex-admin", sub: "ada@example.com", secret: SECRETS.shared });
    expect((await h.as(token).get("/v1/memory/items")).status).toBe(401);
  });
  it("answers 404 for a person who does not exist or an id that is not one", async () => {
    for (const id of [ID, "nonsense"]) {
      expect((await admin.get(`/v1/admin/people/${id}`)).status).toBe(404);
      expect((await admin.post(`/v1/admin/people/${id}/refill`)).status).toBe(404);
      expect((await admin.post(`/v1/admin/people/${id}/access`, { to: "removed" })).status).toBe(404);
    }
  });
});

describe("access", () => {
  it("lets anyone in, shuts out a person an admin removed, and lets them back with everything kept", async () => {
    const inside = await h.signIn("cleo@example.com");
    await inside.post("/v1/memory/items", { kind: "skill", title: "Figma" });
    const cleo = await find("cleo@example.com");
    expect(cleo).toMatchObject({ status: "member", name: "Ada Obi" });

    await admin.post(`/v1/admin/people/${cleo.id}/access`, { to: "removed" });
    expect((await inside.get("/v1/me")).status).toBe(401);
    expect(await refused("cleo@example.com")).toMatchObject({ status: 403, body: { code: "NOT_OPEN" } });
    expect(await find("cleo@example.com")).toMatchObject({ status: "removed" });

    await admin.post(`/v1/admin/people/${cleo.id}/access`, { to: "free" });
    const back = await h.signIn("cleo@example.com");
    expect((await back.get("/v1/memory/items")).body.total).toBe(1);
    expect((await admin.post(`/v1/admin/people/${cleo.id}/access`, { to: "dismissed" })).status).toBe(400);
  });

  it("invites by email, once however often it is pressed, and says what is wrong with a bad one", async () => {
    const many = await Promise.all([1, 2, 3].map(() => admin.post("/v1/admin/people", { email: " New@Example.com " })));
    expect(new Set(many.map((r) => r.body.id)).size).toBe(1);
    expect(many[0]!.body).toMatchObject({ email: "new@example.com", status: "free", joined: false });
    expect((await h.signIn("new@example.com")).token).toBeTruthy();
    expect((await admin.post("/v1/admin/people", { email: "nope" })).body.fields.email).toMatch(/full email/);
  });

  it("signs a person out everywhere, and they can come back", async () => {
    const [one, two] = [await h.signIn("ada@example.com"), await h.signIn("ada@example.com")];
    const { id } = await find("ada@example.com");
    expect((await admin.post(`/v1/admin/people/${id}/sign-out`)).body).toEqual({ ended: 2 });
    expect([(await one.get("/v1/me")).status, (await two.get("/v1/me")).status]).toEqual([401, 401]);
    expect((await h.signIn("ada@example.com")).token).toBeTruthy();
  });

  it("forgets the name of a person who closes their account, and keeps only the invitation", async () => {
    const [ada, dan] = [await h.signIn("ada@example.com"), await h.signIn("dan@example.com")];
    await ada.del("/v1/me");
    await dan.del("/v1/me");
    expect(await find("ada@example.com")).toMatchObject({ status: "free", name: "", lastSeenAt: null });
    expect(await find("dan@example.com")).toBeUndefined();
  });
});

describe("the list", () => {
  it("searches, filters, pages, and never shows demo visitors", async () => {
    await h.as(null).post("/v1/auth/demo");
    for (const n of [1, 2, 3]) await admin.post("/v1/admin/people", { email: `p${n}@example.com` });
    const all = (await admin.get("/v1/admin/people?pageSize=2&page=2")).body;
    expect(all).toMatchObject({ total: 5, totalPages: 3, page: 2 });
    expect(all.items).toHaveLength(2);
    expect((await admin.get("/v1/admin/people?search=p2@")).body.total).toBe(1);
    expect((await admin.get("/v1/admin/people?search=%25")).body.total).toBe(0);
    expect((await admin.get("/v1/admin/people?status=removed")).body.total).toBe(0);
    expect((await admin.get("/v1/admin/people?status=nonsense&page=-4")).body.total).toBe(5);
  });
});

describe("limits and switches", () => {
  it("applies a new daily limit at once, and gives today's amount back", async () => {
    await save({ limits: { ...SHIPPED.limits, practice: 1 } });
    const ada = await h.signIn("ada@example.com");
    expect((await ada.post("/v1/practices", job("one"))).status).toBe(201);
    expect((await ada.post("/v1/practices", job("two"))).body.code).toBe("DAILY_LIMIT");
    const { id } = await find("ada@example.com");
    expect((await admin.get(`/v1/admin/people/${id}`)).body).toMatchObject({
      usedToday: { practice: 1 },
      limits: { practice: 1 },
      practicesThisWeek: 1,
    });
    expect((await admin.post(`/v1/admin/people/${id}/refill`)).body.usedToday.practice).toBe(0);
    expect((await ada.post("/v1/practices", job("two"))).status).toBe(201);
  });

  it("pauses practice, cue cards and CVs, and keeps what is already there", async () => {
    const ada = await h.signIn("ada@example.com");
    const practice = (await ada.post("/v1/practices", job("one"))).body;
    const answered = (await feedbackTo(ada, practice)).body;
    const item = (await ada.post("/v1/memory/items", { kind: "story", title: "Payouts", body: "They ran twice." }))
      .body;
    await save({
      features: { ...SHIPPED.features, practice: false, live: true, cues: false, cvs: false, speaking: false },
    });

    expect((await ada.get("/v1/me")).body.features).toEqual({
      install: true,
      welcome: true,
      callCvs: true,
      practice: false,
      live: true,
      recorder: true,
      backdrops: true,
      screenshots: true,
      cues: false,
      cvs: false,
      speaking: false,
      desktop: false,
      hiddenCard: true,
      connect: false,
    });
    expect((await ada.post("/v1/practices", job("two"))).body.code).toBe("PAUSED");
    expect((await ada.get(`/v1/practices/${practice.id}`)).status).toBe(200);
    expect((await ada.post("/v1/cues", { itemId: item.id })).body.code).toBe("PAUSED");
    expect((await ada.get("/v1/dosinex/cvs")).body.code).toBe("PAUSED");
    expect((await ada.post("/v1/dosinex/shares", { ids: ["main"] })).body.code).toBe("PAUSED");
    // An answer can still be saved. It just gets no cards.
    const saved = await ada.post(`/v1/answers/${answered.questions[0].answers[0].id}/save`);
    expect(saved.status).toBe(201);
    expect((await ada.get("/v1/cues")).body).toEqual([]);
  });

  it("closes the demo to new visitors, and the front page can tell", async () => {
    expect((await h.as(null).get("/v1/open")).body).toEqual({
      demo: true,
      connect: false,
      desktop: false,
      passes: SHIPPED.passes.filter((p) => p.onSale),
      selling: false,
      sharing: SHIPPED.features.sharing,
      install: true,
      freePractices: SHIPPED.freePractices,
      freeVideo: SHIPPED.freeVideo,
    });
    await save({
      features: { ...SHIPPED.features, demo: false, practice: false },
      limits: { ...SHIPPED.limits, practice: 1 },
    });
    expect((await h.as(null).get("/v1/open")).body).toEqual({
      demo: false,
      connect: false,
      desktop: false,
      passes: SHIPPED.passes.filter((p) => p.onSale),
      selling: false,
      sharing: SHIPPED.features.sharing,
      install: true,
      freePractices: SHIPPED.freePractices,
      freeVideo: SHIPPED.freeVideo,
    });
    expect((await h.as(null).post("/v1/auth/demo")).status).toBe(404);
    // Open again with practice paused: the demo still shows the whole product.
    await save({ features: { ...SHIPPED.features, practice: false } });
    expect((await h.as(null).post("/v1/auth/demo")).status).toBe(201);
  });

  it("lets only one of two admins save, and refuses numbers that make no sense", async () => {
    const { body } = await admin.get("/v1/admin/settings");
    expect(body).toEqual({ settings: SHIPPED, version: 0 });
    for (const version of [0, 1]) {
      const both = await Promise.all(
        [30, 40].map((sort) =>
          admin.put("/v1/admin/settings", { settings: { ...SHIPPED, limits: { ...SHIPPED.limits, sort } }, version }),
        ),
      );
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    }
    for (const bad of [
      { passes: SHIPPED.passes.map((p) => ({ ...p, onSale: false })) },
      { passes: SHIPPED.passes.map((p) => ({ ...p, liveHours: 0 })) },
      { monthlyCapCents: 0 },
      { nairaPerDollar: 1.5 },
      { nairaPerDollar: 0 },
    ])
      expect((await save(bad as never)).status).toBe(400);
  });
});

describe("what Claude costs", () => {
  it("adds up by task, person and day, and stops asking Claude when the month's money is used", async () => {
    const ada = await h.signIn("ada@example.com");
    const practice = (await ada.post("/v1/practices", job("one"))).body;
    expect(practice.writtenBy).toBe("ai");
    await feedbackTo(ada, practice);
    await ada.post("/v1/memory/imports/paste", { text: HISTORY, source: "Claude" });
    await h.drain();

    const s = (await admin.get("/v1/admin/summary?days=7")).body;
    expect(s.cost.byTask).toEqual({
      questions: 300_000,
      help: 0,
      remarks: 0,
      feedback: 300_000,
      sort: 300_000,
      cues: 0,
    });
    expect(s.cost.byDay).toEqual([0, 0, 0, 0, 0, 0, 900_000]);
    expect(s.answers.byDay.at(-1)).toBe(1);
    expect(s).toMatchObject({
      activePeople: 1,
      practices: { total: 1, before: 0 },
      month: { cost: 900_000, cap: 20_000_000 },
      highestCost: [{ email: "ada@example.com", cost: 900_000 }],
      claude: { state: "on" },
    });

    await save({ monthlyCapCents: 100 });
    // One more fits under $1.00, and the next does not.
    expect((await ada.post("/v1/practices", job("two"))).body.writtenBy).toBe("ai");
    expect((await ada.post("/v1/practices", job("three"))).body.writtenBy).toBe("rules");
    expect((await ada.get("/v1/me")).body.ai).toBe(false);
    expect((await admin.get("/v1/admin/summary")).body.claude.state).toBe("limit");
  });

  it("uses the built-in questions when Claude is switched off", async () => {
    await save({ features: { ...SHIPPED.features, claude: false } });
    const ada = await h.signIn("ada@example.com");
    expect((await ada.post("/v1/practices", job("one"))).body.writtenBy).toBe("rules");
    const s = (await admin.get("/v1/admin/summary")).body;
    expect([s.claude.state, s.month.cost]).toEqual(["off", 0]);
  });

  it("keeps last month out of this month's limit, and the cost of a closed account in the total", async () => {
    const ada = await h.signIn("ada@example.com");
    await ada.post("/v1/practices", job("one"));
    await h.db.system((q) =>
      q.query(
        "insert into ai_days (day, task, cost_micros) values ((date_trunc('month', now() at time zone 'utc') - interval '1 day')::date, 'cues', 50000000)",
      ),
    );
    await ada.del("/v1/me");
    const s = (await admin.get("/v1/admin/summary")).body;
    expect(s.month.cost).toBe(300_000);
    expect(s.highestCost).toEqual([]);
  });

  it("sends the dashboard nothing a person wrote", async () => {
    const ada = await h.signIn("ada@example.com");
    const secret = "Zanzibar rollout";
    await ada.post("/v1/memory/items", { kind: "story", title: secret, body: secret });
    await ada.post("/v1/practices", { ...job("one"), company: secret, jobText: secret });
    const { id } = await find("ada@example.com");
    for (const path of ["summary", "people", `people/${id}`])
      expect(JSON.stringify((await admin.get(`/v1/admin/${path}`)).body)).not.toContain("Zanzibar");
  });
});

describe("people with the app", () => {
  const phone = { id: "7c1f1a58-53a0-4b3e-9f55-0f5a3f0a1c11", device: "iphone" };
  it("counts each device once, and tells only the dashboard", async () => {
    const web = h.as(null);
    const said = await Promise.all(
      [phone, phone, { ...phone, id: ID.replace(/0$/, "1"), device: "android" }].map((d) =>
        web.post("/v1/open/app", d),
      ),
    );
    expect(said.map((r) => r.status)).toEqual([204, 204, 204]);
    await h.db.system((q) =>
      q.query("update app_installs set created_at = now() - interval '8 days' where device = 'android'"),
    );
    expect((await admin.get("/v1/admin/summary")).body.installs).toEqual({
      iphone: 1,
      android: 1,
      computer: 0,
      week: 1,
    });
  });
  it("takes nothing but a random id and a kind of device, and only from Recall's own web app", async () => {
    for (const bad of [{}, { ...phone, id: "ada" }, { ...phone, device: "fridge" }])
      expect((await h.as(null).post("/v1/open/app", bad)).status).toBe(400);
    const outside = await h.as(null, null).post("/v1/open/app", phone);
    expect(outside.status).toBe(401);
  });
  it("lets an admin switch the invitation off", async () => {
    const ada = await h.signIn("ada@example.com");
    expect((await ada.get("/v1/me")).body.features.install).toBe(true);
    await save({ features: { ...SHIPPED.features, install: false, welcome: false } });
    expect((await ada.get("/v1/me")).body.features).toMatchObject({ install: false, welcome: false });
  });
});

describe("trying an AI for live answers", () => {
  const GOOD = "Q: Why?\nFROM: none\nI'd lock the seat first.\n- Then I **write the booking** in the same step.";
  const trial = { choice: "expert", question: "How would you stop a double booking?" };
  const start = async (...texts: Parameters<typeof writes>) => {
    const { client, stream } = writes(...texts);
    const app = await startApp({ brain: new ClaudeBrain("claude-sonnet-5-6", client), dosinex: new StubDosinex() });
    return { app, stream, ask: (body: unknown) => app.admin().post("/v1/admin/answers/try", body) };
  };
  it("asks the AI of that choice, and counts what it cost", async () => {
    const { app, stream, ask } = await start(GOOD);
    const { status, body } = await ask(trial);
    expect(status).toBe(200);
    expect(body).toMatchObject({ model: "Opus 5.6", costMicros: 340 });
    expect(body.say).toContain("\n- Then I **write the booking**");
    expect(stream.mock.calls[0]![0].model).toBe("claude-opus-5-6");
    const [spent] = await app.db.system((q) =>
      q.query<{ n: number }>("select sum(cost_micros)::int as n from ai_days"),
    );
    expect(spent!.n).toBe(340);
    expect((await ask({ ...trial, question: "Why?" })).status).toBe(400);
    expect((await ask({ ...trial, choice: "other" })).status).toBe(400);
    expect((await app.as(null).post("/v1/admin/answers/try", trial)).status).toBe(401);
    await app.close();
  });
  it("never lets another AI answer in its place", async () => {
    const { app, stream, ask } = await start(new Error("busy"));
    expect((await ask(trial)).status).toBe(422);
    expect(stream.mock.calls.every(([sent]) => sent.model === "claude-opus-5-6")).toBe(true);
    await app.close();
  });
  it("says so when Claude is switched off", async () => {
    const { body: now } = await admin.get("/v1/admin/settings");
    await save({ features: { ...now.settings.features, claude: false } });
    const { status, body } = await admin.post("/v1/admin/answers/try", trial);
    expect([status, body.code]).toEqual([409, "AI_OFF"]);
  });
});
