import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SECRETS, STATE, startApp, type Harness } from "../testing/harness.js";

let h: Harness;
beforeAll(async () => void (h = await startApp()));
afterAll(() => h.close());

describe("signing in from Dosinex", () => {
  it("opens a session for an invited person", async () => {
    const ada = await h.signIn("ada@example.com");
    expect((await ada.get("/v1/me")).body).toMatchObject({ email: "ada@example.com", name: "Ada Obi", isDemo: false });
  });

  it("spends a hand-over once, even when two requests arrive together", async () => {
    const token = h.handoff("ada@example.com");
    const both = await Promise.all([1, 2].map(() => h.as(null).post("/v1/auth/handoff", { token, state: STATE })));
    expect(both.map((r) => r.status).sort()).toEqual([201, 401]);
  });

  it("lets in someone nobody invited, and an admin finds them in the list from then on", async () => {
    const r = await h.as(null).post("/v1/auth/handoff", { token: h.handoff("stranger@example.com"), state: STATE });
    expect(r.status).toBe(201);
    const { body } = await h.admin().get("/v1/admin/people?search=stranger@example.com");
    expect(body.items).toMatchObject([{ status: "member" }]);
  });

  it("refuses an expired hand-over, a wrong secret and nonsense", async () => {
    const old = h.handoff("ada@example.com", { now: new Date(Date.now() - 120_000) });
    for (const token of [old, h.handoff("ada@example.com", { secret: "z".repeat(40) }), "nonsense", undefined, 7])
      expect((await h.as(null).post("/v1/auth/handoff", { token, state: STATE })).status).toBe(401);
  });

  it("refuses a hand-over made for another browser", async () => {
    const token = h.handoff("ada@example.com");
    for (const state of [undefined, "x".repeat(32)])
      expect((await h.as(null).post("/v1/auth/handoff", { token, state })).status).toBe(401);
  });

  it("ends the session at once on sign-out", async () => {
    const ben = await h.signIn("ben@example.com");
    expect((await ben.del("/v1/auth/session")).status).toBe(204);
    expect((await ben.get("/v1/me")).status).toBe(401);
  });

  it("does not accept an expired session", async () => {
    const ben = await h.signIn("ben@example.com");
    await h.db.system((q) =>
      q.query(
        "update sessions set expires_at = now() - interval '1 minute' where account_id = (select id from accounts where email = 'ben@example.com')",
      ),
    );
    expect((await ben.get("/v1/me")).status).toBe(401);
  });
});

describe("the door", () => {
  const id = "00000000-0000-4000-8000-000000000000";
  const paths: ["get" | "post" | "patch" | "del", string][] = [
    ["get", "/v1/me"],
    ["get", "/v1/home"],
    ["del", "/v1/me"],
    ["del", "/v1/auth/session"],
    ["post", "/v1/extension/links"],
    ["get", "/v1/extension/links"],
    ["del", `/v1/extension/links/${id}`],
    ["get", "/v1/extension/cues"],
    ["del", "/v1/extension/token"],
    ["get", "/v1/memory/items"],
    ["get", "/v1/memory/counts"],
    ["post", "/v1/memory/items"],
    ["patch", `/v1/memory/items/${id}`],
    ["post", "/v1/memory/items/keep"],
    ["post", `/v1/memory/items/${id}/state`],
    ["get", "/v1/memory/imports"],
    ["post", "/v1/memory/imports/paste"],
    ["post", "/v1/memory/imports/file"],
    ["post", `/v1/memory/imports/${id}/retry`],
    ["del", "/v1/memory"],
    ["get", "/v1/dosinex/cvs"],
    ["get", "/v1/dosinex/shares"],
    ["post", "/v1/dosinex/shares"],
    ["post", "/v1/dosinex/page"],
    ["post", `/v1/dosinex/shares/${id}/refresh`],
    ["del", `/v1/dosinex/shares/${id}`],
    ["get", "/v1/connections"],
    ["del", `/v1/connections/${id}`],
    ["get", `/v1/connect/${id}`],
    ["post", `/v1/connect/${id}`],
    ["get", "/v1/practices"],
    ["post", "/v1/practices"],
    ["get", `/v1/practices/${id}`],
    ["post", `/v1/practices/${id}/finish`],
    ["post", `/v1/questions/${id}/answers`],
    ["post", `/v1/answers/${id}/save`],
    ["get", "/v1/cues"],
    ["post", "/v1/cues"],
    ["patch", `/v1/cues/${id}`],
    ["del", `/v1/cues/${id}`],
    ["post", "/v1/demo/reset"],
  ];
  it.each(paths)("%s %s needs a signed-in person", async (method, path) => {
    expect((await h.as(null)[method](path)).status).toBe(401);
    expect((await h.as("made-up-token")[method](path)).status).toBe(401);
  });

  it("answers only our own web server", async () => {
    const ada = await h.signIn("ada@example.com");
    expect((await h.as(ada.token, null).get("/v1/me")).status).toBe(401);
    expect((await h.as(ada.token, "x".repeat(SECRETS.web.length)).get("/v1/me")).status).toBe(401);
    expect((await h.as(null, null).get("/health")).status).toBe(200);
  });
});
