import { signToken } from "@dosinex/recall/tokens";
import { expect } from "@playwright/test";
import { signIn } from "./door";
import { test } from "./quiet";

// One after another: they share one person.
test.describe.configure({ mode: "serial" });
test.skip(({ viewport }) => viewport!.width < 700, "the same steps as on a desktop; run once");

test("a person signs in, shares a CV, stops and leaves", async ({ page }) => {
  await page.goto("/sign-in");
  await signIn(page, "ada@example.com");
  await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();
  await expect(page.getByText("This is a demo")).toBeHidden();
  const cookie = (await page.context().cookies()).find((c) => c.name === "recall_session")!;
  expect([cookie.httpOnly, cookie.secure, cookie.sameSite]).toEqual([true, true, "Lax"]);

  await page.goto("/memory/cv");
  await page.getByRole("checkbox", { name: /Platform engineer/ }).check();
  await page.getByRole("button", { name: "Share 2 CVs" }).click();
  // The same job in two versions is one item.
  await expect(page.getByRole("article", { name: /Engineer/ })).toHaveCount(1);
  await page.goto("/practice");
  await page.getByRole("button", { name: "Platform engineer, Northline" }).click();
  await expect(page.getByLabel("Job title")).toHaveValue("Platform engineer");

  await page.goto("/account");
  await page.getByRole("button", { name: "Stop sharing" }).first().click();
  await page.getByLabel("Also delete what came from it").check();
  await page.getByRole("dialog").getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByRole("button", { name: "Stop sharing" })).toHaveCount(1);
  // From the menu behind the initial, as on every page.
  await page.getByRole("button", { name: /^Your account/ }).click();
  await page.locator("#my-menu").getByRole("button", { name: "Sign out" }).click();
  await page.goto("/home");
  await expect(page.getByText("You are signed out")).toBeVisible();

  // Closing the account takes everything with it: coming back starts empty.
  await signIn(page, "ada@example.com");
  await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Delete my Recall account" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("everything in it are deleted")).toBeVisible();
  await page.goto("/sign-in");
  await signIn(page, "ada@example.com");
  await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();
  await page.goto("/memory");
  await expect(page.getByRole("link", { name: "All (0)" })).toBeVisible();
});

test("anyone with a Dosinex account comes straight in, and an admin can shut them out", async ({ page, request }) => {
  await page.goto("/sign-in");
  await signIn(page, "stranger@example.com");
  await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();

  const admin = () => ({
    Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) })}`,
  });
  const people = "http://localhost:3117/v1/admin/people";
  const { items } = await (await request.get(`${people}?search=stranger@example.com`, { headers: admin() })).json();
  await request.post(`${people}/${items[0].id}/access`, { headers: admin(), data: { to: "removed" } });
  await page.goto("/home");
  await expect(page.getByText("You are signed out")).toBeVisible();
  await signIn(page, "stranger@example.com");
  await expect(page.getByText("not open for this account")).toBeVisible();
});
