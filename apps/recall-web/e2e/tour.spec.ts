import { expect } from "@playwright/test";
import { enter } from "./door";
import { test } from "./quiet";

const KEY = "recall-shown-around";

test("someone new is shown around once, can skip it, and can see it again from their menu", async ({ page }, info) => {
  await page.addInitScript((key) => {
    // Only the first page of this test counts as a new device.
    if (sessionStorage.getItem("started")) return;
    sessionStorage.setItem("started", "yes");
    localStorage.removeItem(key);
  }, KEY);
  await enter(page, `tour-${info.project.name}@example.com`);
  const tour = page.getByRole("dialog");
  await expect(tour.getByRole("heading", { name: /^Welcome to Recall, / })).toBeVisible();
  await tour.getByRole("button", { name: "Show me around" }).click();

  const titles = ["Add your work history", "Check your memory", "Practise your answers", "Get help on a call"];
  for (const [i, title] of titles.entries()) {
    await expect(tour.getByRole("heading", { name: title })).toBeFocused();
    // The card and what it points at are both on the screen.
    const seen = await page.evaluate(() =>
      [".tour-card", ".tour > b"].every((s) => {
        const r = document.querySelector(s)!.getBoundingClientRect();
        return r.width > 0 && r.left >= -4 && r.top >= -4 && r.right <= innerWidth + 4 && r.bottom <= innerHeight + 4;
      }),
    );
    expect(seen, title).toBe(true);
    if (i < titles.length - 1) await tour.getByRole("button", { name: "Next" }).click();
  }
  await tour.getByRole("button", { name: "Back" }).click();
  await expect(tour.getByRole("heading", { name: titles[2] })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tour).toBeHidden();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(tour).toBeHidden();

  await page.getByRole("button", { name: /^Your account/ }).click();
  await page.getByRole("button", { name: "Show me around" }).click();
  await tour.getByRole("button", { name: "Skip" }).click();
  await expect(tour).toBeHidden();
});
