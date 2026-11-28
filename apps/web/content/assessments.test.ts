import { describe, expect, it } from "vitest";
import {
  allowanceWindow,
  autoMark,
  countingMarks,
  effectiveStatus,
  isAnswered,
  ItemInput,
  score,
  type Mark,
} from "./assessments";

describe("automatic marking", () => {
  it("gives full points for the right single choice, none otherwise", () => {
    const it1 = { kind: "single" as const, answerKey: { options: [1] }, points: 5 };
    expect(autoMark(it1, { choice: [1] })).toBe(5);
    expect(autoMark(it1, { choice: [0] })).toBe(0);
    expect(autoMark(it1, null)).toBe(0);
  });

  it("marks multiple choice all or nothing, ignoring order and repeats", () => {
    const it1 = { kind: "multi" as const, answerKey: { options: [0, 2] }, points: 4 };
    expect(autoMark(it1, { choice: [2, 0, 0] })).toBe(4);
    expect(autoMark(it1, { choice: [0] })).toBe(0);
    expect(autoMark(it1, { choice: [0, 1, 2] })).toBe(0);
  });

  it("accepts a gap answer regardless of case and spacing", () => {
    const it1 = { kind: "gap" as const, answerKey: { accept: ["Deferred tax"] }, points: 2 };
    expect(autoMark(it1, { text: "  deferred   TAX " })).toBe(2);
    expect(autoMark(it1, { text: "current tax" })).toBe(0);
  });

  it("allows a tolerance on numbers", () => {
    const it1 = { kind: "number" as const, answerKey: { value: 12.5, tolerance: 0.1 }, points: 3 };
    expect(autoMark(it1, { number: 12.58 })).toBe(3);
    expect(autoMark(it1, { number: 12.7 })).toBe(0);
    expect(autoMark(it1, { number: null })).toBe(0);
  });

  it("leaves a short answer for the recruiter unless it matches exactly", () => {
    const it1 = { kind: "short" as const, answerKey: { accept: ["IAS 8"] }, points: 2 };
    expect(autoMark(it1, { text: "ias 8" })).toBe(2);
    expect(autoMark(it1, { text: "IAS 8, I think" })).toBeNull();
  });

  it("never marks open answers itself", () => {
    expect(autoMark({ kind: "long", answerKey: null, points: 15 }, { text: "An essay" })).toBeNull();
    expect(autoMark({ kind: "file", answerKey: null, points: 20 }, { fileId: null })).toBeNull();
  });

  it("knows what counts as answered", () => {
    expect(isAnswered({ choice: [] })).toBe(false);
    expect(isAnswered({ text: "   " })).toBe(false);
    expect(isAnswered({ truth: false })).toBe(true);
    expect(isAnswered(null)).toBe(false);
  });
});

describe("question rules", () => {
  it("needs options and a correct one for choices", () => {
    const r = ItemInput.safeParse({ kind: "single", prompt: "Pick one", options: ["Only"], answerKey: null });
    expect(r.success).toBe(false);
  });
  it("refuses a correct option that is not in the list", () => {
    const r = ItemInput.safeParse({
      kind: "single",
      prompt: "Pick one",
      options: ["A", "B"],
      answerKey: { options: [4] },
    });
    expect(r.success).toBe(false);
  });
  it("needs a scoring guide for open questions", () => {
    expect(ItemInput.safeParse({ kind: "long", prompt: "Explain it", guide: [] }).success).toBe(false);
    expect(
      ItemInput.safeParse({
        kind: "long",
        prompt: "Explain it",
        guide: [{ text: "Names the standard", points: 5 }],
        points: 5,
      }).success,
    ).toBe(true);
  });
});

describe("marks that count", () => {
  const m = (itemId: string, points: number, source: Mark["source"], at: string): Mark => ({
    itemId,
    points,
    source,
    at,
  });

  it("ignores AI suggestions and lets the recruiter's newest mark win", () => {
    const marks = [
      m("q1", 1, "auto", "2026-01-01T00:00:00Z"),
      m("q1", 4, "ai", "2026-01-01T00:01:00Z"),
      m("q2", 9, "ai", "2026-01-01T00:01:00Z"),
    ];
    expect(countingMarks(marks).get("q1")!.points).toBe(1);
    expect(countingMarks(marks).has("q2")).toBe(false);
    const confirmed = [
      ...marks,
      m("q2", 7, "recruiter", "2026-01-01T00:02:00Z"),
      m("q2", 8, "recruiter", "2026-01-01T00:03:00Z"),
    ];
    expect(
      score(
        [
          { id: "q1", points: 5 },
          { id: "q2", points: 10 },
        ],
        confirmed,
      ),
    ).toEqual({ confirmed: 9, max: 15, waiting: 0, complete: true });
  });

  it("does not let a later automatic mark undo the recruiter's", () => {
    const marks = [m("q1", 5, "recruiter", "2026-01-01T00:00:00Z"), m("q1", 0, "auto", "2026-01-01T00:05:00Z")];
    expect(countingMarks(marks).get("q1")!.points).toBe(5);
  });
});

describe("time and status", () => {
  const a = { closesAt: "2026-12-05T17:00:00.000Z", timeLimitMin: 45 };

  it("expires an invitation nobody started once the window closes", () => {
    expect(effectiveStatus({ status: "invited", extraMinutes: 0 }, a, new Date("2026-12-05T16:59:00Z"))).toBe(
      "invited",
    );
    expect(effectiveStatus({ status: "accepted", extraMinutes: 0 }, a, new Date("2026-12-05T17:01:00Z"))).toBe(
      "expired",
    );
  });

  it("treats an attempt as submitted once its own time is up, with extra time and a short grace", () => {
    const inv = { status: "in_progress" as const, startedAt: "2026-12-05T16:30:00.000Z", extraMinutes: 15 };
    expect(effectiveStatus(inv, a, new Date("2026-12-05T17:30:20Z"))).toBe("in_progress");
    expect(effectiveStatus(inv, a, new Date("2026-12-05T17:31:00Z"))).toBe("submitted");
  });
});

describe("allowance", () => {
  it("counts a trial from the account's start and a paid month back from its end", () => {
    const now = new Date("2026-12-10T00:00:00Z");
    expect(allowanceWindow({ createdAt: "2026-12-01T00:00:00Z", trialUntil: "2026-12-15T00:00:00Z" }, now).limit).toBe(
      5,
    );
    const paid = allowanceWindow(
      { createdAt: "2026-10-01T00:00:00Z", trialUntil: "2026-10-15T00:00:00Z", paidUntil: "2026-12-30T00:00:00Z" },
      now,
    );
    expect(paid).toEqual({
      from: new Date("2026-11-30T00:00:00Z"),
      limit: 10,
      resetsAt: new Date("2026-12-30T00:00:00Z"),
    });
  });
});
