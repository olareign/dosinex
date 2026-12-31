import { describe, expect, it } from "vitest";
import { DesktopAsk, desktopReturn, readDesktopCode, readDesktopReturn, RedeemDesktop } from "./desktop";

describe("desktop sign-in", () => {
  it("reads a code however it was typed", () => {
    expect(readDesktopCode("k7qm-4xpa")).toBe("K7QM-4XPA");
    expect(readDesktopCode(" K7QM 4XPA ")).toBe("K7QM-4XPA");
    expect(readDesktopCode("K7QM4XPA")).toBe("K7QM-4XPA");
  });
  it("refuses what cannot be a code", () => {
    expect(readDesktopCode("K7QM-4XP")).toBeNull();
    // I, O, 0 and 1 are never used, so they are typos.
    expect(readDesktopCode("K7QM-4XP0")).toBeNull();
    expect(readDesktopCode("<script>")).toBeNull();
  });
  it("hands back only to the app's own address", () => {
    const url = desktopReturn("K7QM-4XPA", "s".repeat(24));
    expect(url).toBe(`dosinex-recall://signed-in?code=K7QM-4XPA&state=${"s".repeat(24)}`);
    expect(readDesktopReturn(url)).toEqual({ code: "K7QM-4XPA", state: "s".repeat(24) });
    expect(readDesktopReturn(url.replace("dosinex-recall", "https"))).toBeNull();
    expect(readDesktopReturn(url.replace("signed-in", "elsewhere"))).toBeNull();
    expect(readDesktopReturn("dosinex-recall://signed-in?code=K7QM-4XPA&state=short")).toBeNull();
  });
  it("checks the ask and the redeem", () => {
    expect(DesktopAsk.safeParse({ challenge: "a".repeat(43), state: "b".repeat(16) }).success).toBe(true);
    expect(DesktopAsk.safeParse({ challenge: "a".repeat(42), state: "b".repeat(16) }).success).toBe(false);
    expect(RedeemDesktop.safeParse({ code: "k7qm4xpa", verifier: "v".repeat(43) }).data?.code).toBe("K7QM-4XPA");
    expect(RedeemDesktop.safeParse({ code: "nope", verifier: "v".repeat(43) }).success).toBe(false);
  });
});
