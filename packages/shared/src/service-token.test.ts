import { describe, expect, it } from "vitest";
import { signServiceToken, verifyServiceToken } from "./service-token.js";

const secret = "s".repeat(40);
const at = new Date("2026-11-29T10:00:00Z");
const later = (s: number) => new Date(at.getTime() + s * 1000);

describe("service token", () => {
  it("round-trips the signed-in email, lower case", () => {
    const t = signServiceToken(" Ada@Example.com ", secret, at);
    expect(verifyServiceToken(t, secret, later(5))?.sub).toBe("ada@example.com");
  });
  it("expires after its lifetime", () => {
    const t = signServiceToken("a@x.com", secret, at, 60);
    expect(verifyServiceToken(t, secret, later(60))).not.toBeNull();
    expect(verifyServiceToken(t, secret, later(61))).toBeNull();
  });
  it("refuses another secret, a changed body and junk", () => {
    const t = signServiceToken("a@x.com", secret, at);
    expect(verifyServiceToken(t, "t".repeat(40), at)).toBeNull();
    const [, sig] = t.split(".");
    const forged = `${Buffer.from(JSON.stringify({ sub: "admin@x.com", aud: "dosinex-api", iat: 0, exp: 9e9 })).toString("base64url")}.${sig}`;
    expect(verifyServiceToken(forged, secret, at)).toBeNull();
    for (const bad of [undefined, "", "a.b.c", "nodot", 42]) expect(verifyServiceToken(bad, secret, at)).toBeNull();
  });
  it("refuses a token issued in the future", () => {
    const t = signServiceToken("a@x.com", secret, later(120));
    expect(verifyServiceToken(t, secret, at)).toBeNull();
  });
  it("will not sign with a short secret", () => {
    expect(() => signServiceToken("a@x.com", "short", at)).toThrow(/32 characters/);
  });
});
