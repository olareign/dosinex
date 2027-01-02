import { describe, expect, it } from "vitest";
import { level } from "./level";

const tone = (loud: number) => Int16Array.from({ length: 1600 }, (_, i) => Math.round(Math.sin(i / 5) * loud));
describe("how loud a piece of sound is", () => {
  it("is nothing for silence, the noise of a room and an empty piece", () => {
    for (const p of [new Int16Array(1600), tone(60), new Int16Array(0)]) expect(level(p)).toBe(0);
  });
  it("rises with the voice and never passes 1", () => {
    const [soft, usual, loud] = [tone(600), tone(4000), tone(32767)].map(level) as [number, number, number];
    expect(soft).toBeGreaterThan(0);
    expect(usual).toBeGreaterThan(soft);
    expect(loud).toBe(1);
  });
});
