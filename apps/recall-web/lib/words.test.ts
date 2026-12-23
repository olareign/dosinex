import { ItemInput } from "@dosinex/recall";
import { describe, expect, it } from "vitest";
import { fieldErrors } from "./fields";
import { clock, highlight } from "./words";

describe("highlight", () => {
  it("keeps every word, in order, whatever the phrases are", () => {
    const text = "I stopped the queue first.\nThen I added a key. It has not happened again.";
    for (const phrases of [
      [],
      ["not said"],
      ["I added a key", "I stopped the queue first."],
      ["queue first. Then", "Then I added"],
      [""],
    ]) {
      expect(
        highlight(text, phrases)
          .map((p) => p.text)
          .join(""),
      ).toBe(text.replace("\n", " "));
    }
    expect(highlight(text, ["I added a key"]).find((p) => p.strong)?.text).toBe("I added a key");
  });
  it("copes with nothing", () => expect(highlight("  ", ["x"])).toEqual([]));
});
it("shows time as minutes and seconds", () =>
  expect([0, 9, 61.7, 600].map(clock)).toEqual(["0:00", "0:09", "1:01", "10:00"]));
it("gives one message per field", () => {
  expect(fieldErrors(ItemInput, { kind: "story", title: " " })).toEqual({ title: "Add a title" });
  expect(fieldErrors(ItemInput, { kind: "story", title: "Ok" })).toBeNull();
});
