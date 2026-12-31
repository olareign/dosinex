import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isDoor, newAsk, signInAddress } from "./door";

describe("signing in through the browser", () => {
  it("sends only the challenge and the state, never the secret", () => {
    const ask = newAsk();
    const url = new URL(signInAddress("https://recall.dosinex.com", ask));
    expect(url.origin + url.pathname).toBe("https://recall.dosinex.com/desktop");
    expect([...url.searchParams.keys()].sort()).toEqual(["challenge", "state"]);
    expect(url.toString()).not.toContain(ask.verifier);
    expect(url.searchParams.get("challenge")).toBe(createHash("sha256").update(ask.verifier).digest("base64url"));
    expect(ask.challenge).toHaveLength(43);
    expect(ask.state.length).toBeGreaterThanOrEqual(16);
  });
  it("makes a new secret every time", () => {
    expect(newAsk().verifier).not.toBe(newAsk().verifier);
  });
  it("knows the sign-in pages", () => {
    expect(isDoor("/sign-in")).toBe(true);
    expect(isDoor("/sign-up")).toBe(true);
    expect(isDoor("/home")).toBe(false);
  });
});
