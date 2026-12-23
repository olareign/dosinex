import { describe, expect, it } from "vitest";
import { coveredIn, timeSpent } from "./story.js";

describe("reading an answer", () => {
  it("needs the person's own action, not the team's", () => {
    expect(coveredIn("The team fixed the problem.")).not.toContain("did");
    expect(coveredIn("I was tired and I think it was fine.")).not.toContain("did");
    expect(coveredIn("I then stopped the queue.")).toContain("did");
  });
  it("splits the time by part and adds up to about the whole", () => {
    const t = timeSpent(
      "Payouts were slow one day and nobody knew why at all. I stopped the queue. It has not happened again.",
      60,
    );
    expect(t.map((p) => p.part)).toEqual(["scene", "did", "result"]);
    expect(t.reduce((n, p) => n + p.seconds, 0)).toBeGreaterThan(57);
    expect(timeSpent("", 60)).toEqual([]);
  });
});
