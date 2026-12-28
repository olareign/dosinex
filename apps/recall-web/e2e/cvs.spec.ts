import { expect, type Page } from "@playwright/test";
import { enter } from "./door";
import { test } from "./quiet";

const cv = (name: string) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(
    `Ada Obi, ${name}\nSenior platform engineer at Copper Lane from 2019 to 2026.\nMoved forty services to a new network without stopping sales.`,
  ),
});
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("a CV is uploaded for a call, chosen again later, and the sixth replaces the oldest only after a yes", async ({
  page,
}, info) => {
  test.setTimeout(90_000);
  await enter(page, `cvs-${info.project.name}-${info.repeatEachIndex}-${info.retry}@example.com`);
  await page.goto("/live");
  const form = page.getByRole("form", { name: "Start a call" });
  const pick = form.getByRole("combobox", { name: "Answers follow this CV" });
  const follows = form.locator(".cvbox");
  const another = () => form.getByRole("button", { name: "Use another CV" }).click();
  const send = (name: string) => form.getByLabel("CV file").setInputFiles(cv(name));
  for (const n of [1, 2, 3, 4, 5]) {
    if (n > 1) await another();
    await send(`Version ${n}.txt`);
    await expect(follows).toContainText(`Version ${n}.txt`);
  }
  await fits(page);
  // A meeting can have one too.
  await form.getByText("Meeting", { exact: true }).click();
  await expect(follows).toBeVisible();
  await form.getByText("Interview", { exact: true }).click();

  await another();
  await send("Version 6.txt");
  const ask = page.getByRole("dialog", { name: "Replace your oldest CV?" });
  await expect(ask).toContainText("Version 1.txt");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(pick.locator("option")).toHaveCount(6);
  await expect(pick.locator("option:checked")).toHaveText("Version 5.txt");
  await send("Version 6.txt");
  await ask.getByRole("button", { name: "Replace it" }).click();
  await expect(follows).toContainText("Version 6.txt");
  await another();
  await expect(pick.locator("option")).toHaveCount(6);
  await expect(pick).not.toContainText("Version 1.txt");

  await page.goto("/memory/cv");
  const list = page.getByRole("region", { name: "CVs you uploaded" });
  await expect(page.getByText("5 of 5 saved")).toBeVisible();
  await fits(page);
  await list.getByRole("button", { name: "Delete Version 2.txt" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("4 of 5 saved")).toBeVisible();
  await expect(list).not.toContainText("Version 2.txt");
  await list
    .getByRole("listitem")
    .filter({ hasText: "Version 4.txt" })
    .getByRole("link", { name: "Use on a call" })
    .click();
  await expect(follows).toContainText("Version 4.txt");
  await form.getByLabel("Job title").fill("Platform engineer");
});

test("a CV chosen before the page has woken up is still saved, and shows in the list", async ({ page }, info) => {
  await enter(page, `early-${info.project.name}-${info.repeatEachIndex}-${info.retry}@example.com`);
  let wake = () => {};
  const asleep = new Promise<void>((done) => (wake = done));
  await page.route("**/_next/static/**/*.js*", async (r) => {
    await asleep;
    await r.continue();
  });
  await page.goto("/memory/cv", { waitUntil: "commit" });
  await page.getByLabel("CV file").setInputFiles(cv("Early bird.txt"));
  wake();
  await expect(page.getByRole("region", { name: "CVs you uploaded" })).toContainText("Early bird.txt");
  await expect(page.getByText("1 of 5 saved")).toBeVisible();
});
