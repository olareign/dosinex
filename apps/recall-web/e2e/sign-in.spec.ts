import { expect, test } from "@playwright/test";

// One after another: the stand-in for Dosinex signs in one person at a time.
test.describe.configure({ mode: "serial" });
test.skip(({ viewport }) => viewport!.width < 700, "the same steps as on a desktop; run once");

const as = (request: import("@playwright/test").APIRequestContext, email: string) =>
  request.get(`http://localhost:3118/as?email=${email}`);

test("an invited person signs in through Dosinex, shares a CV, stops and leaves", async ({ page, request }) => {
  await as(request, "ada@example.com");
  await page.goto("/");
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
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
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/home");
  await expect(page.getByText("You are signed out")).toBeVisible();

  // Closing the account takes everything with it: coming back starts empty.
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Delete my Recall account" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByText("everything in it are deleted")).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();
  await page.goto("/memory");
  await expect(page.getByRole("link", { name: "All (0)" })).toBeVisible();
});

test("someone who is not invited is told so", async ({ page, request }) => {
  await as(request, "stranger@example.com");
  await page.goto("/");
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(page.getByText("not on the list yet")).toBeVisible();
});
