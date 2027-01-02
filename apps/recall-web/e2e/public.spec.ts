import { expect } from "@playwright/test";
import { test } from "./quiet";

test("the landing and pricing pages read well on every screen, in both colours", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const path of ["/", "/pricing", "/get"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
        scrollTo(0, y);
        // At the pace of someone reading fast: a card shows once a good part of it has been on screen.
        await new Promise((r) => setTimeout(r, 150));
      }
    });
    // Every card has eased in, and nothing sticks out sideways.
    // A busy machine can draw too few frames while scrolling, so what it skipped is brought back into view.
    const left = page.locator(".rv:not(.in), .wait");
    await expect(async () => {
      if (await left.count()) await left.first().scrollIntoViewIfNeeded({ timeout: 500 });
      expect(await left.count()).toBe(0);
    }).toPass({ intervals: [100], timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth).length)).toBe(0);
  }
  await page.getByRole("button", { name: "Use dark colours" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Use light colours" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("prices switch to naira, quotes move, and the way in is one tap away", async ({ page }) => {
  await page.goto("/pricing");
  const gold = page.getByRole("article", { name: "Gold, 30 days" });
  await expect(gold).toContainText("$35");
  await expect(page.getByRole("article").filter({ hasText: "Share your hours with up to 3 people" })).toHaveCount(1);
  await expect(gold).toContainText("Share your hours with up to 3 people");
  // One card says more, and the buttons of a row still stand on one line.
  const at = page.viewportSize()!;
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const ends = await page.locator(".tk").evaluateAll((all) =>
      all.map((c) => {
        const [card, b] = [c.getBoundingClientRect(), c.querySelector(".bd > .b")!.getBoundingClientRect()];
        return { row: Math.round(card.top), y: Math.round(b.top) };
      }),
    );
    for (const e of ends) expect(ends.filter((o) => o.row === e.row).every((o) => Math.abs(o.y - e.y) <= 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS)
      await page.locator("#prices").screenshot({ path: `${process.env.SHOTS}/prices-${at.width}-${width}.png` });
  }
  await page.setViewportSize(at);
  await page.getByRole("button", { name: "Naira" }).click();
  await expect(page.getByRole("article", { name: "Gold, 30 days" })).toContainText("₦55,000");
  await expect(page.getByText(/free screenshots/i)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Hire from real work" })).toHaveAttribute("href", /\/hiring$/);
  // Nothing is for sale yet, and the button says so.
  for (const b of await page.getByRole("button", { name: "On sale soon" }).all()) await expect(b).toBeDisabled();

  await page.goto("/");
  await page.getByRole("button", { name: "Next quote" }).click();
  await expect(page.getByRole("button", { name: "Quote 2" })).toHaveAttribute("aria-current", "true");
  await page.getByRole("button", { name: "Previous quote" }).click();
  await expect(page.getByRole("button", { name: "Quote 1" })).toHaveAttribute("aria-current", "true");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible();
  // Signed in already: straight to the app.
  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);
});
