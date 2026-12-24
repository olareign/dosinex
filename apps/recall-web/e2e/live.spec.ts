import { expect, type Page, test } from "@playwright/test";

/* A call from start to remarks. The sample call uses the same help and the same remarks as a real one. */
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const demo = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible();
};
const shot = (page: Page, name: string, project: string) =>
  process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/${project}-${name}.png`, fullPage: true })
    : undefined;

test("a call gives help from memory, then remarks, then a practice", async ({ page }, info) => {
  const outside: string[] = [];
  page.on("request", (r) => new URL(r.url()).hostname !== "localhost" && outside.push(r.url()));
  await demo(page);
  await page.waitForTimeout(process.env.SHOTS ? 1500 : 0);
  await shot(page, "home", info.project.name);
  await page.getByRole("link", { name: "Start a live call" }).click();
  await expect(page.getByRole("heading", { name: "Help during a live call" })).toBeVisible();
  await shot(page, "setup", info.project.name);

  // The person says they checked that help is allowed before anything can start.
  await page.getByRole("button", { name: "Go to the call screen" }).click();
  await expect(page.getByText("Say what the call is about")).toBeVisible();
  await expect(page.getByText("Tick this once you have checked")).toBeVisible();

  await page.getByRole("button", { name: "Try a sample call" }).click();
  await page.getByRole("button", { name: "Play the sample call" }).click();
  const help = page.getByRole("region", { name: "Help" });
  await expect(help.getByText("Tell me about a time something went wrong at work.")).toBeVisible({ timeout: 15_000 });
  await expect(help.getByText("From your memory")).toBeVisible();
  await expect(help.getByText("The night payouts ran twice")).toBeVisible();
  // Help is on screen without scrolling, on a phone too.
  await expect(help.getByText("From your memory")).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await fits(page);
  await shot(page, "help", info.project.name);

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Paused" })).toBeVisible();
  // Something it did not hear can be typed, and what is not in memory says so.
  await page.getByLabel("Missed something? Type the question").fill("Have you ever flown a helicopter?");
  await page.getByRole("button", { name: "Get help with it" }).click();
  await expect(help.getByText("Not in your memory or CV")).toBeVisible();
  await page.getByRole("button", { name: "Carry on" }).click();
  await expect(page.getByText("I stopped it first").first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "End", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What went well" })).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole("heading", { name: "What you were asked" })).toBeVisible();
  await fits(page);
  await page.waitForTimeout(process.env.SHOTS ? 1500 : 0);
  await shot(page, "remarks", info.project.name);
  await page.getByRole("button", { name: /^Practise/ }).click();
  await expect(page.getByText("Question 1 of")).toBeVisible();

  await page.goto("/home");
  await expect(page.getByRole("region", { name: "Your last call" })).toContainText("Sample call");
  expect(outside).toEqual([]);
});

test("a refused microphone says what to do, and a call can be deleted", async ({ page }) => {
  await demo(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  await page.goto("/live");
  await page.getByRole("radio", { name: "Meeting or other call" }).click();
  await page.getByLabel("What is it about").fill("Catch-up with the team");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Go to the call screen" }).click();
  await page.getByRole("button", { name: "Use the microphone" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "blocking the microphone" })).toBeVisible();

  await page.goto("/live");
  await page.getByRole("link", { name: "Remarks" }).first().click();
  await page.getByRole("button", { name: "Delete this call" }).click();
  await page.getByRole("button", { name: "Delete call", exact: true }).click();
  await expect(page.getByText("Call deleted")).toBeVisible();
});
