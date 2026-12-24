import { expect, type Page, test } from "@playwright/test";

/* Signing up and in on Recall's own pages, with a stand-in for Dosinex, which keeps the passwords. */
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("an invited person creates an account, comes back and signs in", async ({ page }, info) => {
  // Each screen size makes its own account.
  const email = info.project.name === "phone" ? "hana@example.com" : "new.desktop@example.com";
  await page.goto("/");
  await page.getByRole("link", { name: "Start free" }).first().click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeVisible();

  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Type your name")).toBeVisible();
  await expect(page.getByText("Use at least 10 characters")).toBeVisible();
  await expect(page.getByText("Tick the box to agree")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();

  await page.getByLabel("Your name").fill("Hana Musa");
  await expect(page.getByText("Type your name")).toBeHidden();
  await page.getByLabel("Email").fill("not an email");
  await page.getByLabel("Password", { exact: true }).fill("a long password");
  await expect(page.getByText("Type your email like name@example.com")).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await expect(page.getByText("Type your email like name@example.com")).toBeHidden();
  await page.getByRole("button", { name: "Show the password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("checkbox").check();
  expect(await fits(page)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Create account" }).click();

  if (info.project.name === "phone") {
    await expect(page.getByRole("heading", { name: "Welcome, Hana" })).toBeVisible();
    const cookie = (await page.context().cookies()).find((c) => c.name === "recall_session")!;
    expect([cookie.httpOnly, cookie.secure, cookie.sameSite]).toEqual([true, true, "Lax"]);
    await page.context().clearCookies();
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("a long password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Welcome, Hana" })).toBeVisible();
  } else {
    // Not on the list: the account is made, and they can ask to be let in.
    await expect(page.getByText("this account is not on the list yet")).toBeVisible();
    await page.getByRole("button", { name: "Ask for access" }).click();
    await expect(page.getByText("You are on the waiting list")).toBeVisible();
  }
});

test("a wrong password and a taken email say what to do, and keep what was typed", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute("href", /\/forgot-password$/);
  await page.getByLabel("Email").fill("Gina@Example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "do not go together" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("Gina@Example.com");
  expect(page.url()).not.toContain("example.com");
  expect(await fits(page)).toBeLessThanOrEqual(0);

  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill("Gina");
  await page.getByLabel("Email").fill("gina@example.com");
  await page.getByLabel("Password", { exact: true }).fill("another password");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("already has a Dosinex account")).toBeVisible();
});
