import { createHash, randomBytes } from "node:crypto";
import type { SessionStart } from "@dosinex/recall";
import type { DesktopApproved, DesktopAskMade } from "@dosinex/recall/desktop";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp, type Harness } from "../testing/harness.js";

let h: Harness;
beforeAll(async () => void (h = await startApp()));
afterAll(() => h.close());

/** What the desktop app makes: a secret it keeps, and the challenge it sends. */
const pair = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};
const STATE = "d".repeat(24);
async function approved(email = "ada@example.com") {
  const { verifier, challenge } = pair();
  const ask = await h.as(null).post<DesktopAskMade>("/v1/auth/desktop/asks", { challenge, state: STATE });
  expect(ask.status).toBe(201);
  const person = await h.signIn(email);
  const ok = await person.post<DesktopApproved>(`/v1/auth/desktop/asks/${ask.body.id}/approve`, {});
  expect(ok.status).toBe(201);
  return { verifier, askId: ask.body.id, person, ...ok.body };
}

describe("signing the desktop app in through the browser", () => {
  it("gives the app its own session for the right code and secret", async () => {
    const { verifier, code, state } = await approved();
    expect(state).toBe(STATE);
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const r = await h.as(null).post<SessionStart>("/v1/auth/desktop/redeem", { code: code.toLowerCase(), verifier });
    expect(r.status).toBe(200);
    expect((await h.as(r.body.token).get("/v1/me")).body).toMatchObject({ email: "ada@example.com" });
  });

  it("works once, even when two redeems arrive together", async () => {
    const { verifier, code } = await approved();
    const both = await Promise.all([1, 2].map(() => h.as(null).post("/v1/auth/desktop/redeem", { code, verifier })));
    expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it("opens nothing with the code alone", async () => {
    const { code } = await approved();
    const wrong = await h.as(null).post("/v1/auth/desktop/redeem", { code, verifier: pair().verifier });
    expect(wrong.status).toBe(400);
    expect(wrong.body).toMatchObject({ code: "OLD_CODE" });
  });

  it("throws the code away after too many wrong secrets", async () => {
    const { verifier, code } = await approved();
    for (let i = 0; i < 5; i++) await h.as(null).post("/v1/auth/desktop/redeem", { code, verifier: pair().verifier });
    expect((await h.as(null).post("/v1/auth/desktop/redeem", { code, verifier })).status).toBe(400);
  });

  it("refuses an old code", async () => {
    const { verifier, code, askId } = await approved();
    await h.db.system((q) => q.query("update desktop_asks set expires_at = now() - interval '1 second' where id = $1", [askId]));
    expect((await h.as(null).post("/v1/auth/desktop/redeem", { code, verifier })).status).toBe(400);
  });

  it("lets only a signed-in person approve, and never the demo", async () => {
    const { challenge } = pair();
    const ask = await h.as(null).post<DesktopAskMade>("/v1/auth/desktop/asks", { challenge, state: STATE });
    expect((await h.as(null).post(`/v1/auth/desktop/asks/${ask.body.id}/approve`, {})).status).toBe(401);
    const demo = await h.as(null).post<SessionStart>("/v1/auth/demo", {});
    if (demo.status === 201) {
      const r = await h.as(demo.body.token).post(`/v1/auth/desktop/asks/${ask.body.id}/approve`, {});
      expect(r.status).toBe(403);
    }
  });

  it("keeps an ask to the person who approved it first", async () => {
    const { askId } = await approved("ada@example.com");
    const ben = await h.signIn("ben@example.com");
    expect((await ben.post(`/v1/auth/desktop/asks/${askId}/approve`, {})).status).toBe(400);
  });

  it("checks what the app sends, and needs the web server's secret", async () => {
    for (const body of [{}, { challenge: "short", state: STATE }, { challenge: "a".repeat(43), state: "<x>" }])
      expect((await h.as(null).post("/v1/auth/desktop/asks", body)).status).toBe(400);
    expect((await h.as(null).post("/v1/auth/desktop/redeem", { code: "nope", verifier: "v".repeat(43) })).status).toBe(400);
    const { challenge } = pair();
    expect((await h.as(null, null).post("/v1/auth/desktop/asks", { challenge, state: STATE })).status).toBe(401);
  });
});
