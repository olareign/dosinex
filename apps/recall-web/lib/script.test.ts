import { describe, expect, it } from "vitest";
import { follow, readingTime, readScript, shortEnding, wrapUpAt } from "./script";

const TEXT = `Hello, I’m Tobi, and I build payment systems for small shops.

Last year our refunds ran twice in one night. I stopped the queue, found the cause and paid everyone the right amount by morning. Since then we test every money change before a weekend.

I would love to bring that care to your team. Thank you for watching.`;
const script = readScript(TEXT);

describe("cutting a script into lines", () => {
  it("keeps every word, in order, in lines short enough to glance at", () => {
    expect(script.lines.map((l) => l.text).join(" ")).toBe(TEXT.replace(/\s+/g, " "));
    expect(Math.max(...script.lines.map((l) => l.to - l.from))).toBeLessThanOrEqual(13);
    expect(script.lines.at(-1)!.to).toBe(script.words.length);
    expect(script.parts).toBe(3);
  });
  it("cuts one long paragraph into parts, and copes with nothing at all", () => {
    expect(readScript("I shipped the thing on time and it worked well. ".repeat(20)).parts).toBeGreaterThan(2);
    expect(readScript(" \n\n ")).toEqual({ lines: [], words: [], parts: 0 });
    expect(readScript("no full stop here").lines).toHaveLength(1);
  });
});

describe("the ending and the time", () => {
  it("offers the last thing said as a short ending", () => {
    expect(shortEnding(TEXT)).toBe("I would love to bring that care to your team. Thank you for watching.");
    expect(shortEnding("")).toBe("");
  });
  it("leaves time to say it, and never takes more than half the video", () => {
    expect(readingTime(140)).toBe(60);
    expect(wrapUpAt(60, 14)).toBe(15);
    expect(wrapUpAt(180, 14)).toBe(30);
    expect(wrapUpAt(30, 60)).toBe(15);
  });
});

describe("following a voice", () => {
  const upTo = (phrase: string) => {
    const w = readScript(phrase).words;
    const i = script.words.findIndex((_, n) => w.every((x, k) => script.words[n + k] === x));
    return i + w.length;
  };
  it("moves with the words, whatever their marks and capitals", () => {
    expect(follow(script.words, 0, "hello im tobi")).toBe(3);
    expect(follow(script.words, 3, "hello I'm Tobi and I build payment")).toBe(upTo("and I build payment"));
  });
  it("copes with skipped, changed and half-heard words", () => {
    const at = upTo("Last year our");
    expect(follow(script.words, at, "last year the refund ran two times in one night")).toBe(
      upTo("twice in one night"),
    );
    expect(follow(script.words, at, "so I stopped the queue")).toBe(upTo("I stopped the queue"));
  });
  it("waits on a pause, an aside, and words that are only common", () => {
    const at = upTo("Last year our refunds");
    expect(follow(script.words, at, "")).toBe(at);
    expect(follow(script.words, at, "sorry the dog is barking outside")).toBe(at);
    expect(follow(script.words, at, "the")).toBe(at);
  });
  it("never goes back, and stops at the end", () => {
    const at = upTo("found the cause");
    expect(follow(script.words, at, "Hello, I’m Tobi")).toBe(at);
    expect(follow(script.words, script.words.length, "thank you for watching")).toBe(script.words.length);
  });
  it("reads a whole script word by word", () => {
    let at = 0;
    for (let i = 1; i <= script.words.length; i++) at = follow(script.words, at, script.words.slice(0, i).join(" "));
    expect(at).toBe(script.words.length);
  });
});
