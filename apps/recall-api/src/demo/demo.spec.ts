import { afterAll, beforeAll, expect, it } from "vitest";
import type { Plan, Call, CallSummary, Cue, Me, Practice, SessionStart, SharedHours, ShareLink } from "@dosinex/recall";
import type { Brain } from "../brain/brain.js";
import { STATE, startApp, StubDosinex, type Caller, type Harness } from "../testing/harness.js";

// Anything the demo sends to the outside would land here and fail the test.
const outside: string[] = [];
const shout = (what: string) => async () => {
  outside.push(what);
  throw new Error(`the demo called ${what}`);
};
const brain = {
  writer: "ai",
  sort: shout("ai"),
  questions: shout("ai"),
  feedback: shout("ai"),
  cues: shout("ai"),
} as unknown as Brain;
let h: Harness;
let demo: Caller;
beforeAll(async () => {
  const dosinex = new StubDosinex();
  dosinex.list = shout("dosinex");
  dosinex.cv = shout("dosinex");
  dosinex.page = shout("dosinex");
  h = await startApp({ brain, dosinex });
  demo = h.as((await h.as(null).post<SessionStart>("/v1/auth/demo")).body.token);
});
afterAll(() => h.close());

it("has past calls whose conversation carries times, with each suggestion after its question", async () => {
  const calls = (await demo.get<{ items: CallSummary[] }>("/v1/calls")).body.items.filter((c) => c.ended);
  expect(calls.length).toBeGreaterThan(1);
  for (const { id } of calls) {
    const c = (await demo.get<Call>(`/v1/calls/${id}`)).body;
    const at = c.talk!.lines.map((l) => l.at ?? -1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at.at(-1)).toBeLessThan(c.seconds);
    expect(c.moments.length).toBeGreaterThan(0);
    const asked = c.talk!.lines.filter((l) => l.who === "them").map((l) => l.at! + 3);
    for (const m of c.moments)
      expect(asked).toContain(Math.round((Date.parse(m.createdAt) - Date.parse(c.createdAt)) / 1000));
  }
});

it("opens in one tap, filled in, with every state to look at", async () => {
  expect((await demo.get<Me>("/v1/me")).body).toMatchObject({ isDemo: true, ai: false });
  const home = (await demo.get("/v1/home")).body;
  expect(home.practices).toBeGreaterThan(1);
  expect(home.attention.length).toBeGreaterThan(0);
  expect(home.storiesWithCues).toBeGreaterThan(0);
  expect(home.practisedAt.length).toBeGreaterThan(2);
  // The practice still open is not a result yet.
  expect(home.parts).toHaveLength(home.practices);
  expect(home.covered.answers).toBeGreaterThan(home.covered.after);
  const counts = (await demo.get("/v1/memory/counts")).body;
  expect(counts.waiting).toBeGreaterThan(1);
  expect(counts.kept).toBeGreaterThan(3);
  const cues = (await demo.get<Cue[]>("/v1/cues")).body;
  expect(cues.length).toBeGreaterThan(2);
  // Every seeded answer sits under its own question.
  const word: Record<string, string> = {
    "Said no to a Friday launch": "Friday",
    "The night payouts ran twice": "payout",
    "Helped a junior engineer find their feet": "teammate",
  };
  for (const c of cues) expect(c.story, c.title).toContain(word[c.title]);
  const list = (await demo.get("/v1/practices")).body.items as Practice[];
  expect(list.filter((p) => p.answeredCount > 0)).toHaveLength(5);
  expect(
    (await demo.get("/v1/memory/items?state=waiting")).body.items.some(
      (i: { checkReason: string | null }) => i.checkReason,
    ),
  ).toBe(true);
  expect((await demo.get("/v1/dosinex/cvs")).body.cvs.length).toBeGreaterThan(2);
});

it("runs the real flows without calling anything outside", async () => {
  const p = (await demo.post<Practice>("/v1/practices", { key: "demo-key-1", jobTitle: "Designer", count: 3 })).body;
  expect(
    (
      await demo.post(`/v1/questions/${p.questions[0]!.id}/answers`, {
        key: "demo-key-2",
        text: "I found the problem and I fixed it in a day.",
        how: "typed",
      })
    ).status,
  ).toBe(201);
  expect((await demo.post("/v1/dosinex/shares", { ids: ["demo-lead"] })).status).toBe(201);
  expect(outside).toEqual([]);
});

it("puts everything back on reset, and only for the demo", async () => {
  await demo.del("/v1/memory");
  expect((await demo.get("/v1/memory/counts")).body.all).toBe(0);
  expect((await demo.post("/v1/demo/reset")).status).toBe(201);
  expect((await demo.get("/v1/memory/counts")).body.kept).toBeGreaterThan(3);
  const ada = await h.signIn("ada@example.com");
  await ada.post("/v1/memory/items", { kind: "skill", title: "Mine" });
  expect((await ada.post("/v1/demo/reset")).status).toBe(404);
  await demo.post("/v1/demo/reset");
  expect((await ada.get("/v1/memory/counts")).body.all).toBe(1);
});

it("cannot be reached through a Dosinex sign-in, and can be switched off", async () => {
  const [row] = await h.db.system((q) => q.query<{ email: string }>("select email from accounts where is_demo"));
  expect((await h.as(null).post("/v1/auth/handoff", { token: h.handoff(row!.email), state: STATE })).status).toBe(401);
  const off = await startApp({ env: { DEMO_ENABLED: "false" } });
  expect((await off.as(null).post("/v1/auth/demo")).status).toBe(404);
  await off.close();
});

it("shares its pass with made-up friends, and never reaches anyone real", async () => {
  const { owner } = (await demo.get<SharedHours>("/v1/hours")).body;
  expect(owner!.people.map((p) => [p.name, p.state, p.usedSeconds])).toEqual([
    ["Amina", "on", 4320],
    ["Grace", "waiting", 0],
  ]);
  const made = await demo.post<ShareLink>("/v1/hours", { key: "demo-share-1", name: "Ada", hours: 1 });
  expect(made.status).toBe(201);
  const { person, token } = made.body;
  expect((await demo.post(`/v1/hours/${person.id}/email`, { email: "someone@example.com" })).body).toEqual({
    sent: true,
  });
  expect(await h.db.system((q) => q.query("select 1 from letters where kind = 'shared'"))).toEqual([]);
  expect((await h.as(null).post("/v1/hours/look", { token })).body).toMatchObject({ state: "open", demo: true });
  // Its hours are made up, so a real person cannot take them. Nor can the demo take real ones.
  const real = await h.signIn("friend@example.com");
  expect((await real.post("/v1/hours/accept", { token })).body.code).toBe("DEMO");
  expect((await h.admin().get("/v1/admin/shares")).body.total).toBe(0);
  // Starting again clears the friends too.
  const friends = async () =>
    (await h.db.system((q) => q.query("select 1 from accounts where is_demo and name = 'Amina'"))).length;
  const before = await friends();
  await demo.post("/v1/demo/reset");
  expect(await friends()).toBe(before);
  expect((await demo.get<SharedHours>("/v1/hours")).body.owner!.people).toHaveLength(2);
  // Some free screenshots are used already, so the count has something to show.
  expect((await demo.get<Plan>("/v1/plan")).body.pass!.screenshots).toEqual({ left: 18, of: 30, minutes: 3 });
});
