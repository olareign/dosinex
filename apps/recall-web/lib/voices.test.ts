import { describe, expect, it } from "vitest";
import { keyOf } from "./keys";
import { type HeardLine, NO_SIDES, runsOf, sided, swapped } from "./voices";

const line = (id: number, voice: string | null, text: string): HeardLine => ({ id, at: id, who: "room", voice, text });
const who = (l: HeardLine[], s = NO_SIDES) => sided(l, s).map((x) => x.who);
const talk = [
  line(1, "a:speaker_0", "Tell me about a time something went wrong at work."),
  line(2, "a:speaker_1", "One night a job ran twice, so I stopped it and then I found the cause."),
];

describe("splitting a stretch of speech", () => {
  it("makes one run for each voice, and gives a word nobody could place to the voice around it", () => {
    const w = (text: string, speaker_id: string | null) => ({ text, speaker_id });
    expect(runsOf([w("Any", "speaker_0"), w("questions?", null), w("No.", "speaker_1")], "a")).toEqual([
      { voice: "a:speaker_0", text: "Any questions?" },
      { voice: "a:speaker_1", text: "No." },
    ]);
    // Some replies carry the spaces themselves.
    expect(runsOf([w("Hello", null), w(" ", null), w("there", "speaker_0")], "a")).toEqual([
      { voice: "a:speaker_0", text: "Hello there" },
    ]);
    expect(runsOf([w("Hm", null)], "a")).toEqual([{ voice: null, text: "Hm" }]);
    expect(runsOf([], "a")).toEqual([]);
  });
});

describe("whose voice it is", () => {
  it("takes whoever asks for the other side, until it is told", () => {
    expect(who(talk)).toEqual(["them", "me"]);
    expect(who(talk, { ...NO_SIDES, mine: { a: "a:speaker_0" } })).toEqual(["me", "them"]);
    // One voice alone says nothing about whose it is.
    expect(who(talk.slice(0, 1))).toEqual(["them"]);
  });
  it("leaves what nobody could place in the middle, and never touches what the person decided", () => {
    expect(who([...talk, line(3, null, "And after that?")]).at(-1)).toBe("room");
    expect(who([{ ...talk[0]!, who: "me" }, talk[1]!])[0]).toBe("me");
  });
  it("swaps, and swaps back", () => {
    const once = swapped(talk, NO_SIDES);
    expect(who(talk, once)).toEqual(["me", "them"]);
    expect(who(talk, swapped(talk, once))).toEqual(["them", "me"]);
    const alone = talk.slice(0, 1);
    const mine = swapped(alone, NO_SIDES);
    expect(who(alone, mine)).toEqual(["me"]);
    expect(who(alone, swapped(alone, mine))).toEqual(["them"]);
    expect(swapped([], NO_SIDES)).toBe(NO_SIDES);
  });
  it("follows voices that turn out to be one person, one after the other, without going round in circles", () => {
    const more = [...talk, line(3, "a:speaker_2", "I learned a lot from that night.")];
    const sides = {
      mine: { a: "a:speaker_1" },
      merged: { "a:speaker_2": "a:speaker_3", "a:speaker_3": "a:speaker_1" },
    };
    expect(who(more, sides)).toEqual(["them", "me", "me"]);
    expect(
      who(more, { mine: {}, merged: { "a:speaker_0": "a:speaker_1", "a:speaker_1": "a:speaker_0" } }),
    ).toHaveLength(3);
  });
  it("starts afresh on a new connection, where the numbers mean other people", () => {
    const later = [
      ...talk,
      line(3, "b:speaker_1", "What would you do differently next time?"),
      line(4, "b:speaker_0", "I would add the check on the first day."),
    ];
    expect(who(later)).toEqual(["them", "me", "them", "me"]);
  });
});

describe("shortcuts", () => {
  const press = (over: object) =>
    keyOf({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, code: "KeyS", ...over });
  it("goes by the place of the key, and leaves letters typed with Alt Gr alone", () => {
    expect(press({})).toBe("shot");
    expect(press({ code: "KeyA" })).toBe("help");
    expect(press({ altKey: false })).toBeNull();
    expect(press({ ctrlKey: true })).toBeNull();
    expect(press({ repeat: true })).toBeNull();
    expect(press({ code: "KeyZ" })).toBeNull();
  });
});
