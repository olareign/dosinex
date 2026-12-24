import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_RECALL_SETTINGS as SHIPPED } from "@dosinex/recall/admin";
import { type ExtensionCues, type ExtensionLink, UNPACKED_EXTENSION_ID } from "@dosinex/recall/extension";
import { HISTORY, SECRETS, startApp, type Caller, type Harness } from "../testing/harness.js";

let h: Harness;
let ada: Caller;
let ben: Caller;
beforeAll(async () => {
  h = await startApp();
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
  await ada.post("/v1/memory/imports/paste", { text: HISTORY });
  await h.drain();
  const story = (await ada.get("/v1/memory/items?kind=story")).body.items[0];
  await ada.post(`/v1/memory/items/${story.id}/state`, { state: "kept" });
  expect((await ada.post("/v1/cues", { itemId: story.id })).status).toBe(201);
});
afterAll(() => h.close());
beforeEach(() => turn(true));

async function turn(extension: boolean) {
  const { version } = (await h.admin().get("/v1/admin/settings")).body;
  const settings = { ...SHIPPED, features: { ...SHIPPED.features, extension } };
  expect((await h.admin().put("/v1/admin/settings", { settings, version })).status).toBe(200);
}
const url64 = () => randomBytes(32).toString("base64url");
function newAsk() {
  const verifier = url64();
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, body: { extension: UNPACKED_EXTENSION_ID, challenge, state: url64(), browser: "Chrome on Mac" } };
}
async function codeFor(who: Caller, ask = newAsk()) {
  const r = await who.post("/v1/extension/links", ask.body);
  expect(r.status).toBe(201);
  return { code: new URL(r.body.goTo).searchParams.get("code")!, verifier: ask.verifier };
}
async function connect(who: Caller) {
  const r = await h.as(null).post("/v1/extension/token", await codeFor(who));
  expect(r.status).toBe(201);
  return h.as(r.body.token);
}
const age = (set: string) => h.db.system((q) => q.query(`update extension_links set ${set}`));

describe("connecting the browser extension", () => {
  it("sends the code to the extension that asked, with its own state, and swaps it for a token", async () => {
    const ask = newAsk();
    const { goTo } = (await ada.post("/v1/extension/links", ask.body)).body;
    const back = new URL(goTo);
    expect(back.origin + back.pathname).toBe(`https://${UNPACKED_EXTENSION_ID}.chromiumapp.org/recall`);
    expect(back.searchParams.get("state")).toBe(ask.body.state);
    const r = await h
      .as(null)
      .post("/v1/extension/token", { code: back.searchParams.get("code"), verifier: ask.verifier });
    expect(r.status).toBe(201);
    const { body } = await h.as(r.body.token).get<ExtensionCues>("/v1/extension/cues");
    expect(body.isDemo).toBe(false);
    expect(body.cues).toHaveLength(1);
    expect(Object.keys(body.cues[0]!).sort()).toEqual(["basis", "cards", "id", "question", "story", "title"]);
    expect(body.cues[0]!.basis).toBe("memory");
  });

  it("refuses an extension we do not know, and a malformed ask", async () => {
    const { body } = newAsk();
    expect((await ada.post("/v1/extension/links", { ...body, extension: "a".repeat(32) })).body.code).toBe(
      "UNKNOWN_EXTENSION",
    );
    for (const bad of [{ extension: "https://evil.example" }, { challenge: "short" }, { state: "a b" }, { state: "" }])
      expect((await ada.post("/v1/extension/links", { ...body, ...bad })).status).toBe(400);
  });

  it("uses a code once, even when two requests arrive together", async () => {
    const code = await codeFor(ada);
    const both = await Promise.all([1, 2].map(() => h.as(null).post("/v1/extension/token", code)));
    expect(both.map((r) => r.status).sort()).toEqual([201, 401]);
  });

  it("refuses a code without the secret behind it, and keeps it for the extension that has it", async () => {
    const { code, verifier } = await codeFor(ada);
    expect((await h.as(null).post("/v1/extension/token", { code, verifier: url64() })).status).toBe(401);
    expect((await h.as(null).post("/v1/extension/token", { code })).status).toBe(400);
    expect((await h.as(null).post("/v1/extension/token", { code, verifier })).status).toBe(201);
  });

  it("refuses a code after two minutes", async () => {
    const code = await codeFor(ada);
    await age("code_expires_at = now() - interval '1 second' where code_hash is not null");
    expect((await h.as(null).post("/v1/extension/token", code)).body.code).toBe("ASK_AGAIN");
  });

  it("keeps only hashes, and at most ten browsers", async () => {
    const { code } = await codeFor(ada);
    const rows = JSON.stringify(await h.db.system((q) => q.query("select * from extension_links")));
    expect(rows).not.toContain(code);
    for (let i = 0; i < 12; i++) await connect(ada);
    expect((await ada.get("/v1/extension/links")).body).toHaveLength(10);
  });
});

describe("what the extension's token opens", () => {
  it("opens cues and nothing else", async () => {
    const ext = await connect(ada);
    expect((await ext.get("/v1/extension/cues")).status).toBe(200);
    for (const path of ["/v1/me", "/v1/home", "/v1/cues", "/v1/memory/items", "/v1/practices", "/v1/extension/links"])
      expect([path, (await ext.get(path)).status]).toEqual([path, 401]);
    expect((await ext.post("/v1/extension/links", newAsk().body)).status).toBe(401);
    expect((await ext.del("/v1/me")).status).toBe(401);
  });

  it("does not accept a Recall session, no token, or a caller that is not our web server", async () => {
    expect((await ada.get("/v1/extension/cues")).status).toBe(401);
    expect((await ada.del("/v1/extension/token")).status).toBe(401);
    expect((await h.as(null).get("/v1/extension/cues")).status).toBe(401);
    const r = await h.as(null).post("/v1/extension/token", await codeFor(ada));
    expect((await h.as(r.body.token, null).get("/v1/extension/cues")).status).toBe(401);
    expect((await h.as(r.body.token, `${SECRETS.web}x`).get("/v1/extension/cues")).status).toBe(401);
    expect((await h.as(null, null).post("/v1/extension/token", await codeFor(ada))).status).toBe(401);
  });

  it("stops working when it expires", async () => {
    const ext = await connect(ada);
    await age("expires_at = now() - interval '1 second'");
    expect((await ext.get("/v1/extension/cues")).status).toBe(401);
    expect((await ada.get("/v1/extension/links")).body).toEqual([]);
  });

  it("signs itself out", async () => {
    const ext = await connect(ada);
    expect((await ext.del("/v1/extension/token")).status).toBe(204);
    expect((await ext.get("/v1/extension/cues")).status).toBe(401);
  });

  it("shows only that person's cues", async () => {
    expect((await (await connect(ben)).get<ExtensionCues>("/v1/extension/cues")).body.cues).toEqual([]);
  });
});

describe("the Account page", () => {
  it("lists connected browsers and ends one at once, but never another person's", async () => {
    await age("expires_at = now() - interval '1 second'");
    const ext = await connect(ada);
    await ext.get("/v1/extension/cues");
    await codeFor(ada); // Approved but not yet connected, so not listed.
    const links = (await ada.get<ExtensionLink[]>("/v1/extension/links")).body;
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ browser: "Chrome on Mac", lastUsedAt: expect.any(String) });
    expect(Object.keys(links[0]!).sort()).toEqual(["browser", "connectedAt", "expiresAt", "id", "lastUsedAt"]);

    expect((await ben.get("/v1/extension/links")).body).toEqual([]);
    expect((await ben.del(`/v1/extension/links/${links[0]!.id}`)).status).toBe(404);
    expect((await ext.get("/v1/extension/cues")).status).toBe(200);
    expect((await ada.del(`/v1/extension/links/${links[0]!.id}`)).status).toBe(204);
    expect((await ext.get("/v1/extension/cues")).status).toBe(401);
    expect((await ada.del(`/v1/extension/links/${links[0]!.id}`)).status).toBe(404);
  });
});

describe("the admin switch", () => {
  it("ships switched off", () => expect(SHIPPED.features.extension).toBe(false));

  it("closes every way in and keeps connections easy to end", async () => {
    const ext = await connect(ada);
    const waiting = await codeFor(ada);
    await turn(false);
    expect((await ada.get("/v1/me")).body.features.extension).toBe(false);
    for (const r of [
      await ext.get("/v1/extension/cues"),
      await ada.post("/v1/extension/links", newAsk().body),
      await h.as(null).post("/v1/extension/token", waiting),
    ])
      expect(r).toMatchObject({ status: 403, body: { code: "PAUSED" } });
    const links = (await ada.get<ExtensionLink[]>("/v1/extension/links")).body;
    expect(links.length).toBeGreaterThan(0);
    expect((await ada.del(`/v1/extension/links/${links[0]!.id}`)).status).toBe(204);
    // Nothing was thrown away: a browser still connected works again when it opens.
    const other = await (async () => (await turn(true), connect(ada)))();
    await turn(false);
    await turn(true);
    expect((await other.get("/v1/extension/cues")).status).toBe(200);
  });

  it("still saves settings from a dashboard built before the switch existed", async () => {
    const { extension: _, ...older } = SHIPPED.features;
    const { version } = (await h.admin().get("/v1/admin/settings")).body;
    const r = await h.admin().put("/v1/admin/settings", { settings: { ...SHIPPED, features: older }, version });
    expect(r.status).toBe(200);
    expect((await ada.get("/v1/me")).body.features.extension).toBe(false);
  });
});

describe("who may keep using it", () => {
  const benId = async () => (await h.admin().get("/v1/admin/people?search=ben")).body.items[0].id as string;

  it("ends when an admin signs the person out, or removes them", async () => {
    const first = await connect(ben);
    expect((await h.admin().post(`/v1/admin/people/${await benId()}/sign-out`)).body.ended).toBeGreaterThan(0);
    expect((await first.get("/v1/extension/cues")).status).toBe(401);

    const second = await connect(await h.signIn("ben@example.com"));
    await h.admin().post(`/v1/admin/people/${await benId()}/access`, { to: "removed" });
    expect((await second.get("/v1/extension/cues")).status).toBe(401);
  });

  it("works in the demo for a day, with the demo's own cues, and goes with the account", async () => {
    const start = (await h.as(null).post("/v1/auth/demo")).body;
    const demo = h.as(start.token);
    expect((await demo.get("/v1/me")).body.features.extension).toBe(true);
    const ext = await connect(demo);
    const { body } = await ext.get<ExtensionCues>("/v1/extension/cues");
    expect(body.isDemo).toBe(true);
    expect(body.cues.length).toBeGreaterThan(0);
    const [link] = (await demo.get<ExtensionLink[]>("/v1/extension/links")).body;
    expect(new Date(link!.expiresAt).getTime()).toBeLessThan(Date.now() + 25 * 3_600_000);
    await turn(false);
    expect((await demo.get("/v1/me")).body.features.extension).toBe(false);
    expect((await ext.get("/v1/extension/cues")).body.code).toBe("PAUSED");
    await turn(true);
    await demo.del("/v1/me");
    expect((await ext.get("/v1/extension/cues")).status).toBe(401);
  });
});
