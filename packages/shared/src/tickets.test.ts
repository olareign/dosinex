import { describe, expect, it } from "vitest";
import { signServiceToken, verifyServiceToken } from "./service-token.js";
import { signTicket, verifyTicket } from "./tickets.js";

const S = "x".repeat(40);
const now = new Date("2026-11-29T10:00:00Z");

describe("tickets", () => {
  it("accepts a genuine ticket for its own purpose", () => {
    const t = signTicket({ purpose: "media-put", id: "inv", scope: "camera" }, S, now);
    expect(verifyTicket(t, "media-put", S, now)).toMatchObject({ id: "inv", scope: "camera" });
  });
  it("refuses another purpose, an expired ticket and a wrong secret", () => {
    const t = signTicket({ purpose: "media-put", id: "inv", scope: "camera" }, S, now, 60);
    expect(verifyTicket(t, "media-get", S, now)).toBeNull();
    expect(verifyTicket(t, "media-put", S, new Date(now.getTime() + 61_000))).toBeNull();
    expect(verifyTicket(t, "media-put", "y".repeat(40), now)).toBeNull();
    expect(verifyTicket(`${t}x`, "media-put", S, now)).toBeNull();
  });
  it("never crosses with a service token either way", () => {
    const service = signServiceToken("a@b.co", S, now);
    expect(verifyTicket(service, "media-put", S, now)).toBeNull();
    const ticket = signTicket({ purpose: "media-get", id: "m", scope: "" }, S, now);
    expect(verifyServiceToken(ticket, S, now)).toBeNull();
  });
});
