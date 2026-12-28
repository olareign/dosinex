import type { CallMoment } from "@dosinex/recall";
import { describe, expect, it } from "vitest";
import { woven } from "./talk";
import { echoes } from "./voices";

const moment = (id: string, question: string, seconds: number) =>
  ({ id, question, createdAt: new Date(seconds * 1000).toISOString() }) as CallMoment;
const lines = [
  { who: "them" as const, text: "Tell me about a time something went wrong at work.", at: 5 },
  { who: "me" as const, text: "One night a job ran twice.", at: 20 },
  { who: "them" as const, text: "And how do you help someone new on your team?", at: 40 },
];
const shape = (swapped: boolean, moments: CallMoment[]) =>
  woven({ lines, swapped }, moments, new Date(0).toISOString()).map((e) => ("moment" in e ? e.moment.id : e.line.who));

describe("a kept conversation", () => {
  it("puts each suggestion under its question, whenever it arrived", () => {
    const all = [
      moment("a", "Can you tell me about something that went wrong at work?", 38),
      moment("b", "How do you help a new person on your team?", 50),
    ];
    expect(shape(false, all)).toEqual(["them", "a", "me", "them", "b"]);
  });
  it("goes by the time when the words do not match, and swaps the sides", () => {
    expect(shape(true, [moment("s", "Sort this list", 25)])).toEqual(["me", "them", "s", "me"]);
    expect(woven({ lines: [], swapped: false }, [moment("x", "Why?", 1)], new Date(0).toISOString())).toEqual([]);
  });
});

describe("the other side heard again through the microphone", () => {
  it("is told from an answer", () => {
    const asked = ["How do you help someone new on your team?"];
    expect(echoes("how do you help someone new on your team", asked)).toBe(true);
    expect(echoes("do you help someone knew on your team", asked)).toBe(true);
    expect(echoes("I sat with someone new on the team every morning for six weeks", asked)).toBe(false);
    expect(echoes("yes I do", asked)).toBe(false);
    expect(echoes("how do you help someone new", [])).toBe(false);
  });
});
