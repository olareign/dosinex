import type { CallKind, CallLine, HelpLine, Remarks } from "@dosinex/recall";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
  return { status: res.status, done: last && "done" in last ? last.done : undefined };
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
    expect(r.say).toBe("");
    expect(r.points[0]).toBe("The payout job restarted.");
  });
  it("never says the person did something their memory does not have", () => {
    const points = ["I built three of them", "Say it is new to you"];
    const r = checkHelp({ question: "Have you used Kafka?", itemId: "made-up", points, say: "I led it." }, ask);
    expect(r).toMatchObject({ basis: "none", item: null, points: ["Say it is new to you"], say: "" });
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
    expect(stream.mock.calls[0]![0].system[0]!.cache_control).toEqual({ type: "ephemeral" });
    expect(meter).toHaveBeenCalledWith("help", { input: 110, output: 5 });
  });
  it("answers null when nothing was asked", async () => {
    const parsed_output = { question: "", itemId: "", points: [], say: "" };
    const parse = vi.fn(async () => ({ stop_reason: "end_turn", parsed_output }));
    const b = new ClaudeBrain("a-model", { messages: { parse } } as unknown as ClaudeClient);
    expect(await b.help(ask)).toBeNull();
  });
});
