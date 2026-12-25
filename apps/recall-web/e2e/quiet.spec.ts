import { expect } from "@playwright/test";
import { test } from "./quiet";
test("nothing is said out loud", async ({ page }) => {
  await page.goto("/sign-in");
  const r = await page.evaluate(
    () =>
      new Promise((done) => {
        const u = new SpeechSynthesisUtterance("quiet");
        let real = false;
        let started = false;
        u.onstart = () => {
          started = true;
        };
        u.onend = () => done({ real, started });
        speechSynthesis.speak(u);
        setTimeout(() => {
          real = speechSynthesis.speaking || speechSynthesis.pending;
        }, 300);
      }),
  );
  expect(r).toEqual({ real: false, started: true });
});
