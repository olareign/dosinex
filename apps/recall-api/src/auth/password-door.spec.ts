import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyToken } from "@dosinex/recall/tokens";
import { SECRETS, startApp, StubDosinex, type Harness } from "../testing/harness.js";

let h: Harness;
const dosinex = new StubDosinex();
beforeAll(async () => void (h = await startApp({ dosinex })));
afterAll(() => h.close());
beforeEach(async () => {
  dosinex.down = false;
  dosinex.passwords = { "ada@example.com": "right password", "stranger@example.com": "right password" };
  await h.db.system((q) => q.query("delete from door_attempts"));
});
const signIn = (email: string, password: string) => h.as(null).post("/v1/auth/sign-in", { email, password });
const signUp = (over: object = {}) =>
  h.as(null).post("/v1/auth/sign-up", {
    name: "Ben Ade",
    email: "ben@example.com",
    password: "a long password",
    agree: true,
    ...over,
  });

describe("signing in on Recall's own page", () => {
  it("opens a session with the right password, however the email is typed", async () => {
    const r = await signIn(" Ada@Example.com ", "right password");
    expect(r.status).toBe(201);
    expect((await h.as(r.body.token).get("/v1/me")).body.email).toBe("ada@example.com");
  });
  it("says the same for a wrong password and an unknown email", async () => {
    const [wrong, unknown] = [await signIn("ada@example.com", "nope"), await signIn("nobody@example.com", "nope")];
    expect(wrong).toMatchObject({ status: 400, body: { code: "WRONG_PASSWORD" } });
    expect(unknown).toEqual(wrong);
  });
  it("lets anyone with a Dosinex account in, and tells someone an admin removed that it is shut", async () => {
    const r = await signIn("stranger@example.com", "right password");
    expect(r.status).toBe(201);
    await h.db.system((q) => q.query("update people set status = 'removed' where email = 'stranger@example.com'"));
    expect((await h.as(r.body.token).get("/v1/me")).status).toBe(401);
    expect(await signIn("stranger@example.com", "right password")).toMatchObject({
      status: 403,
      body: { code: "NOT_OPEN" },
    });
    await h.db.system((q) => q.query("delete from people where email = 'stranger@example.com'"));
  });
  it("stops guessing at one account, even with many tries at once, and leaves others alone", async () => {
    const all = await Promise.all(Array.from({ length: 12 }, () => signIn("ada@example.com", "nope")));
    expect(all.filter((r) => r.status === 429)).toHaveLength(4);
    expect((await signIn("ada@example.com", "right password")).status).toBe(429);
    expect((await signIn("stranger@example.com", "right password")).status).toBe(201);
  });
  it("counts again after a quarter of an hour, and keeps no email in the list of tries", async () => {
    for (let i = 0; i < 8; i++) await signIn("ada@example.com", "nope");
    const keys = await h.db.system((q) => q.query<{ key: string }>("select distinct key from door_attempts"));
    expect(keys.every((k) => /^[0-9a-f]{64}$/.test(k.key))).toBe(true);
    await h.db.system((q) => q.query("update door_attempts set at = at - interval '16 minutes'"));
    expect((await signIn("ada@example.com", "right password")).status).toBe(201);
  });
  it("says so when Dosinex is away, and never writes the password down", async () => {
    dosinex.down = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await signIn("ada@example.com", "right password")).toMatchObject({
      status: 503,
      body: { code: "DOSINEX_AWAY" },
    });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/right password|ada@/);
    log.mockRestore();
  });
  it("needs our own web server", async () => {
    expect((await h.as(null, "x".repeat(40)).post("/v1/auth/sign-in", {})).status).toBe(401);
  });
});

describe("creating an account on Recall's own page", () => {
  it("opens it with the name they gave", async () => {
    const r = await signUp();
    expect((await h.as(r.body.token).get("/v1/me")).body).toMatchObject({ email: "ben@example.com", name: "Ben Ade" });
  });
  it("sends someone who has an account to sign in, and changes nothing", async () => {
    const r = await signUp({ email: "ada@example.com" });
    expect(r).toMatchObject({ status: 409, body: { code: "HAS_ACCOUNT", fields: { email: expect.any(String) } } });
    expect(dosinex.passwords["ada@example.com"]).toBe("right password");
  });
  it("checks every field and needs the box ticked", async () => {
    const r = await signUp({ name: " ", email: "ben", password: "short", agree: false });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.fields).sort()).toEqual(["agree", "email", "name", "password"]);
  });
  it("limits new accounts from one address", async () => {
    const all = [];
    for (let i = 0; i < 11; i++) all.push(await signUp({ email: `p${i}@example.com` }));
    expect(all.map((r) => r.status)).toEqual([...Array(10).fill(201), 429]);
  });
});

describe("a forgotten password", () => {
  const forgot = (email: string, web?: string) => h.as(null, web).post("/v1/auth/forgot", { email });
  it("gives our web server a note for Dosinex that is good for nothing else", async () => {
    const r = await forgot(" Ada@Example.com ");
    expect(r.status).toBe(201);
    expect(verifyToken(r.body.note, { aud: "recall-forgot", secret: SECRETS.shared })?.sub).toBe("ada@example.com");
    expect(verifyToken(r.body.note, { aud: "dosinex-recall", secret: SECRETS.shared })).toBeNull();
    expect((await h.as(null).post("/v1/auth/handoff", { token: r.body.note, state: "" })).status).toBeGreaterThan(399);
  });
  it("answers the same for someone with no account", async () => {
    const r = await forgot("nobody@example.com");
    expect([r.status, Object.keys(r.body)]).toEqual([201, ["note"]]);
  });
  it("needs an email and our own web server, and limits one address", async () => {
    expect((await forgot("ada")).body.fields).toHaveProperty("email");
    expect((await forgot("ada@example.com", "x".repeat(40))).status).toBe(401);
    const all = [];
    for (let i = 0; i < 11; i++) all.push((await forgot(`p${i}@example.com`)).status);
    expect(all).toEqual([...Array(10).fill(201), 429]);
  });
});
