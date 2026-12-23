import { describe, expect, it } from "vitest";
import { signToken, verifyToken } from "./tokens.js";

const secret = "s".repeat(40);
const now = new Date("2026-12-23T10:00:00Z");

describe("tokens between Recall and Dosinex", () => {
  it("reads back a genuine token", () => {
    const t = signToken({ aud: "recall-handoff", sub: "Ada@Example.com", secret, now, name: "Ada", state: "abc" });
    expect(verifyToken(t, { aud: "recall-handoff", secret, now })).toMatchObject({
      sub: "ada@example.com",
      name: "Ada",
      state: "abc",
    });
  });
  it("refuses another audience, another secret, a changed body and an expired token", () => {
    const t = signToken({ aud: "recall-handoff", sub: "a@b.co", secret, now });
    expect(verifyToken(t, { aud: "dosinex-recall", secret, now })).toBeNull();
    expect(verifyToken(t, { aud: "recall-handoff", secret: "x".repeat(40), now })).toBeNull();
    expect(verifyToken(`A${t.slice(1)}`, { aud: "recall-handoff", secret, now })).toBeNull();
    expect(verifyToken(t, { aud: "recall-handoff", secret, now: new Date(now.getTime() + 61_000) })).toBeNull();
    for (const junk of ["", "a.b.c", null, 4, "x".repeat(5000)])
      expect(verifyToken(junk, { aud: "recall-handoff", secret, now })).toBeNull();
  });
  it("gives every token its own id, so one can be spent once", () => {
    const id = () =>
      verifyToken(signToken({ aud: "recall-handoff", sub: "a@b.co", secret, now }), {
        aud: "recall-handoff",
        secret,
        now,
      })?.jti;
    expect(id()).not.toBe(id());
  });
  it("will not sign with a short secret", () => {
    expect(() => signToken({ aud: "recall-handoff", sub: "a@b.co", secret: "short" })).toThrow(/32/);
  });
});
