import { afterAll, beforeAll, expect, it } from "vitest";
import type { Cue, Me, Practice, SessionStart } from "@dosinex/recall";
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
