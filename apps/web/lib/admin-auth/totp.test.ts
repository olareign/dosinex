import { describe, expect, it } from "vitest";
import { base32, codeAt, matchStep, otpauthUrl, readableSecret, stepAt } from "./totp";

// RFC 6238 appendix B: the ASCII secret "12345678901234567890", SHA-1. The RFC lists 8 digits; ours are the last 6.
const SECRET = Buffer.from("12345678901234567890");
const at = (seconds: number) => new Date(seconds * 1000);

describe("authenticator codes", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("matches the published value at %d seconds", (seconds, code) => {
    expect(codeAt(SECRET, stepAt(at(seconds)))).toBe(code);
  });

  it("accepts a phone clock up to 30 seconds out, and no more", () => {
    const now = at(1_800_000_000);
    const step = stepAt(now);
    for (const d of [-1, 0, 1]) expect(matchStep(SECRET, codeAt(SECRET, step + d), now)).toBe(step + d);
    for (const d of [-2, 2]) expect(matchStep(SECRET, codeAt(SECRET, step + d), now)).toBeNull();
    for (const bad of ["", "12345", "abcdef", "1234567"]) expect(matchStep(SECRET, bad, now)).toBeNull();
  });

  it("writes base32 and the address the QR code carries", () => {
    expect(base32(Buffer.from("foobar"))).toBe("MZXW6YTBOI"); // RFC 4648
    expect(base32(SECRET)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(readableSecret(SECRET).startsWith("GEZD GNBV ")).toBe(true);
    const url = new URL(otpauthUrl(SECRET, "ada+x@example.com"));
    expect(url.searchParams.get("secret")).toBe(base32(SECRET));
    expect(url.searchParams.get("issuer")).toBe("Dosinex Admin");
    expect(decodeURIComponent(url.pathname)).toContain("Dosinex Admin:ada+x@example.com");
  });
});
