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
  const form = page.getByRole("form", { name: "Start a live call" });
  const pick = form.getByLabel("Your CV for this call (optional)");
  const send = (name: string) => form.getByLabel("CV file").setInputFiles(cv(name));
  await expect(pick).toHaveValue("");
  for (const n of [1, 2, 3, 4, 5]) {
    await send(`Version ${n}.txt`);
    await expect(pick.locator("option:checked")).toHaveText(`Version ${n}.txt`);
  }
  await fits(page);
  // A meeting can have one too.
  await form.getByText("Meeting or other call").click();
  await expect(pick).toBeVisible();
  await form.getByText("Interview", { exact: true }).click();

  await send("Version 6.txt");
  const ask = page.getByRole("dialog", { name: "Replace your oldest CV?" });
  await expect(ask).toContainText("Version 1.txt");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(pick.locator("option")).toHaveCount(6);
  await expect(pick.locator("option:checked")).toHaveText("Version 5.txt");
  await send("Version 6.txt");
  await ask.getByRole("button", { name: "Replace it" }).click();
  await expect(pick.locator("option:checked")).toHaveText("Version 6.txt");
  await expect(pick.locator("option")).toHaveCount(6);
  await expect(pick).not.toContainText("Version 1.txt");

  await page.goto("/memory/cv");
  const list = page.getByRole("region", { name: "CVs you uploaded" });
  await expect(list).toContainText("5 of 5");
  await fits(page);
  await list.getByRole("button", { name: "Delete Version 2.txt" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(list).toContainText("4 of 5");
  await expect(list).not.toContainText("Version 2.txt");
  await list
    .getByRole("listitem")
    .filter({ hasText: "Version 4.txt" })
    .getByRole("link", { name: "Use on a call" })
    .click();
  await expect(pick.locator("option:checked")).toHaveText("Version 4.txt");
  await form.getByLabel("Job title").fill("Platform engineer");
  await form.getByLabel("I have checked that notes and AI help are allowed on this call").check();
  await form.getByRole("button", { name: "Go to the call screen" }).click();
  await expect(page.getByText("Answers follow your CV Version 4.txt.")).toBeVisible();
});
