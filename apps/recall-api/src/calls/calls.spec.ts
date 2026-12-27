import {
  type CallKind,
  type CallLine,
  type HelpLine,
  PICTURE_MOST,
  type Remarks,
  SAMPLE_ANSWER,
  SAMPLE_CODE,
} from "@dosinex/recall";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Brain, HelpAsk } from "../brain/brain.js";
import { ClaudeBrain, type ClaudeClient } from "../brain/claude-brain.js";
import { checkHelp, checkRemarks } from "../brain/guard.js";
import { type Harness, HISTORY, SECRETS, startApp } from "../testing/harness.js";

const them = (text: string): CallLine => ({ who: "them", text });
const me = (text: string): CallLine => ({ who: "me", text });
const key = () => crypto.randomUUID();
const start = (over: object = {}) => ({
  key: key(),
  kind: "interview",
  title: "Backend engineer",
  company: "Harbour Pay",
  allowed: true,
  ...over,
});
const ASKED = "Tell me about a time something went wrong with payouts.";
const STORY = "The night payouts ran twice";
type Person = Awaited<ReturnType<Harness["signIn"]>>;

let h: Harness;
let ada: Person;
let bola: Person;
beforeAll(async () => {
  h = await startApp();
  ada = await h.signIn("ada@example.com");
  bola = await h.signIn("ben@example.com");
  await ada.post("/v1/memory/imports/paste", { text: HISTORY, source: "Claude" });
  await h.drain();
  const { items } = (await ada.get("/v1/memory/items?state=waiting&pageSize=50")).body;
  for (const i of items) await ada.post(`/v1/memory/items/${i.id}/state`, { state: "kept" });
});
afterAll(() => h.close());

const open = async (who = ada) => (await who.post("/v1/calls", start())).body.id as string;
/** Reads a reply that comes one JSON line at a time. */
const help = async (who: Person, id: string, body: object) => {
  const res = await fetch(`${h.base}/v1/calls/${id}/help`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-recall-web": SECRETS.web, Authorization: `Bearer ${who.token}` },
    body: JSON.stringify({ key: key(), ...body }),
  });
  const lines = (await res.text())
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as HelpLine);
  const last = lines.at(-1);
  return {
    status: res.status,
    done: last && "done" in last ? last.done : undefined,
    code: last && "problem" in last ? last.problem.code : (last as { code?: string } | undefined)?.code,
  };
};

describe("a live call", () => {
  it("reminds the person of their own work, once for each press, and keeps none of the talk", async () => {
    const id = await open();
    const body = { key: key(), lines: [them("Hello."), them(ASKED)] };
    const first = await help(ada, id, body);
    expect(first.done).toMatchObject({ basis: "memory", item: { title: STORY } });
    expect((await help(ada, id, body)).done).toEqual(first.done);
    expect((await ada.get(`/v1/calls/${id}`)).body.moments).toHaveLength(1);

    const secret = "Between us, the budget is very tight this year.";
    const lines = [them(secret), them(ASKED), me("The job failed and I stopped the queue.")];
    const ended = (await ada.post(`/v1/calls/${id}/end`, { seconds: 90, lines })).body;
    expect(ended).toMatchObject({ ended: true, seconds: 90, remarks: { questions: [{ question: ASKED }] } });
    const stored = await h.db.system((q) => q.query("select to_jsonb(c) as c from calls c"));
    expect(JSON.stringify(stored)).not.toContain("budget is very tight");
    expect((await ada.get("/v1/home")).body).toMatchObject({ calls: 1, lastCall: { id } });
  });

  it("answers small talk with nothing, unless the person asks for help", async () => {
    const id = await open();
    const lines = [them("We are a team of twelve in Leeds.")];
    expect((await help(ada, id, { lines })).done).toBeNull();
    expect((await help(ada, id, { lines, asked: true })).done).not.toBeNull();
  });

  it("is started once for a key, ended once, and gives no help after it ended", async () => {
    const input = start();
    const [a, b] = await Promise.all([ada.post("/v1/calls", input), ada.post("/v1/calls", input)]);
    expect(a.body.id).toBe(b.body.id);
    const lines = [them(ASKED), me("The job failed and I stopped the queue myself that night.")];
    const url = `/v1/calls/${a.body.id}/end`;
    await Promise.all([ada.post(url, { seconds: 30, lines }), ada.post(url, { seconds: 30, lines })]);
    expect((await ada.post(url, { seconds: 999, lines: [] })).body.seconds).toBe(30);
    expect((await help(ada, a.body.id, { lines })).status).toBe(409);
  });

  it("writes no remarks when next to nothing was heard", async () => {
    const id = await open();
    const ended = await ada.post(`/v1/calls/${id}/end`, { seconds: 4, lines: [them("Hello?")] });
    expect(ended.body).toMatchObject({ ended: true, remarks: null });
    expect((await ada.post(`/v1/calls/${id}/practice`)).body.code).toBe("NO_QUESTIONS");
  });

  it("turns the weak questions into one practice, however often it is pressed", async () => {
    const id = await open();
    await help(ada, id, { lines: [them(ASKED)] });
    await ada.post(`/v1/calls/${id}/end`, { seconds: 60, lines: [them(ASKED), me("It was a hard night for all.")] });
    const [a, b] = await Promise.all([ada.post(`/v1/calls/${id}/practice`), ada.post(`/v1/calls/${id}/practice`)]);
    expect(a.body.id).toBe(b.body.id);
    expect(a.body.questions).toMatchObject([{ text: ASKED, item: { title: STORY } }]);
  });

  it("belongs to one person: to anyone else it does not exist", async () => {
    const id = await open();
    expect((await bola.get(`/v1/calls/${id}`)).status).toBe(404);
    expect((await bola.post(`/v1/calls/${id}/end`, { seconds: 1, lines: [] })).status).toBe(404);
    expect((await bola.post(`/v1/calls/${id}/practice`)).status).toBe(404);
    expect((await help(bola, id, { lines: [them(ASKED)] })).status).toBe(404);
    await bola.del(`/v1/calls/${id}`);
    expect((await ada.get(`/v1/calls/${id}`)).status).toBe(200);
    expect((await bola.get("/v1/calls")).body.total).toBe(0);
    expect((await h.as(null).get(`/v1/calls/${id}`)).status).toBe(401);
    expect((await ada.del(`/v1/calls/${id}`)).status).toBe(204);
    expect((await ada.get(`/v1/calls/${id}`)).status).toBe(404);
  });

  it("needs the box ticked, and says which field is wrong", async () => {
    const r = await ada.post("/v1/calls", start({ title: "", allowed: false }));
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.fields).sort()).toEqual(["allowed", "title"]);
  });

  it("stops at the daily limit, and can be paused by an admin", async () => {
    const all = [];
    for (let i = 0; i < 9; i++) all.push((await bola.post("/v1/calls", start())).status);
    expect(all).toEqual([...Array(8).fill(201), 429]);
    const { settings, version } = (await h.admin().get("/v1/admin/settings")).body;
    const off = { ...settings, features: { ...settings.features, live: false } };
    expect((await h.admin().put("/v1/admin/settings", { settings: off, version })).status).toBe(200);
    expect((await ada.post("/v1/calls", start())).body.code).toBe("PAUSED");
    expect((await ada.get("/v1/me")).body.features.live).toBe(false);
  });
});

describe("a screenshot on a call", () => {
  // The first bytes of a JPG, then nothing in particular.
  const picture = { type: "image/jpeg", data: `/9j/${"A".repeat(400)}` };
  let gina: Person;
  beforeAll(async () => {
    const now = (await h.admin().get("/v1/admin/settings")).body;
    now.settings.features.live = true;
    await h.admin().put("/v1/admin/settings", now);
    await h.admin().post("/v1/admin/people", { email: "gina@example.com" });
    gina = await h.signIn("gina@example.com");
  });
  const sampleCall = async () => (await gina.post("/v1/calls", start({ sample: true }))).body.id as string;

  it("answers the sample exercise with code, once for each press, and keeps no picture", async () => {
    const id = await sampleCall();
    const body = { key: key(), picture };
    const first = await help(gina, id, body);
    expect(first.done).toMatchObject({ basis: "screen", item: null, question: SAMPLE_ANSWER.question });
    expect(first.done?.code).toEqual(SAMPLE_ANSWER.code);
    expect((await help(gina, id, body)).done).toEqual(first.done);
    const { moments, marks } = (await gina.get(`/v1/calls/${id}`)).body;
    expect(moments).toEqual([first.done]);
    // It did not come from their own work, and it is no gap in their memory either.
    expect(marks).toMatchObject([{ known: false }]);
    const kept = await h.db.system((q) => q.query("select to_jsonb(m) as m from call_moments m"));
    expect(JSON.stringify(kept)).not.toContain("AAAAAAAA");
  });

  it("turns the code into another language once, and goes back and forth for free", async () => {
    const id = await sampleCall();
    const { done } = await help(gina, id, { picture });
    const turn = (language: string, who = gina, moment = done!.id) =>
      who.post(`/v1/calls/${id}/code`, { moment, language });
    const used = async () =>
      (
        await h.db.system((q) => q.query("select coalesce(sum(used), 0)::int as n from usage_days where what = 'help'"))
      )[0]!.n;
    const before = await used();
    // Pressed twice at the same moment: one answer, taken once.
    const [a, b] = await Promise.all([turn("Python"), turn("Python")]);
    expect(a).toEqual(b);
    expect(a.body.code).toEqual({
      language: "Python",
      text: SAMPLE_CODE.Python,
      others: [{ language: "JavaScript", text: SAMPLE_CODE.JavaScript }],
    });
    expect(await used()).toBe(Number(before) + 1);
    const back = (await turn("JavaScript")).body;
    expect(back.code).toMatchObject({ language: "JavaScript", others: [{ language: "Python" }] });
    expect(await used()).toBe(Number(before) + 1);
    // Two languages asked for together: neither is lost.
    await Promise.all([turn("Go"), turn("Rust")]);
    const { code } = (await gina.get(`/v1/calls/${id}`)).body.moments[0];
    expect([code.language, ...code.others.map((o: { language: string }) => o.language)].sort()).toEqual(
      expect.arrayContaining(["JavaScript", "Python"]),
    );
    expect((await turn("Klingon")).status).toBe(400);
    expect((await turn("Python", bola)).status).toBe(404);
    expect((await turn("Python", gina, crypto.randomUUID())).status).toBe(404);
    expect((await h.as(null).post(`/v1/calls/${id}/code`, { moment: done!.id, language: "Go" })).status).toBe(401);
    await gina.post(`/v1/calls/${id}/end`, { seconds: 5, lines: [] });
    // After the call: what is written can still be read, and nothing new is made.
    expect((await turn("Python")).status).toBe(200);
    expect((await turn("Swift")).body.code).toBe("ENDED");
  });

  it("says so when nothing can look at it, and refuses what is no picture", async () => {
    const id = await open(gina);
    expect((await help(gina, id, { picture })).code).toBe("NO_SIGHT");
    expect((await gina.get(`/v1/calls/${id}`)).body.moments).toEqual([]);
    for (const bad of [
      { type: "image/png", data: picture.data },
      { type: "image/svg+xml", data: picture.data },
      { type: "image/jpeg", data: "" },
      { type: "image/jpeg", data: "not base64 at all ".repeat(20) },
      { type: "image/jpeg", data: `/9j/${"A".repeat(PICTURE_MOST)}` },
    ])
      expect((await help(gina, id, { picture: bad })).status, bad.type).toBe(400);
    expect((await help(gina, id, { lines: [] })).status).toBe(400);
    expect((await help(bola, id, { picture })).status).toBe(404);
  });

  it("can be switched off by an admin, while typed questions still work", async () => {
    const id = await sampleCall();
    const set = async (on: boolean) => {
      const now = (await h.admin().get("/v1/admin/settings")).body;
      now.settings.features.screenshots = on;
      expect((await h.admin().put("/v1/admin/settings", now)).status).toBe(200);
    };
    await set(false);
    expect((await help(gina, id, { picture })).code).toBe("PAUSED");
    expect((await gina.get("/v1/me")).body.features.screenshots).toBe(false);
    expect((await help(gina, id, { lines: [them(ASKED)] })).done).not.toBeNull();
    await set(true);
    expect((await help(gina, id, { picture })).done).not.toBeNull();
  });
});

describe("a call that is still ahead", () => {
  const soon = (hours = 24) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const plan = (over: object = {}, who = eve) =>
    who.post("/v1/calls/planned", { key: key(), kind: "interview", title: "Backend engineer", at: soon(), ...over });
  let eve: Person;
  beforeAll(async () => {
    await h.db.system((q) => q.query("delete from settings"));
    await h.admin().post("/v1/admin/people", { email: "eve@example.com" });
    eve = await h.signIn("eve@example.com");
    await eve.post("/v1/memory/items", {
      kind: "story",
      title: STORY,
      body: "The job ran twice. I stopped the queue.",
    });
  });
  beforeEach(() => h.db.system((q) => q.query("delete from usage_days")));

  it("shows on the home page with what they may ask, and is not a call yet", async () => {
    const k = key();
    const [a, b] = await Promise.all([plan({ key: k }), plan({ key: k })]);
    expect(a.body.id).toBe(b.body.id);
    expect(a.body.likely.length).toBeGreaterThan(5);
    const home = (await eve.get("/v1/home")).body;
    expect(home.next).toMatchObject({ id: a.body.id, title: "Backend engineer" });
    expect(home.next.likely.filter((q: { item: unknown }) => q.item)).toMatchObject([{ item: { title: STORY } }]);
    expect(home.gaps.length).toBeGreaterThan(0);
    expect(home).toMatchObject({ calls: 0, recentCalls: [], open: null });
    expect((await eve.get("/v1/calls")).body.total).toBe(0);
  });

  it("closes a gap with the person's own answer, and opens it again when the story goes", async () => {
    const [question] = (await eve.get("/v1/home")).body.gaps;
    const answer = { question, title: "Why this job", body: "I have looked after payments for four years." };
    const item = (await eve.post("/v1/calls/gaps", answer)).body;
    expect(item).toMatchObject({ state: "kept", kind: "story" });
    expect((await eve.get("/v1/home")).body.gaps).not.toContain(question);
    expect((await eve.post("/v1/calls/gaps", answer)).body.code).toBe("ALREADY_THERE");
    await eve.post(`/v1/memory/items/${item.id}/state`, { state: "removed" });
    expect((await eve.get("/v1/home")).body.gaps).toContain(question);
    expect(Object.keys((await eve.post("/v1/calls/gaps", { question })).body.fields)).toEqual(["title", "body"]);
  });

  it("gives no help before it starts, starts once, and then counts as a call", async () => {
    const { id } = (await plan()).body;
    expect((await help(eve, id, { lines: [them(ASKED)] })).status).toBe(409);
    expect((await eve.post(`/v1/calls/${id}/end`, { seconds: 5, lines: [] })).body.code).toBe("NOT_STARTED");
    expect((await eve.post(`/v1/calls/${id}/beat`, { seconds: 5 })).body.code).toBe("NOT_STARTED");
    expect((await eve.post(`/v1/calls/${id}/open`, {})).status).toBe(400);
    const open = () => eve.post(`/v1/calls/${id}/open`, { allowed: true });
    const both = await Promise.all([open(), open()]);
    expect(both.map((r) => r.body.plannedFor)).toEqual([null, null]);
    expect((await eve.get("/v1/home")).body.open).toMatchObject({ id });
    expect((await help(eve, id, { lines: [them(ASKED)] })).done).toMatchObject({ basis: "memory" });
    await eve.post(`/v1/calls/${id}/end`, { seconds: 60, lines: [them(ASKED), me("I stopped the queue that night.")] });
    const home = (await eve.get("/v1/home")).body;
    expect(home).toMatchObject({ calls: 1, open: null, helped: { questions: 1, known: 1, seconds: 60 } });
    expect(home.recentCalls).toMatchObject([{ id, marks: [{ known: true }] }]);
    expect(home.shows).toMatchObject([{ question: ASKED, item: { title: STORY } }]);
    expect((await eve.patch(`/v1/calls/${id}`, { at: soon() })).body.code).toBe("STARTED");
  });

  it("can be moved, practised for once, and deleted", async () => {
    const { id } = (await plan()).body;
    const at = soon(48);
    expect((await eve.patch(`/v1/calls/${id}`, { at })).body.plannedFor).toBe(at);
    const [a, b] = await Promise.all([eve.post(`/v1/calls/${id}/practice`), eve.post(`/v1/calls/${id}/practice`)]);
    expect(a.body.id).toBe(b.body.id);
    expect(a.body.questions.some((q: { item: unknown }) => q.item)).toBe(true);
    expect((await eve.del(`/v1/calls/${id}`)).status).toBe(204);
    expect((await eve.get("/v1/calls/planned")).body.map((c: { id: string }) => c.id)).not.toContain(id);
  });

  it("refuses a time that has passed or is no time, and guesses no questions for a meeting", async () => {
    for (const at of [soon(-2), soon(24 * 400), "", "tomorrow"])
      expect((await plan({ at })).body.fields).toHaveProperty("at");
    expect((await plan({ kind: "other", title: "Client update" })).body.likely).toEqual([]);
  });

  it("belongs to one person", async () => {
    const { id } = (await plan()).body;
    expect((await bola.get("/v1/calls/planned")).body).toEqual([]);
    expect((await bola.patch(`/v1/calls/${id}`, { at: soon() })).status).toBe(404);
    expect((await bola.post(`/v1/calls/${id}/open`, { allowed: true })).status).toBe(404);
    expect((await bola.post(`/v1/calls/${id}/practice`)).status).toBe(404);
    for (const path of ["planned", "try", "gaps"])
      expect((await h.as(null).post(`/v1/calls/${path}`)).status).toBe(401);
  });

  it("shows the help for a typed question without keeping it, up to a daily limit", async () => {
    const ask = (question: string) => eve.post("/v1/calls/try", { question });
    const before = (await eve.get("/v1/home")).body.helped;
    expect((await ask(ASKED)).body).toMatchObject({ basis: "memory", item: { title: STORY } });
    expect((await ask("Have you ever flown a helicopter?")).body.basis).toBe("none");
    expect((await eve.get("/v1/home")).body.helped).toEqual(before);
    expect((await ask("")).status).toBe(400);
    for (let i = 0; i < 18; i++) await ask(ASKED);
    expect((await ask(ASKED)).status).toBe(429);
  });
});

const item = {
  id: "11111111-1111-4111-8111-111111111111",
  kind: "story" as const,
  title: STORY,
  body: "The payout job restarted. I stopped the queue. 12 sellers were paid twice.",
  organisation: "Larkfield Pay",
  period: "",
};
const call = { kind: "interview" as CallKind, title: "Engineer", company: "", about: "" };
const ask: HelpAsk = { ...call, items: [item], lines: [them(ASKED)], asked: false };

describe("help is held to the person's own facts", () => {
  it("drops an invented number or name, and falls back on their own words", () => {
    const points = ["40 sellers paid twice", "Moved it to Kafka"];
    const r = checkHelp({ question: ASKED, itemId: item.id, points, say: "I saved 90%." }, ask);
    expect(r.say).toBe("The payout job restarted. I stopped the queue. 12 sellers were paid twice.");
    expect(r.points[0]).toBe("The payout job restarted.");
    const half = checkHelp({ question: ASKED, itemId: item.id, points, say: "I stopped the queue. I saved 90%." }, ask);
    expect(half.say).toBe("I stopped the queue.");
  });
  it("never says the person did something their memory does not have", () => {
    const points = ["I built three of them", "Say it is new to you"];
    const r = checkHelp({ question: "Have you used Kafka?", itemId: "made-up", points, say: "I led it." }, ask);
    expect(r).toMatchObject({
      basis: "none",
      item: null,
      points: ["Say it is new to you"],
      say: "Say it is new to you.",
    });
    const full = "Kafka keeps messages in order inside one partition. I would check the lag first.";
    const say = `I led it. ${full}`;
    expect(checkHelp({ question: "How does Kafka work?", itemId: "", points: [], say }, ask).say).toBe(full);
  });
  it("holds the remarks to what was said", () => {
    const r: Remarks = {
      headline: "Good",
      well: [{ title: "Clear", detail: "You cut costs by 75%." }],
      improve: [],
      questions: [{ question: ASKED, note: "You named Contoso as well.", again: true }],
    };
    const checked = checkRemarks(r, { ...call, lines: [them(ASKED)], items: [item] });
    expect(checked.well[0]!.detail).toBe("");
    expect(checked.questions[0]!.note).toBe("");
  });
});

describe("Claude on a call", () => {
  const reply = { question: ASKED, itemId: item.id, points: ["Stopped the queue"], say: "I stopped the queue." };
  it("shows nothing before it knows where the help comes from, and lets the service remember the items", async () => {
    const whole = JSON.stringify(reply);
    const usage = { input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: 5 };
    const stream = vi.fn((_: { system: { cache_control?: object }[] }) => {
      let told: (t: string, soFar: string) => void = () => undefined;
      const s = {
        on(_e: string, f: typeof told) {
          told = f;
          return s;
        },
        finalMessage: async () => {
          for (let i = 1; i <= whole.length; i++) told("", whole.slice(0, i));
          return { stop_reason: "end_turn", parsed_output: reply, usage };
        },
      };
      return s;
    });
    const meter = vi.fn(async () => undefined);
    const b: Brain = new ClaudeBrain("a-model", { messages: { stream } } as unknown as ClaudeClient, meter);
    const parts: object[] = [];
    await b.help(ask, (p) => parts.push(p));
    expect(parts[0]).toEqual({ question: ASKED, basis: "memory", item: { id: item.id, title: STORY } });
    expect(parts.at(-1)).toMatchObject({ points: ["Stopped the queue"] });
    // Each reminder and sentence arrives by itself, once, and nothing stands in for what is still being written.
    expect(new Set(parts.map((p) => JSON.stringify(p))).size).toBe(parts.length);
    expect(stream.mock.calls[0]![0].system[0]!.cache_control).toEqual({ type: "ephemeral" });
    expect(meter).toHaveBeenCalledWith("help", { input: 110, output: 5 });
  });
  it("shows a screenshot to Claude, keeps code whole, and marks the answer as from the screen", async () => {
    const code = "def first(t):\n    return next((c for c in t if t.count(c) == 1), None)";
    const parsed_output = {
      question: "Find the first letter that appears once",
      itemId: "",
      points: ["Count each letter", "When I worked at Acme I did this"],
      say: "I would count each letter first.",
      language: "Python",
      code: `${code}\n`,
    };
    const parse = vi.fn(async (_: { messages: { content: { type: string }[] }[] }) => ({
      stop_reason: "end_turn",
      parsed_output,
    }));
    const b = new ClaudeBrain("a-model", { messages: { parse } } as unknown as ClaudeClient);
    const picture = { type: "image/png" as const, data: "iVBORw0KGgo" };
    expect(await b.help({ ...ask, picture })).toEqual({
      question: parsed_output.question,
      basis: "screen",
      item: null,
      points: ["Count each letter"],
      say: parsed_output.say,
      code: { language: "Python", text: code },
    });
    expect(parse.mock.calls[0]![0].messages[0]!.content[0]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/png", data: "iVBORw0KGgo" },
    });
  });
  it("follows the language asked for or shown, and never guesses one", async () => {
    const parsed_output = { question: "Two sum", itemId: "", points: [], say: "", language: "javascript", code: "x" };
    const parse = vi.fn(async (_: { system: { text: string }[] }) => ({ stop_reason: "end_turn", parsed_output }));
    const b = new ClaudeBrain("a-model", { messages: { parse } } as unknown as ClaudeClient);
    const picture = { type: "image/png" as const, data: "iVBORw0KGgo" };
    expect((await b.help({ ...ask, picture }))?.code).toEqual({ language: "JavaScript", text: "x" });
    expect(parse.mock.calls[0]![0].system[0]!.text).toContain("without one JavaScript");
    await b.help({ ...ask, picture, prefer: "Python" });
    expect(parse.mock.calls[1]![0].system[0]!.text).toContain("3: Python.");
  });
  it("sees the code they already have when they ask to change it", async () => {
    const parsed_output = {
      question: "Write it in Python",
      itemId: "",
      points: ["Count"],
      say: "I would count.",
      language: "python3",
      code: "def f(): pass",
    };
    const parse = vi.fn(async (_: { messages: { content: string }[] }) => ({ stop_reason: "end_turn", parsed_output }));
    const b = new ClaudeBrain("a-model", { messages: { parse } } as unknown as ClaudeClient);
    const before = { question: "Two sum", language: "C++", text: "int f();" };
    const got = await b.help({ ...ask, lines: [them("change it to python")], asked: true, before });
    expect(got?.code).toEqual({ language: "Python", text: "def f(): pass" });
    expect(parse.mock.calls[0]![0].messages[0]!.content).toContain("int f();");
  });
  it("answers null when nothing was asked", async () => {
    const parsed_output = { question: "", itemId: "", points: [], say: "" };
    const parse = vi.fn(async () => ({ stop_reason: "end_turn", parsed_output }));
    const b = new ClaudeBrain("a-model", { messages: { parse } } as unknown as ClaudeClient);
    expect(await b.help(ask)).toBeNull();
  });
});
