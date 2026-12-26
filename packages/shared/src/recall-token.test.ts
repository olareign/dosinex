import { describe, expect, it } from "vitest";
import { signRecallHandoff, verifyRecallRequest } from "./recall-token.js";

const secret = "s".repeat(40);
const now = new Date("2026-12-23T10:00:00Z");
// Made by packages/recall/src/tokens.ts signToken({ aud: "dosinex-recall", sub: "Ada@Example.com", secret, now }).
const FROM_RECALL =
  "eyJhdWQiOiJkb3NpbmV4LXJlY2FsbCIsInN1YiI6ImFkYUBleGFtcGxlLmNvbSIsImp0aSI6IjAwZWY5MjgwLTE4MGQtNDFhZC1iOTNkLWUzZDJjYWY0YzhkYiIsImlhdCI6MTc5ODAyMDAwMCwiZXhwIjoxNzk4MDIwMDYwfQ.eyj9Z9xXqQw2J87IrSgsirDKowRtEgaaFX0fK-mKbK4";

// The same, with aud: "recall-forgot".
const FORGOT =
  "eyJhdWQiOiJyZWNhbGwtZm9yZ290Iiwic3ViIjoiYWRhQGV4YW1wbGUuY29tIiwianRpIjoiMzkwMzA5YjYtY2FjNi00NWExLWIwNzQtM2QzNzRkNDAwNTJhIiwiaWF0IjoxNzk4MDIwMDAwLCJleHAiOjE3OTgwMjAwNjB9.d8JkMfmUhfxLE9uJ-KfnsO5vwSqGCrWvT0Fe_t0mrP0";

describe("tokens swapped with Recall", () => {
  it("reads a token Recall made", () => {
    expect(verifyRecallRequest(FROM_RECALL, secret, now)).toEqual({ email: "ada@example.com" });
  });
  it("keeps a forgotten password and everything else apart", () => {
    expect(verifyRecallRequest(FORGOT, secret, now, "recall-forgot")).toEqual({ email: "ada@example.com" });
    expect(verifyRecallRequest(FORGOT, secret, now)).toBeNull();
    expect(verifyRecallRequest(FROM_RECALL, secret, now, "recall-forgot")).toBeNull();
  });
  it("refuses an old one, another secret, a changed one, and its own hand-over token", () => {
    expect(verifyRecallRequest(FROM_RECALL, secret, new Date(now.getTime() + 61_000))).toBeNull();
    expect(verifyRecallRequest(FROM_RECALL, "x".repeat(40), now)).toBeNull();
    expect(verifyRecallRequest(`x${FROM_RECALL.slice(1)}`, secret, now)).toBeNull();
    expect(verifyRecallRequest(FROM_RECALL, undefined, now)).toBeNull();
    const handoff = signRecallHandoff({ email: "a@b.co", name: "A", state: "s", secret, now });
    expect(verifyRecallRequest(handoff, secret, now)).toBeNull();
  });
});
