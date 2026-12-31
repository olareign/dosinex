import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DID, type Item, type Page, type Practice } from "@dosinex/recall";
import { RulesBrain } from "../brain/rules-brain.js";
import { HISTORY, startApp, type Caller, type Harness } from "../testing/harness.js";

let h: Harness;
let ada: Caller;
let ben: Caller;
const brain = new RulesBrain();
beforeAll(async () => {
  h = await startApp({ brain });
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
});
afterAll(() => h.close());
let n = 0;
const key = () => `key-${++n}-${"x".repeat(8)}`;
const JOB = {
  jobTitle: "Backend engineer",
  company: "Harbour Pay",
  jobText: "You will work with PostgreSQL and Kafka, take part in on-call, and explain problems clearly.",
};
const start = (who: Caller, over = {}) =>
  who.post<Practice>("/v1/practices", { key: key(), ...JOB, count: 5, ...over });
const GOOD =
  "Last year our payout job ran twice after a restart, so some sellers were paid two times. I stopped the queue first, so nothing else could go out. Then I found that a payout had no key of its own and I added one. It has not happened again since, and I learned to test restarts on purpose.";

beforeEach(async () => {
  await h.db.system((q) => q.query("delete from practices; "));
  await h.db.system((q) => q.query("delete from usage_days"));
  await ada.del("/v1/memory");
  await ada.post("/v1/memory/imports/paste", { text: HISTORY });
  await h.drain();
});
const waiting = async () => (await ada.get<Page<Item>>("/v1/memory/items?pageSize=50")).body.items;
const keepAll = async () => {
  for (const i of await waiting()) await ada.post(`/v1/memory/items/${i.id}/state`, { state: "kept" });
};

describe("setting up a practice", () => {
  it("asks about kept items only, never ones still waiting (RCL-1)", async () => {
    const before = (await start(ada)).body;
    expect(before.questions).toHaveLength(5);
    expect(before.questions.every((q) => q.item === null)).toBe(true);
    expect(JSON.stringify(before)).not.toMatch(/payouts ran twice|Kudi/);
    await keepAll();
    const after = (await start(ada)).body;
    expect(after.questions.some((q) => q.item?.title === "The night payouts ran twice")).toBe(true);
  });
  it("labels a question outside the person's memory and suggests an approach (RCL-10)", async () => {
    await keepAll();
    const { questions } = (await start(ada, { count: 8 })).body;
    const outside = questions.filter((q) => q.item === null);
    expect(outside.length).toBeGreaterThan(0);
    expect(outside.every((q) => q.approach.length >= 2)).toBe(true);
    // Words to say, not advice, and nothing the person did.
    expect(outside.every((q) => q.say.length > 80 && !/say (honestly|plainly)/i.test(q.say + q.approach))).toBe(true);
    expect(outside.some((q) => DID.test(q.say))).toBe(false);
    // It answers. It never opens with what the person has not done.
    expect(outside.some((q) => /have not|haven.t|never done|new to me|make up/i.test(q.say))).toBe(false);
    // A question about something they kept comes with their own words.
    const own = questions.find((q) => q.item?.title === "The night payouts ran twice")!;
    expect(own.approach).toEqual([]);
    expect(own.say).toContain("queue");
    expect(new Set(questions.map((q) => q.text)).size).toBe(8);
  });
  it("hands the speech engine the words to listen for", async () => {
    await keepAll();
    const { hints } = (await start(ada)).body;
    expect(hints).toEqual(expect.arrayContaining(["Harbour Pay", "Kudi Pay", "PostgreSQL"]));
    expect(hints.every((w) => !w.includes(","))).toBe(true);
  });
  it("makes one practice when the button is pressed twice", async () => {
    const same = { key: key(), ...JOB, count: 3 };
    const both = await Promise.all([1, 2].map(() => ada.post<Practice>("/v1/practices", same)));
    expect(both[0]!.body.id).toBe(both[1]!.body.id);
    expect((await ada.get("/v1/practices")).body.total).toBe(1);
  });
  it("still works when the AI is down", async () => {
    const broken = await startApp({
      brain: Object.assign(new RulesBrain(), {
        writer: "ai" as const,
        questions: async () => {
          throw new Error("down");
        },
        feedback: async () => {
          throw new Error("down");
        },
      }),
    });
    const who = await broken.signIn("ada@example.com");
    const p = (await start(who)).body;
    expect(p).toMatchObject({ writtenBy: "rules" });
    const a = await who.post(`/v1/questions/${p.questions[0]!.id}/answers`, { key: key(), text: GOOD, how: "typed" });
    expect(a.body.questions[0].answers[0]).toMatchObject({ feedbackBy: "rules" });
    await broken.close();
  });
  it("keeps practices private", async () => {
    const { body } = await start(ada);
    expect((await ben.get(`/v1/practices/${body.id}`)).status).toBe(404);
    expect((await ben.post(`/v1/practices/${body.id}/finish`)).status).toBe(404);
    expect(
      (await ben.post(`/v1/questions/${body.questions[0]!.id}/answers`, { key: key(), text: GOOD, how: "typed" }))
        .status,
    ).toBe(404);
    expect((await ben.get("/v1/practices")).body.total).toBe(0);
  });
});

describe("answering", () => {
  const answer = async (p: Practice, text = GOOD, over = {}) =>
    ada.post<Practice>(`/v1/questions/${p.questions[0]!.id}/answers`, {
      key: key(),
      text,
      seconds: 48,
      how: "spoken",
      ...over,
    });

  it("gives feedback that quotes the answer and invents nothing", async () => {
    await keepAll();
    const p = (await start(ada, { focus: "stories" })).body;
    const [a] = (await answer(p)).body.questions[0]!.answers;
    expect(a?.feedback?.covered).toEqual(["problem", "did", "result", "after"]);
    for (const s of a!.feedback!.strongest) expect(GOOD).toContain(s);
    const weak = (await answer(p, "We had a problem with payments one time and the team fixed it and it was fine."))
      .body.questions[0]!.answers[1]!;
    expect(weak.feedback?.covered).not.toContain("did");
    expect(weak.feedback?.change.title).toMatch(/you/i);
    expect(weak.feedback?.leftOut.length).toBeGreaterThan(0);
  });
  it("keeps to the set questions when asked, as the desktop app's interviewer does", async () => {
    const p = (await start(ada)).body;
    const after = (
      await answer(p, "We had a problem with payments one time and the team fixed it.", { followUp: false })
    ).body;
    expect(after.questions.filter((q) => q.followUp)).toHaveLength(0);
    expect(after.questions).toHaveLength(p.questions.length);
  });
  it("adds one follow-up, however many times the person tries again", async () => {
    const p = (await start(ada)).body;
    await answer(p, "We had a problem with payments one time and the team fixed it.");
    const after = (await answer(p, "We had a problem with the queue and the team fixed it.")).body;
    expect(after.questions.filter((q) => q.followUp)).toHaveLength(1);
    expect(after.questions[1]?.followUp).toBe(true);
    // A follow-up has an answer too, with gaps where only the person knows.
    expect(after.questions[1]?.say).toMatch(/\[.+\]/);
    expect(after.questions[0]!.answers.map((a) => a.attempt)).toEqual([1, 2]);
  });
  it("records one answer when it is sent twice", async () => {
    const p = (await start(ada)).body;
    const body = { key: key(), text: GOOD, how: "typed" };
    const path = `/v1/questions/${p.questions[0]!.id}/answers`;
    const both = await Promise.all([1, 2].map(() => ada.post<Practice>(path, body)));
    expect(both.map((r) => r.status)).toEqual([201, 201]);
    expect((await ada.get<Practice>(`/v1/practices/${p.id}`)).body.questions[0]!.answers).toHaveLength(1);
  });
  it("asks for more when there is nothing to work with, and stops at the daily limit", async () => {
    const p = (await start(ada)).body;
    expect((await answer(p, "um")).body).toMatchObject({ fields: { text: expect.any(String) } });
    await h.db.system((q) => q.query("update usage_days set used = 1000"));
    expect((await start(ada)).status).toBe(429);
  });
  it("saves the best answer, moves the save, and turns it into cues", async () => {
    await keepAll();
    const p = (await start(ada, { focus: "stories" })).body;
    await answer(p);
    const two = (await answer(p, `${GOOD} I also told the sellers the same day.`)).body.questions[0]!.answers;
    for (const a of two) expect((await ada.post(`/v1/answers/${a.id}/save`)).status).toBe(201);
    const again = (await ada.get<Practice>(`/v1/practices/${p.id}`)).body.questions[0]!.answers;
    expect(again.map((a) => a.saved)).toEqual([false, true]);
    expect((await ben.post(`/v1/answers/${two[0]!.id}/save`)).status).toBe(404);
    const cues = (await ada.get("/v1/cues")).body;
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({ basis: "memory", question: p.questions[0]!.text });
  });
  it("finishes once and shows on Home", async () => {
    const p = (await start(ada)).body;
    await answer(p);
    expect((await ada.post(`/v1/practices/${p.id}/finish`)).body.finished).toBe(true);
    expect((await ada.post(`/v1/practices/${p.id}/finish`)).status).toBe(201);
    expect((await ada.get("/v1/home")).body).toMatchObject({
      practices: 1,
      toCheck: 4,
      recent: [{ covered: 4 }],
      parts: [{ average: 4, practiceId: p.id }],
      covered: { answers: 1, problem: 1, did: 1, result: 1, after: 1 },
      storiesWithCues: 0,
    });
    expect((await ada.get("/v1/home")).body.practisedAt).toHaveLength(1);
    // Another person's page knows nothing of it.
    expect((await ben.get("/v1/home")).body).toMatchObject({
      practisedAt: [],
      parts: [],
      covered: { answers: 0, problem: 0, did: 0, result: 0, after: 0 },
    });
  });
});
