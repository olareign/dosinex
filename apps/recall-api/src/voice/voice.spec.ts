import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedbackLine, Practice } from "@dosinex/recall";
import { RulesBrain } from "../brain/rules-brain.js";
import { type Caller, type Harness, SECRETS, startApp } from "../testing/harness.js";

/* The real adapter against a stand-in for ElevenLabs, so what leaves this server is checked too. */
const KEY = "a-secret-voice-key";
let service: Server;
let calls: { path: string; key: unknown; body: string }[] = [];
let broken = false;
let h: Harness;
let ada: Caller & { token: string };
let ben: Caller;
let practice: Practice;

const brain = Object.assign(new RulesBrain(), {
  feedback: async (...[input, onPart]: Parameters<RulesBrain["feedback"]> & [unknown, ((p: object) => void)?]) => {
    onPart?.({ headline: "First words" });
    return new RulesBrain().feedback(input);
  },
}) as unknown as RulesBrain;

beforeAll(async () => {
  service = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      calls.push({ path: req.url!, key: req.headers["xi-api-key"], body });
      if (broken) return res.writeHead(401).end("no credit left");
      if (req.url!.includes("single-use-token")) return res.end(JSON.stringify({ token: "sutkn_once" }));
      res.writeHead(200, { "Content-Type": "audio/mpeg" }).end(Buffer.from([1, 2, 3]));
    });
  }).listen(0, "127.0.0.1");
  await new Promise((done) => service.once("listening", done));
  h = await startApp({
    brain,
    env: {
      ELEVENLABS_API_KEY: KEY,
      ELEVENLABS_API_URL: `http://127.0.0.1:${(service.address() as AddressInfo).port}`,
    },
  });
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
  practice = (await ada.post<Practice>("/v1/practices", { key: "voice-key-1", jobTitle: "Nurse", count: 3 })).body;
});
afterAll(async () => {
  await h.close();
  service.close();
});
beforeEach(async () => {
  calls = [];
  broken = false;
  await h.db.system((q) => q.query("delete from usage_days"));
});
const sound = (id: string, token = ada.token) =>
  fetch(`${h.base}/v1/questions/${id}/voice`, {
    headers: { "x-recall-web": SECRETS.web, Authorization: `Bearer ${token}` },
  });

describe("listening online", () => {
  it("gives the browser an address that works once and never the key", async () => {
    const { status, body } = await ada.post("/v1/voice/listen");
    expect(status).toBe(201);
    const at = new URL(body.pass.address);
    expect([at.protocol, at.pathname]).toEqual(["ws:", "/v1/speech-to-text/realtime"]);
    expect(at.searchParams.get("token")).toBe("sutkn_once");
    expect(JSON.stringify(body)).not.toContain(KEY);
    expect(calls).toMatchObject([{ key: KEY, path: expect.stringContaining("max_session_duration_seconds=600") }]);
  });
  it("notes why it listens again, and nothing a browser could make up", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    await ada.post("/v1/voice/listen", { after: "closed_1006 after 0s" });
    await ada.post("/v1/voice/listen", { after: "Ada said: my number is 0803" });
    expect(log.mock.calls.flat().filter((l) => String(l).includes("[voice]"))).toEqual([
      "[voice] listening again: closed_1006 after 0s",
    ]);
    log.mockRestore();
  });
  it("tells the admin when it is turned away, and starts that person on their device for five minutes", async () => {
    const admin = async () => (await h.admin().get("/v1/admin/counts")).body.listening;
    expect(await admin()).toBeNull();
    expect((await ada.post("/v1/voice/listen", { after: "quota_exceeded after 1s" })).body).toEqual({ pass: null });
    await ada.post("/v1/voice/listen", { after: "quota_exceeded after 0s" });
    expect(await admin()).toMatchObject({ why: "quota_exceeded", people: 1 });
    expect((await h.admin().get("/v1/admin/summary")).body.listening).toMatchObject({ people: 1 });
    calls = [];
    expect((await ada.post("/v1/voice/listen")).body).toEqual({ pass: null });
    expect(calls).toEqual([]);
    // What one browser says is never taken as true for anyone else.
    expect((await ben.post("/v1/voice/listen")).body.pass).not.toBeNull();
    await h.db.system((q) => q.query("update listening_trouble set last_at = now() - interval '6 minutes'"));
    expect((await ada.post("/v1/voice/listen")).body.pass).not.toBeNull();
    await h.db.system((q) => q.query("update listening_trouble set last_at = now() - interval '25 hours'"));
    expect(await admin()).toBeNull();
  });
  it("falls back to the device when the service fails or the day's share is used", async () => {
    broken = true;
    expect((await ada.post("/v1/voice/listen")).body).toEqual({ pass: null });
    broken = false;
    await h.db.system((q) => q.query("update usage_days set used = 100000 where what = 'listen'"));
    calls = [];
    expect((await ada.post("/v1/voice/listen")).body).toEqual({ pass: null });
    expect(calls).toEqual([]);
    // One person's use is never another's.
    expect((await ben.post("/v1/voice/listen")).body.pass).not.toBeNull();
  });
  it("is closed to anyone not signed in, and to the demo", async () => {
    expect((await h.as(null).post("/v1/voice/listen")).status).toBe(401);
    const demo = h.as((await h.as(null).post("/v1/auth/demo")).body.token);
    calls = [];
    expect((await demo.get("/v1/me")).body.voice).toBe(false);
    expect((await demo.post("/v1/voice/listen")).body).toEqual({ pass: null });
    const p = (await demo.get("/v1/practices")).body.items[0];
    const q = (await demo.get(`/v1/practices/${p.id}`)).body.questions[0];
    expect((await demo.get(`/v1/questions/${q.id}/voice`)).status).toBe(204);
    expect(calls).toEqual([]);
  });
  it("stops when an admin switches speaking off", async () => {
    expect((await ada.get("/v1/me")).body.voice).toBe(true);
    const now = (await h.admin().get("/v1/admin/settings")).body;
    now.settings.features.speaking = false;
    const saved = await h.admin().put("/v1/admin/settings", now);
    expect(saved.status).toBe(200);
    expect((await ada.get("/v1/me")).body.voice).toBe(false);
    expect((await ada.post("/v1/voice/listen")).body).toEqual({ pass: null });
    now.settings.features.speaking = true;
    await h.admin().put("/v1/admin/settings", { ...now, version: saved.body.version });
  });
});

describe("reading a question out", () => {
  it("sends the question's sound, and only that question", async () => {
    const q = practice.questions[0]!;
    const res = await sound(q.id);
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([1, 2, 3]);
    expect(JSON.parse(calls[0]!.body).text).toBe(q.text);
  });
  it("does not read another person's question", async () => {
    expect((await ben.get(`/v1/questions/${practice.questions[0]!.id}/voice`)).status).toBe(404);
    expect(calls).toEqual([]);
  });
  it("reads out the sample interviewer, and nothing but our own lines", async () => {
    const line = (n: string, token = ada.token) =>
      fetch(`${h.base}/v1/voice/sample/${n}`, {
        headers: { "x-recall-web": SECRETS.web, Authorization: `Bearer ${token}` },
      });
    const res = await line("1");
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(JSON.parse(calls[0]!.body).text).toBe("Tell me about a time something went wrong at work.");
    calls = [];
    // Line 2 is the person's own answer; the rest do not exist.
    for (const n of ["2", "99", "-1", "x"]) expect((await line(n)).status).toBe(404);
    expect((await line("1", "nobody")).status).toBe(401);
    expect(calls).toEqual([]);
    broken = true;
    expect((await line("0")).status).toBe(204);
  });
  it("leaves it to the browser when the service fails", async () => {
    broken = true;
    expect((await sound(practice.questions[0]!.id)).status).toBe(204);
  });
});

describe("feedback as it is written", () => {
  const live = async (id: string, body: object, token = ada.token) => {
    const res = await fetch(`${h.base}/v1/questions/${id}/answers/live`, {
      method: "POST",
      headers: { "x-recall-web": SECRETS.web, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return {
      status: res.status,
      lines: (await res.text())
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l)),
    };
  };
  const said = {
    key: "live-key-1",
    text: "The rota broke, so I rang each ward and filled the gaps myself.",
    how: "typed",
  };
  it("sends the first piece, then the whole practice, and records one answer however often it is sent", async () => {
    const q = practice.questions[0]!.id;
    const one = await live(q, said);
    const lines = one.lines as FeedbackLine[];
    expect(lines[0]).toEqual({ part: { headline: "First words" } });
    expect(lines).toHaveLength(2);
    const again = (await live(q, said)).lines.at(-1) as { done: Practice };
    expect(again.done.questions[0]!.answers).toHaveLength(1);
  });
  it("answers an ordinary failure before anything is written", async () => {
    expect(await live(practice.questions[1]!.id, { ...said, key: "live-key-2", text: "um" })).toMatchObject({
      status: 400,
      lines: [{ code: "CHECK_FIELDS" }],
    });
    const other = await h.signIn("ben@example.com");
    expect((await live(practice.questions[1]!.id, { ...said, key: "live-key-3" }, other.token)).status).toBe(404);
  });
});
