import { describe, expect, it } from "vitest";
import { type Glide, glideFrom, hear, steady, withVoice } from "./glide";
import { readScript } from "./script";

const TEXT = `Hello, I am Tobi, and I build payment systems for small shops around the country.

Last year our refunds ran twice in one night. I stopped the queue, found the cause and paid everyone the right amount by morning. Since then we test every money change before a weekend, and nobody has been paid twice again.

I would love to bring that care to your team. Thank you for watching.`;
const words = readScript(TEXT).words;
const FRAME = 100;

/** Someone reading aloud, heard in bursts of a few words and a little late, as real listeners do. */
function read({
  pace,
  late = 700,
  burst = 4,
  deafFrom = Infinity,
  deafTo = 0,
  until = Infinity,
}: {
  pace: number;
  late?: number;
  burst?: number;
  deafFrom?: number;
  deafTo?: number;
  until?: number;
}) {
  let g: Glide = glideFrom(0, 0);
  const track: { time: number; spoken: number; at: number }[] = [];
  let told = 0;
  const end = (words.length / pace) * 60_000;
  for (let time = FRAME; time <= end; time += FRAME) {
    const spoken = Math.min(until, (time / 60_000) * pace);
    const known = Math.floor(Math.min(until, Math.max(0, ((time - late) / 60_000) * pace)) / burst) * burst;
    if (known > told) {
      told = known;
      const garbled = known > deafFrom && known <= deafTo;
      g = hear(g, words, garbled ? `mumble${time} something${time}` : words.slice(0, known).join(" "), time);
    }
    g = withVoice(g, words.length, time, FRAME);
    track.push({ time, spoken, at: g.at });
  }
  return track;
}

describe("gliding with a voice", () => {
  it.each([100, 140, 180, 220])("stays beside someone reading at %i words a minute", (pace) => {
    for (const t of read({ pace }).filter((x) => x.time > 5000)) expect(Math.abs(t.at - t.spoken)).toBeLessThan(6);
  });
  it("moves a little at a time, never back and never in jumps", () => {
    const track = read({ pace: 180 });
    track.slice(1).forEach((t, i) => {
      const step = t.at - track[i]!.at;
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(1.5);
    });
  });
  it("keeps going while words are not recognised, then finds the reader again", () => {
    const track = read({ pace: 150, deafFrom: 20, deafTo: 44 });
    const during = track.filter((t) => t.spoken > 26 && t.spoken < 44);
    during.slice(1).forEach((t, i) => expect(t.at).toBeGreaterThan(during[i]!.at));
    expect(Math.abs(track.at(-1)!.at - words.length)).toBeLessThan(6);
  });
  it("waits when the reader pauses", () => {
    const track = read({ pace: 140, until: 24 });
    const end = track.at(-1)!;
    expect(Math.abs(end.at - 24)).toBeLessThan(7);
    expect(end.at).toBeCloseTo(track.at(-30)!.at, 1);
  });
  it("waits for the first words, but not for ever", () => {
    let g = glideFrom(0, 0);
    for (let t = 0; t < 3900; t += FRAME) g = withVoice(g, words.length, t, FRAME);
    expect(g.at).toBe(0);
    for (let t = 4000; t < 8000; t += FRAME) g = withVoice(g, words.length, t, FRAME);
    expect(g.at).toBeGreaterThan(5);
  });
  it("silence and an empty script are fine", () => {
    const g = glideFrom(3, 0);
    expect(hear(g, words, " … ", 100)).toBe(g);
    expect(withVoice(hear(glideFrom(0, 0), [], "hello there", 1), 0, 100, FRAME).at).toBe(0);
  });
});

describe("gliding at a steady pace", () => {
  it("moves at the pace that was set, and stops at the end", () => {
    let g = glideFrom(0, 0);
    for (let t = 0; t < 10_000; t += FRAME) g = steady(g, words.length, FRAME, 120);
    expect(g.at).toBeCloseTo(20, 5);
    expect(steady(g, words.length, 600_000, 120).at).toBe(words.length);
  });
  it("hands over to the voice of someone who fell behind", () => {
    let g = glideFrom(0, 0);
    for (let t = 0; t < 12_000; t += FRAME) g = steady(g, words.length, FRAME, 150);
    g = hear(g, words, words.slice(0, 20).join(" "), 12_000);
    expect(g.heard).toBe(20);
    expect(g.at).toBeCloseTo(30, 5);
  });
});

describe("carrying on after a pause", () => {
  it("still follows the voice from a place in the middle of a word", () => {
    const words = "hello i am tobi and i build payment systems for small shops".split(" ");
    const g = hear(glideFrom(5.37, 0), words, "i build payment", 500);
    expect(g.heard).toBe(8);
    expect(g.at).toBe(5.37);
  });
});
