import { signToken } from "@dosinex/recall/tokens";
import { type APIRequestContext, expect, test } from "@playwright/test";

// Changes settings everyone shares, so it runs by itself, last (see playwright.config.ts).
const settings = "http://localhost:3117/v1/admin/settings";
const headers = () => ({
  Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) })}`,
});
async function turn(request: APIRequestContext, on: boolean) {
  const now = await (await request.get(settings, { headers: headers() })).json();
  const features = { ...now.settings.features, practice: on, cvs: on, demo: on };
  const r = await request.put(settings, {
    headers: headers(),
    data: { settings: { ...now.settings, features }, version: now.version },
  });
  expect(r.status()).toBe(200);
}
const speaking = async (request: APIRequestContext, on: boolean) => {
  const now = await (await request.get(settings, { headers: headers() })).json();
  now.settings.features.speaking = on;
  await request.put(settings, { headers: headers(), data: now });
};
test.afterEach(async ({ request }) => {
  await turn(request, true);
  await speaking(request, true);
});

test("switching things off is said in words, and answers can still be typed", async ({ page, request }) => {
  await request.get("http://localhost:3118/as?email=cara@example.com");
  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeVisible();
  await page.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();

  await speaking(request, false);
  await page.goto("/practice");
  await expect(page.getByRole("heading", { name: "Check your sound" })).toBeHidden();
  await page.getByLabel("Job title").fill("Product designer");
  await page.getByRole("button", { name: "Start the practice" }).click();
  await expect(page.getByLabel("Your answer")).toBeVisible();
  await expect(page.getByRole("button", { name: "Speak instead" })).toBeHidden();
  await page.getByLabel("Your answer").fill("The launch slipped, so I cut two features and told the client why.");
  await page.getByRole("button", { name: "Get feedback" }).click();
  await expect(page.getByRole("button", { name: "Get feedback" })).toBeHidden();

  await turn(request, false);
  await page.goto("/practice");
  await expect(page.getByRole("heading", { name: "New practices are paused" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Carry on" })).toBeVisible();
  await page.goto("/memory/cv");
  await expect(page.getByText("paused for now")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Be ready for every interview question" })).toBeVisible();
  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Continue with Dosinex" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeHidden();
});
