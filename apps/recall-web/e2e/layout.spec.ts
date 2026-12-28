import { expect, type Page, type TestInfo } from "@playwright/test";
import { enter } from "./door";
import { test } from "./quiet";
import { faults } from "./straight";

/* Nothing on the call pages may be crooked, cut off or on top of something else, at any width people use. */
const SIZES: [number, number][] = [
  [360, 740],
  [390, 844],
  [768, 1024],
  [1280, 820],
  [1920, 1080],
];
const straight = async (page: Page, name: string, info: TestInfo) => {
  // The page itself, not the shape of it that shows while it loads.
  await expect(page.locator(".sk:visible")).toHaveCount(0);
  // Nothing is pointed at, so no hover name is in the way.
  await page.mouse.move(2, 2);
  for (const [width, height] of SIZES.filter(([w]) => w < 700 === (info.project.name === "phone"))) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => faults(page), { message: `${name} at ${width}`, timeout: 5000 }).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}.png` });
  }
};

test("starting a call, the CVs and an empty list of calls are straight", async ({ page }, info) => {
  await enter(page, `straight-${info.project.name}-${info.repeatEachIndex}-${info.retry}@example.com`);
  await page.goto("/live");
  await straight(page, "start-empty", info);
  await page.goto("/past");
  await straight(page, "past-empty", info);
  await page.goto("/memory/cv");
  await page.getByLabel("CV file").setInputFiles({
    name: "Amara Obi, a much longer file name for a platform role.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Amara Obi\nSenior platform engineer at Copper Lane from 2019 to 2026.\nMoved forty services."),
  });
  await expect(page.getByText("1 of 5 saved")).toBeVisible();
  await straight(page, "cvs", info);
  await page.goto("/live");
  await straight(page, "start", info);
  await page.getByRole("button", { name: "Use another CV" }).click();
  await straight(page, "start-choose", info);
});

test("a call is straight while it listens, answers, shows code and ends", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
  await page.goto("/live");
  await page.getByRole("button", { name: "Play the sample call" }).click();
  const press = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await press("Pause");
  await straight(page, "listening", info);
  await press("Carry on");
  await expect(page.getByText("From your memory")).toBeVisible({ timeout: 20_000 });
  await press("Pause");
  await straight(page, "answer", info);
  await press("Screenshot");
  await expect(page.getByText("function firstUnique(text) {")).toBeVisible();
  await straight(page, "code", info);
  await press("Type a question");
  await straight(page, "typing", info);
  await press("Fold the controls away");
  await straight(page, "folded", info);
  await press("Show the controls");
  await press("End");
  await expect(page.getByRole("heading", { name: "What went well" })).toBeVisible({ timeout: 20_000 });
  await straight(page, "how", info);
  await page.getByRole("tab", { name: "Conversation" }).click();
  await straight(page, "talk", info);
  await page.goto("/past");
  await straight(page, "past", info);
});

test("the check itself notices a crooked page", async ({ page }, info) => {
  await enter(page, `crooked-${info.project.name}-${info.repeatEachIndex}-${info.retry}@example.com`);
  await page.goto("/live");
  await page.addStyleTag({
    content: ".startcall .big { width: 3000px; flex: none } .plain .btn svg { margin-top: 20px }",
  });
  await expect.poll(async () => (await faults(page)).join()).toMatch(/outside[^]*icon off centre/);
});
