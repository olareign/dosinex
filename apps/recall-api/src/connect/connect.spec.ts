import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { Connections } from "@dosinex/recall";
import { DEFAULT_RECALL_SETTINGS } from "@dosinex/recall/admin";
import { signToken } from "@dosinex/recall/tokens";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type Harness, HISTORY, SECRETS, startApp } from "../testing/harness.js";

const WEB = "http://recall.test";
const CLAUDE = "https://claude.ai/api/mcp/auth_callback";
const LOCAL = "http://localhost:3118/callback";

let h: Harness;
let base: string;
type Person = Awaited<ReturnType<Harness["signIn"]>>;
let ada: Person;
let ben: Person;

/** The API has to know its own public address before it starts. */
const freePort = () =>
  new Promise<number>((done) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });
async function start(env: Record<string, string> = {}) {
  const port = await freePort();
  const address = `http://127.0.0.1:${port}`;
  const app = await startApp({ port, env: { RECALL_API_PUBLIC_URL: address, RECALL_WEB_URL: WEB, ...env } });
  return { app, address };
}
const turn = async (on: boolean, app = h) => {
  const { version } = (await app.admin().get("/v1/admin/settings")).body;
  const settings = { ...DEFAULT_RECALL_SETTINGS, features: { ...DEFAULT_RECALL_SETTINGS.features, connect: on } };
  const r = await app.admin().put("/v1/admin/settings", { settings, version });
  expect(r.status).toBe(200);
};

/** A browser: it keeps cookies by path, and stops at each redirect so the test can look. */
function browser() {
  const jar: { name: string; value: string; path: string }[] = [];
  return async (url: string) => {
    const { pathname } = new URL(url);
    const cookie = jar.filter((c) => pathname.startsWith(c.path)).map((c) => `${c.name}=${c.value}`);
    const res = await fetch(url, { redirect: "manual", headers: { Cookie: cookie.join("; "), Accept: "text/html" } });
    for (const line of res.headers.getSetCookie()) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!;
      const path = /path=([^;]+)/i.exec(line)?.[1] ?? "/";
      const at = jar.findIndex((c) => c.name === name && c.path === path);
      if (at >= 0) jar.splice(at, 1);
      if (value) jar.push({ name: name!, value, path });
    }
    const to = res.headers.get("location");
    return { status: res.status, to: to ? new URL(to, url).href : null, body: await res.text() };
  };
}
const form = async (path: string, fields: Record<string, string>) => {
  const res = await fetch(base + path, { method: "POST", body: new URLSearchParams(fields) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : undefined };
};
const register = (body: object) =>
  fetch(`${base}/oauth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

type Start = { returnsTo?: string; name?: string; over?: Record<string, string> };
/** An AI app opens the person's browser. Returns once Recall would ask them. */
async function begin({ returnsTo = CLAUDE, name = "Claude", over = {} }: Start = {}) {
  const res = await register({ client_name: name, redirect_uris: [returnsTo], scope: "career:add" });
  expect(res.status).toBe(201);
  const { client_id } = await res.json();
  const verifier = randomBytes(32).toString("base64url");
  const visit = browser();
  const query = new URLSearchParams({
    client_id,
    redirect_uri: returnsTo,
    response_type: "code",
    scope: "career:add",
    state: "their-state",
    resource: `${base}/mcp`,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    ...over,
  });
  const first = await visit(`${base}/oauth/authorize?${query}`);
  const ask = /\/oauth\/ask\/([\w-]+)$/.exec(first.to ?? "")?.[1];
  return { first, ask: ask!, visit, client_id: client_id as string, verifier, returnsTo };
}
/** Follows the browser from Recall's answer to the AI app's own page. */
async function follow(visit: ReturnType<typeof browser>, go: string) {
  let at: string | null = go;
  for (let i = 0; i < 5 && at?.startsWith(base); i++) at = (await visit(at)).to;
  return new URL(at!);
}
async function approve(who: Person, started: Awaited<ReturnType<typeof begin>>) {
  const said = await who.post(`/v1/connect/${started.ask}`, { allow: true });
  expect(said.status).toBe(201);
  return follow(started.visit, said.body.go);
}
const swap = (s: Awaited<ReturnType<typeof begin>>, code: string, over: Record<string, string> = {}) =>
  form("/oauth/token", {
    grant_type: "authorization_code",
    client_id: s.client_id,
    redirect_uri: s.returnsTo,
    code,
    code_verifier: s.verifier,
    resource: `${base}/mcp`,
    ...over,
  });
async function connect(who: Person, over: Start = {}) {
  const started = await begin(over);
  const back = await approve(who, started);
  const r = await swap(started, back.searchParams.get("code")!);
  expect(r.status).toBe(200);
  const { connections } = (await who.get<Connections>("/v1/connections")).body;
  return { ...r.body, client_id: started.client_id, id: connections[0]!.id } as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    client_id: string;
    id: string;
  };
}
const raw = (token: string | null, body: unknown = { jsonrpc: "2.0", id: 1, method: "tools/list" }, headers = {}) =>
  fetch(`${base}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...headers,
    },
    body: JSON.stringify(body),
  });
async function mcp<T>(token: string, job: (c: Client) => Promise<T>): Promise<T> {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  try {
    return await job(client);
  } finally {
    await client.close();
  }
}
const tool = (token: string, name: string, args: Record<string, unknown> = {}) =>
  mcp(token, async (c) => {
    const r = await c.callTool({ name, arguments: args });
    return { failed: r.isError === true, text: (r.content as { text: string }[]).map((x) => x.text).join("\n") };
  });

beforeAll(async () => {
  const s = await start();
  h = s.app;
  base = s.address;
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
});
afterAll(() => h.close());
beforeEach(async () => {
  await turn(true);
  await h.db.system((q) => q.query("delete from connections"));
});

describe("before anyone allows it", () => {
  it("is off until an admin switches it on, and says nothing about itself", async () => {
    expect(DEFAULT_RECALL_SETTINGS.features.connect).toBe(false);
    const live = await connect(ada);
    await turn(false);
    for (const path of [
      "/.well-known/oauth-protected-resource/mcp",
      "/.well-known/oauth-authorization-server",
      "/oauth/authorize?client_id=x",
      "/oauth/jwks",
      `/oauth/ask/${"a".repeat(43)}`,
      `/oauth/ask/${"a".repeat(43)}/done`,
    ])
      expect((await fetch(base + path, { redirect: "manual" })).status, path).toBe(404);
    expect((await raw(live.access_token)).status).toBe(404);
    expect((await register({ redirect_uris: [CLAUDE] })).status).toBe(404);
    expect((await form("/oauth/token", {})).status).toBe(404);
    expect((await h.as(null).get("/v1/open")).body.connect).toBe(false);
    expect((await ada.get("/v1/me")).body.features.connect).toBe(false);
    // The person can still see it and remove it.
    const mine = (await ada.get<Connections>("/v1/connections")).body;
    expect(mine).toMatchObject({ open: false, address: null, connections: [{ name: "Claude" }] });
    expect((await ada.del(`/v1/connections/${mine.connections[0]!.id}`)).status).toBe(204);
  });
  it("stays closed without its public addresses, even when switched on", async () => {
    const plain = await startApp();
    try {
      await turn(true, plain);
      expect((await plain.as(null).get("/v1/open")).body.connect).toBe(false);
      expect((await plain.as(null, null).post("/mcp")).status).toBe(404);
    } finally {
      await plain.close();
    }
  });
  it("tells an app without a token where to sign in", async () => {
    const res = await raw(null);
    expect(res.status).toBe(401);
    const challenge = res.headers.get("www-authenticate")!;
    expect(challenge).toContain(`resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`);
    expect(challenge).toContain('scope="career:add"');
    const about = await (await fetch(/resource_metadata="([^"]+)"/.exec(challenge)![1]!)).json();
    expect(about).toMatchObject({ resource: `${base}/mcp`, authorization_servers: [base] });
    const server = await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json();
    expect(server).toMatchObject({
      issuer: base,
      token_endpoint: `${base}/oauth/token`,
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      scopes_supported: ["career:add"],
    });
  });
  it.each([
    ["a stranger's site", "https://evil.example/callback"],
    ["a look-alike host", "https://claude.ai.evil.example/api/mcp/auth_callback"],
    ["another page on Claude's site", "https://claude.ai/anything"],
    ["a name hidden in front of the host", "https://claude.ai@evil.example/api/mcp/auth_callback"],
    ["a made-up scheme", "javascript:alert(1)"],
    ["plain http somewhere else", "http://evil.example/callback"],
  ])("never lets a code go to %s", async (_what, address) => {
    expect((await register({ client_name: "Claude", redirect_uris: [address] })).status).toBe(400);
    expect((await register({ client_name: "Claude", redirect_uris: [CLAUDE, address] })).status).toBe(400);
  });
  it("never fetches a description from an unknown site, and explains in Recall", async () => {
    const query = new URLSearchParams({
      client_id: "https://evil.example/client.json",
      redirect_uri: CLAUDE,
      response_type: "code",
    });
    const r = await browser()(`${base}/oauth/authorize?${query}`);
    expect(r).toMatchObject({ status: 303, to: `${WEB}/connect?problem=1` });
  });
  it("needs PKCE, and refuses a token for another server", async () => {
    expect(new URL((await begin({ over: { code_challenge: "" } })).first.to!).searchParams.get("error")).toBe(
      "invalid_request",
    );
    expect(
      new URL((await begin({ over: { resource: "https://other.example/mcp" } })).first.to!).searchParams.get("error"),
    ).toBe("invalid_target");
  });
});

describe("asking the person", () => {
  it("names the app by where the code goes, not by what it calls itself", async () => {
    const fake = await begin({ name: "Your bank" });
    expect((await ada.get(`/v1/connect/${fake.ask}`)).body).toEqual({
      name: "Claude",
      returnsTo: "claude.ai",
      onThisComputer: false,
    });
    const local = await begin({ name: "Codex <b>", returnsTo: LOCAL });
    expect((await ada.get(`/v1/connect/${local.ask}`)).body).toEqual({
      name: "Codex b",
      returnsTo: "localhost",
      onThisComputer: true,
    });
  });
  it("lets an app on the computer use another port", async () => {
    const s = await begin({ returnsTo: LOCAL });
    const query = new URLSearchParams({
      client_id: s.client_id,
      redirect_uri: "http://localhost:50123/callback",
      response_type: "code",
      code_challenge: "a".repeat(43),
      code_challenge_method: "S256",
    });
    expect((await browser()(`${base}/oauth/authorize?${query}`)).to).toContain("/oauth/ask/");
  });
  it("needs a signed-in person", async () => {
    const s = await begin();
    expect((await h.as(null).get(`/v1/connect/${s.ask}`)).status).toBe(401);
    expect((await h.as(null).post(`/v1/connect/${s.ask}`, { allow: true })).status).toBe(401);
    expect((await h.as(ada.token, null).post(`/v1/connect/${s.ask}`, { allow: true })).status).toBe(401);
  });
  it("tells the app when the person says no", async () => {
    const s = await begin();
    const said = await ada.post(`/v1/connect/${s.ask}`, { allow: false });
    const back = await follow(s.visit, said.body.go);
    expect(back.origin).toBe("https://claude.ai");
    expect(Object.fromEntries(back.searchParams)).toMatchObject({
      error: "access_denied",
      state: "their-state",
      iss: base,
    });
    expect((await ada.get("/v1/connections")).body.connections).toEqual([]);
  });
  it("connects nothing when the yes came from somebody else's browser", async () => {
    // A stranger starts, and sends Ada the page. She allows it, but her browser is not the one that began.
    const stranger = await begin();
    const said = await ada.post(`/v1/connect/${stranger.ask}`, { allow: true });
    expect((await browser()(said.body.go)).to).toBe(`${WEB}/connect?problem=1`);
    // The stranger's browser has no ticket: finishing without one is a "no", and a made-up one is refused.
    const forged = signToken({ aud: "recall-connect", sub: "x", state: stranger.ask, secret: "z".repeat(40) });
    const done = `${base}/oauth/ask/${stranger.ask}/done`;
    expect((await stranger.visit(`${done}?ticket=${forged}`)).to).toBe(`${WEB}/connect?problem=1`);
    expect((await follow(stranger.visit, done)).searchParams.get("error")).toBe("access_denied");
    expect((await ada.get("/v1/connections")).body.connections).toEqual([]);
  });
  it("does not accept a yes meant for another request", async () => {
    const [one, two] = [await begin(), await begin()];
    const said = await ada.post(`/v1/connect/${one.ask}`, { allow: true });
    const ticket = new URL(said.body.go).searchParams.get("ticket")!;
    expect((await two.visit(`${base}/oauth/ask/${two.ask}/done?ticket=${ticket}`)).to).toContain("problem=1");
  });
  it("works once, and an old or invented request is refused in plain words", async () => {
    const s = await begin();
    await approve(ada, s);
    for (const ask of [s.ask, "a".repeat(43), "short"]) {
      const r = await ada.post(`/v1/connect/${ask}`, { allow: true });
      expect(r.status).toBe(404);
      expect(r.body.message).toMatch(/Start again from your AI app/);
    }
    expect((await ada.post(`/v1/connect/${(await begin()).ask}`, {})).status).toBe(400);
  });
  it("asks again the next time, even in the same browser as someone else", async () => {
    const s = await begin();
    await approve(ada, s);
    const query = new URLSearchParams({
      client_id: s.client_id,
      redirect_uri: CLAUDE,
      response_type: "code",
      code_challenge: "a".repeat(43),
      code_challenge_method: "S256",
    });
    const again = await s.visit(`${base}/oauth/authorize?${query}`);
    const ask = /ask\/([\w-]+)$/.exec(again.to!)![1]!;
    const said = await ben.post(`/v1/connect/${ask}`, { allow: true });
    expect((await follow(s.visit, said.body.go)).searchParams.get("code")).toBeTruthy();
    expect((await ben.get("/v1/connections")).body.connections).toHaveLength(1);
  });
  it("stops at ten connected apps", async () => {
    await h.db.system((q) =>
      q.query(
        `insert into connections (account_id, name, expires_at)
         select a.id, 'Claude', now() + interval '1 day' from accounts a, generate_series(1, 10) where a.email = 'ada@example.com'`,
      ),
    );
    const r = await ada.post(`/v1/connect/${(await begin()).ask}`, { allow: true });
    expect([r.status, r.body.code]).toEqual([409, "TOO_MANY"]);
  });
  it("never connects the demo, but shows it what connected apps look like", async () => {
    const demo = h.as((await h.as(null).post("/v1/auth/demo")).body.token);
    const shown = (await demo.get<Connections>("/v1/connections")).body;
    expect(shown).toMatchObject({ open: true, address: null });
    expect(shown.connections.map((c) => c.name).sort()).toEqual(["Claude", "Codex"]);
    const r = await demo.post(`/v1/connect/${(await begin()).ask}`, { allow: true });
    expect([r.status, r.body.code]).toEqual([403, "DEMO"]);
    // Even a token pointed at the demo by hand opens nothing.
    const t = await connect(ada);
    await h.db.system((q) =>
      q.query("update connections set account_id = (select id from accounts where is_demo limit 1) where id = $1", [
        t.id,
      ]),
    );
    expect((await raw(t.access_token)).status).toBe(401);
  });
});

describe("tokens", () => {
  it("are short-lived, random, and stored only as hashes", async () => {
    const t = await connect(ada);
    expect(t.expires_in).toBe(1800);
    const rows = await h.db.system((q) =>
      q.query("select id_hash, payload::text as p from connection_records where connection_id = $1", [t.id]),
    );
    expect(rows.length).toBeGreaterThan(2);
    for (const secret of [t.access_token, t.refresh_token]) {
      expect(JSON.stringify(rows)).not.toContain(secret);
      expect(rows.map((r) => r.id_hash)).toContain(createHash("sha256").update(secret).digest("hex"));
    }
  });
  it("refuses a wrong, made-up or expired one", async () => {
    const t = await connect(ada);
    expect((await raw(t.access_token)).status).toBe(200);
    // A renewal token and a Recall session are not access tokens.
    for (const wrong of ["x".repeat(43), t.refresh_token, ada.token, `${t.access_token}x`]) {
      const res = await raw(wrong);
      expect(res.status).toBe(401);
      expect(res.headers.get("www-authenticate")).toContain('error="invalid_token"');
    }
    // And an access token is not a Recall session.
    expect((await h.as(t.access_token).get("/v1/me")).status).toBe(401);
    await h.db.system((q) =>
      q.query("update connection_records set expires_at = now() - interval '1 second' where model = 'AccessToken'"),
    );
    expect((await raw(t.access_token)).status).toBe(401);
  });
  it("gives a code once, to the app that asked, with its secret", async () => {
    const s = await begin();
    const code = (await approve(ada, s)).searchParams.get("code")!;
    const other = await begin();
    expect((await swap(s, code, { code_verifier: "b".repeat(43) })).body.error).toBe("invalid_grant");
    expect((await swap(s, code, { client_id: other.client_id })).body.error).toBe("invalid_grant");
    const [a, b] = await Promise.all([swap(s, code), swap(s, code)]);
    expect([a.status, b.status].sort()).toEqual([200, 400]);
  });
  it("renews, and a renewal token used twice ends the connection", async () => {
    const t = await connect(ada);
    const renew = (refresh_token: string) =>
      form("/oauth/token", { grant_type: "refresh_token", client_id: t.client_id, refresh_token });
    const next = await renew(t.refresh_token);
    expect(next.status).toBe(200);
    expect((await raw(next.body.access_token)).status).toBe(200);
    expect((await renew(t.refresh_token)).body.error).toBe("invalid_grant");
    expect((await raw(next.body.access_token)).status).toBe(401);
    expect((await renew(next.body.refresh_token)).body.error).toBe("invalid_grant");
    expect((await ada.get("/v1/connections")).body.connections).toEqual([]);
  });
  it("stops at once when the person removes the app", async () => {
    const t = await connect(ada);
    // Someone else's connection looks like nothing at all.
    expect((await ben.get("/v1/connections")).body.connections).toEqual([]);
    expect((await ben.del(`/v1/connections/${t.id}`)).status).toBe(404);
    expect((await h.as(null).del(`/v1/connections/${t.id}`)).status).toBe(401);
    expect((await raw(t.access_token)).status).toBe(200);
    expect((await ada.del(`/v1/connections/${t.id}`)).status).toBe(204);
    expect((await raw(t.access_token)).status).toBe(401);
    const renewed = await form("/oauth/token", {
      grant_type: "refresh_token",
      client_id: t.client_id,
      refresh_token: t.refresh_token,
    });
    expect(renewed.body.error).toBe("invalid_grant");
    expect((await ada.del(`/v1/connections/${t.id}`)).status).toBe(404);
    expect((await ada.del("/v1/connections/not-an-id")).status).toBe(404);
  });
  it("stops when the app disconnects itself", async () => {
    const t = await connect(ada);
    expect((await form("/oauth/revoke", { client_id: t.client_id, token: t.access_token })).status).toBe(200);
    expect((await raw(t.access_token)).status).toBe(401);
    expect((await ada.get("/v1/connections")).body.connections).toEqual([]);
  });
  it("stops when an admin shuts the person out, and when they close their account", async () => {
    const cy = await h.signIn("ben@example.com");
    const t = await connect(cy);
    await h.db.system((q) => q.query("update people set status = 'removed' where email = 'ben@example.com'"));
    expect((await raw(t.access_token)).status).toBe(401);
    await h.db.system((q) => q.query("update people set status = 'free' where email = 'ben@example.com'"));
    expect((await raw(t.access_token)).status).toBe(200);
    expect((await cy.del("/v1/me")).status).toBe(204);
    expect((await raw(t.access_token)).status).toBe(401);
    expect(
      await h.db.system((q) => q.query("select 1 from connection_records where connection_id = $1", [t.id])),
    ).toEqual([]);
    ben = await h.signIn("ben@example.com");
  });
});

describe("what a connected app can do", () => {
  it("reads the guide, sends history, and sees counts but never what is stored", async () => {
    const t = await connect(ada);
    const names = await mcp(t.access_token, async (c) => (await c.listTools()).tools.map((x) => x.name));
    expect(names.sort()).toEqual(["get_career_guide", "get_import_status", "submit_career_memory"]);
    expect((await tool(t.access_token, "get_career_guide")).text).toContain("## 4. Decisions and problems");
    expect((await tool(t.access_token, "get_import_status")).text).toMatch(/no such import/);

    const sent = await tool(t.access_token, "submit_career_memory", { text: HISTORY });
    expect(sent.failed).toBe(false);
    const id = /Import id: ([0-9a-f-]{36})/.exec(sent.text)![1]!;
    await h.drain();
    const status = await tool(t.access_token, "get_import_status", { import_id: id });
    expect(status.text).toContain(`${WEB}/memory?state=waiting`);
    expect(status.text).toMatch(/^Sorted: \d+ found/);
    expect(status.text).not.toMatch(/Kudi|payout|PostgreSQL/i);

    // It all waits for the person, and says where it came from.
    const items = (await ada.get("/v1/memory/items")).body.items;
    expect(items.length).toBeGreaterThan(2);
    for (const i of items) expect(i).toMatchObject({ state: "waiting", origin: "app", originLabel: "Claude" });
    const mine = (await ada.get<Connections>("/v1/connections")).body.connections[0]!;
    expect(mine.lastUsedAt).not.toBeNull();
    // What it sent shows beside it: how many items, never which.
    expect(mine.sent).toEqual({ state: "ready", items: items.length, at: expect.any(String) });

    // The same text again adds nothing, from this app or another.
    const again = await tool((await connect(ada)).access_token, "submit_career_memory", { text: HISTORY });
    expect(again.text).toMatch(/already has this text/);
    expect(again.text).toContain(id);
    expect((await ada.get("/v1/memory/items")).body.items).toHaveLength(items.length);

    // Another person's app cannot ask about it.
    const other = await connect(ben);
    expect((await tool(other.access_token, "get_import_status", { import_id: id })).text).toMatch(/no such import/);
  });
  it("two copies sent together make one import", async () => {
    const t = await connect(ben);
    const text = `${HISTORY}\n### Night shift\nRan the night shift for a year.\n`;
    await Promise.all([1, 2].map(() => tool(t.access_token, "submit_career_memory", { text })));
    const rows = await h.db.system((q) =>
      q.query("select i.id from imports i join accounts a on a.id = i.account_id where a.email = 'ben@example.com'"),
    );
    expect(rows).toHaveLength(1);
    await h.drain();
  });
  it.each([
    ["nothing", {}],
    ["too little", { text: "hi" }],
    ["too much", { text: "a".repeat(60_001) }],
    ["the wrong kind of thing", { text: 7 }],
  ])("refuses %s", async (_what, args) => {
    const t = await connect(ada);
    const before = (await ada.get("/v1/memory/imports")).body.length;
    const failed = await tool(t.access_token, "submit_career_memory", args).then(
      (r) => r.failed,
      () => true,
    );
    expect(failed).toBe(true);
    expect((await ada.get("/v1/memory/imports")).body).toHaveLength(before);
  });
  it("refuses a huge request, a bad id, an unknown tool and a page on another site", async () => {
    const t = await connect(ada);
    expect(
      (await raw(t.access_token, { jsonrpc: "2.0", id: 1, method: "x", params: "a".repeat(400_001) })).status,
    ).toBe(413);
    expect(
      (await tool(t.access_token, "get_import_status", { import_id: "1" }).catch(() => ({ failed: true }))).failed,
    ).toBe(true);
    expect((await tool(t.access_token, "read_memory").catch(() => ({ failed: true }))).failed).toBe(true);
    expect((await raw(t.access_token, undefined, { Origin: "https://evil.example" })).status).toBe(403);
  });
  it("keeps to the daily limit everyone has", async () => {
    const t = await connect(ada);
    await h.db.system((q) =>
      q.query(
        `insert into usage_days (account_id, day, what, used) select id, (now() at time zone 'utc')::date, 'sort', 1000 from accounts where email = 'ada@example.com'
         on conflict (account_id, day, what) do update set used = 1000`,
      ),
    );
    const r = await tool(t.access_token, "submit_career_memory", { text: `${HISTORY}\nOne more line of history.` });
    expect(r.failed).toBe(true);
    expect(r.text).toMatch(/today|tomorrow/i);
  });
});

it("slows down an app that calls too often, and all of a person's apps together", async () => {
  const was = { h, base, ada };
  const s = await start({ RATE_LIMIT: "12" });
  try {
    h = s.app;
    base = s.address;
    await turn(true);
    ada = await h.signIn("ada@example.com");
    const [one, two] = [await connect(ada), await connect(ada)];
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await raw(one.access_token)).status);
    expect(new Set(codes)).toEqual(new Set([200]));
    const over = await raw(one.access_token);
    expect(over.status).toBe(429);
    expect(over.headers.get("retry-after")).toBeTruthy();
    expect((await raw(two.access_token)).status).toBe(429);
  } finally {
    await h.close();
    ({ h, base, ada } = was);
  }
});
