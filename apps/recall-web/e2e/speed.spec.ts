import { expect, type Page } from "@playwright/test";
import { test } from "./quiet";

/* Recall must feel quick: the frame of a page shows before the server answers, and a page just seen comes back at once. */
const demo = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
};
const menu = (page: Page, name: string) =>
  page.getByRole("navigation", { name: /^Main/ }).filter({ visible: true }).getByRole("link", { name }).first();

test("a page seen a moment ago comes back without asking the server", async ({ page }) => {
  await demo(page);
  await menu(page, "Practice").click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/Welcome/);
  await menu(page, "Home").click();
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible();
  // From here on the server is as good as asleep.
  await page.route(/_rsc=/, () => undefined);
  await menu(page, "Practice").click();
  await expect(page).toHaveURL(/\/practice$/);
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/Welcome/, { timeout: 1500 });
});

test("a change shows everywhere at once, also on pages kept ready", async ({ page }) => {
  await demo(page);
  await menu(page, "Memory").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Keep only what is true");
  await menu(page, "Live").click();
  const ahead = page.getByRole("region", { name: "Calls coming up" });
  await ahead.getByRole("button", { name: "Add a call" }).click();
  const form = page.getByRole("form", { name: "Add a call" });
  await form.getByLabel("Job title").fill("Data engineer");
  await form.getByLabel("Day and time").fill(new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 16));
  await form.getByRole("button", { name: "Add the call" }).click();
  await expect(page.getByRole("heading", { name: "Data engineer", exact: true })).toBeVisible();
  await menu(page, "Live").click();
  await expect(ahead.getByText("Data engineer")).toBeVisible();
});

test("the front page is the same for everyone, and sends people who are signed in home", async ({ page, browser }) => {
  await demo(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);
  // A session that no longer works does not lock anyone out of the front page.
  const other = await browser.newPage();
  await other.context().addCookies([{ name: "recall_session", value: "gone", url: "http://localhost:3110" }]);
  await other.goto("/");
  await expect(other.getByText("You are signed out. Sign in to carry on.")).toBeVisible();
  await other.goto("/");
  await expect(other).toHaveURL("http://localhost:3110/");
  await expect(other.getByRole("heading", { level: 1 })).toContainText("Be ready for every");
  await other.close();
});
