import { test as base } from "@playwright/test";

/**
 * Tests run on somebody's computer. The browser's own voice is the computer's, and muting the browser does not mute it,
 * so here every line takes a moment and is never said out loud. Every test file takes `test` from this one.
 */
export const hushed = () => {
  if (!("speechSynthesis" in globalThis)) return;
  let waiting: ReturnType<typeof setTimeout>[] = [];
  speechSynthesis.speak = (u) => {
    const tell = (name: "start" | "end") => () => u.dispatchEvent(new Event(name));
    waiting.push(setTimeout(tell("start"), 10), setTimeout(tell("end"), 900));
  };
  speechSynthesis.cancel = () => {
    waiting.forEach(clearTimeout);
    waiting = [];
  };
};
export const test = base.extend({
  context: async ({ context }, run) => {
    await context.addInitScript(hushed);
    // New people are shown around once. The test of that starts without this.
    await context.addInitScript(() => localStorage.setItem("recall-shown-around", "yes"));
    await run(context);
  },
});
