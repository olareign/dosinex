import { readFile, stat } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { enter } from "./door";
import { test } from "./quiet";

// The browser's own test camera and microphone stand in for a person.
const demo = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  // It builds a whole made-up history, which takes a while when other tests are doing the same.
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
  await page.goto("/record");
  await expect(page.locator('main [aria-busy="false"]')).toBeVisible();
};
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
const SCRIPT = `Hello, I am Tobi, and I build payment systems for small shops.

Last year our refunds ran twice in one night. I stopped the queue, found the cause and paid everyone the right amount by morning.

I would love to bring that care to your team. Thank you for watching.`;
const write = async (page: Page) => {
  await page.getByLabel("What is the video").fill("Hello to Harbour Pay");
  await page.getByLabel("Your script", { exact: true }).fill(SCRIPT);
  await page.getByRole("radio", { name: "Steady pace" }).click();
};
/** How long the file really is, and whether it can be moved through. */
const look = (page: Page) =>
  page.locator("li.isnew video").evaluate(async (v: HTMLVideoElement) => {
    if (v.readyState < 1) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
    v.currentTime = 1;
    await new Promise((r) => v.addEventListener("seeked", r, { once: true }));
    return { seconds: v.duration, width: v.videoWidth };
  });

test("records a video in parts, does one again, and downloads it", async ({ page }, info) => {
  const sent: string[] = [];
  page.on("request", (r) => r.method() !== "GET" && sent.push(`${r.url()} ${r.postDataBuffer()?.length ?? 0}`));
  await demo(page);
  await page.getByRole("button", { name: "Open the camera" }).click();
  await expect(page.getByText("Write or paste your script first")).toBeVisible();
  await write(page);
  await expect(page.getByLabel("Short ending")).toHaveValue(
    "I would love to bring that care to your team. Thank you for watching.",
  );
  await fits(page);
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  // The script card takes the size it is dragged to, and gives it up again.
  const lines = booth.locator(".lines");
  const usual = (await lines.boundingBox())!;
  const corner = booth.getByRole("button", { name: /Change the size of the script/ });
  const at = (await corner.boundingBox())!;
  await page.mouse.move(at.x + 14, at.y + 14);
  await page.mouse.down();
  await page.mouse.move(at.x - 26, at.y - 46, { steps: 4 });
  await page.mouse.up();
  const now = (await lines.boundingBox())!;
  expect(Math.abs(usual.width - now.width - 80)).toBeLessThan(3);
  expect(Math.abs(usual.height - now.height - 60)).toBeLessThan(3);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/script-card.png` });
  await corner.press("ArrowDown");
  expect(Math.abs((await lines.boundingBox())!.height - now.height - 24)).toBeLessThan(3);
  await corner.dblclick();
  expect((await lines.boundingBox())!.width).toBe(usual.width);
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  await fits(page);
  await page.waitForTimeout(2500);
  await booth.getByRole("button", { name: "Pause" }).click();
  await expect(booth.getByText("Paused", { exact: true })).toBeVisible();
  await booth.getByRole("button", { name: "Carry on" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  // At a steady pace the script reaches the second part by itself. Then that part again.
  await expect(booth.locator(".lines")).toHaveAttribute("data-part", "1");
  // The whole script is there, and what was said has changed colour.
  await expect(booth.getByRole("region", { name: "Your script" })).toContainText("Thank you for watching.");
  await expect(booth.locator(".script .done").first()).toHaveText("Hello, ");
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `test-results/booth-${info.project.name}.png` });
  await booth.getByRole("button", { name: "This part again" }).click();
  await expect(booth.getByText("Part 2 of 3")).toBeVisible();
  await expect(booth.locator(".script .done")).toHaveCount(12);
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  await page.waitForTimeout(2000);
  await booth.getByRole("button", { name: "Finish" }).click();

  await expect(page.getByRole("heading", { name: "Hello to Harbour Pay is ready" })).toBeVisible();
  const film = await look(page);
  // About five seconds of the first part and two of the second. The three that were done again are gone.
  expect(film.seconds).toBeGreaterThan(6);
  expect(film.seconds).toBeLessThan(9);
  expect(film.width).toBeGreaterThan(0);
  await fits(page);
  await page.screenshot({ path: `test-results/filmed-${info.project.name}.png`, fullPage: true });
  const use = page.getByRole("region", { name: "Your video plan" });
  await expect(use.getByText("16 of 20")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/filmed.png`, fullPage: true });
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download" }).click(),
  ]);
  await expect(page.getByText("You have 15 of 20 downloads left")).toBeVisible();
  await expect(use.getByText("15 of 20")).toBeVisible();
  // The same video again takes nothing.
  await expect(page.locator("li.isnew").getByRole("link", { name: "Download" })).toBeVisible();
  expect(file.suggestedFilename()).toMatch(/^hello-to-harbour-pay\.(mp4|webm)$/);
  const path = await file.path();
  expect((await stat(path)).size).toBeGreaterThan(20_000);
  const head = (await readFile(path)).subarray(0, 12);
  expect(head.includes("ftyp") || head[0] === 0x1a).toBe(true);
  // RCL-12: no request was big enough to hold a video.
  expect(sent.filter((s) => Number(s.split(" ").at(-1)) > 20_000)).toEqual([]);

  // Still there after coming back, until it is deleted.
  await page.reload();
  const saved = page.getByRole("region", { name: "Saved on this device" });
  await expect(saved.getByText("Hello to Harbour Pay")).toBeVisible();
  await saved.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete video" }).click();
  await expect(page.getByText("Video deleted")).toBeVisible();
  await expect(saved).toBeHidden();
});

test("the short ending takes over, and recording stops at the limit", async ({ page }) => {
  // It really records for thirty seconds.
  test.setTimeout(90_000);
  await demo(page);
  await write(page);
  await page.getByLabel("Your script", { exact: true }).fill(`${SCRIPT}\n\n${SCRIPT}`);
  await page.getByRole("radio", { name: "30 s", exact: true }).click();
  await expect(page.getByText(/over your 0:30 limit/)).toBeVisible();
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Short ending")).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole("heading", { name: "Hello to Harbour Pay is ready" })).toBeVisible({ timeout: 25_000 });
  expect((await look(page)).seconds).toBeGreaterThan(28);
});

test("a refused camera is explained, and leaving never loses the script", async ({ page }) => {
  await demo(page);
  await write(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  await page.getByRole("button", { name: "Open the camera" }).click();
  await expect(page.getByText(/Your browser is blocking the camera/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.getByRole("button", { name: "Close the camera" }).click();
  await page.reload();
  await expect(page.getByLabel("Your script", { exact: true })).toHaveValue(SCRIPT);
});

test("losing the voice never stops the recording", async ({ page }) => {
  // RCL-13: the listener cannot load.
  await page.route("**/speech/**", (r) => r.abort());
  await demo(page);
  await write(page);
  await page.getByRole("radio", { name: "With my voice" }).click();
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  await expect(booth.getByText(/moves at a steady pace/)).toBeVisible();
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  await page.waitForTimeout(1500);
  // The space bar, the Next button and a tap on a word all move the script, so nobody waits for it.
  const done = booth.locator(".script .done");
  await booth.press(" ");
  await expect.poll(() => done.count()).toBeGreaterThanOrEqual(12);
  await booth.getByRole("button", { name: "Next" }).click();
  await expect.poll(() => done.count()).toBeGreaterThanOrEqual(21);
  await booth.locator('[data-word="3"]').click();
  await expect.poll(() => done.count()).toBeLessThan(9);
  await booth.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Hello to Harbour Pay is ready" })).toBeVisible();
});

test("a script comes from a file or a story", async ({ page }) => {
  await demo(page);
  await page
    .getByLabel("Script file")
    .setInputFiles({ name: "s.txt", mimeType: "text/plain", buffer: Buffer.from(SCRIPT) });
  await expect(page.getByLabel("Your script", { exact: true })).toHaveValue(SCRIPT);
  await page.getByLabel("Start from a story").selectOption({ label: "Said no to a Friday launch" });
  await page.getByRole("button", { name: "Replace it" }).click();
  await expect(page.getByLabel("Your script", { exact: true })).toHaveValue(/refunds on a Friday/);
});

test("the script glides, and never jumps", async ({ page }) => {
  await demo(page);
  await write(page);
  await page.getByLabel("Your script", { exact: true }).fill(`${SCRIPT}\n\n${SCRIPT}\n\n${SCRIPT}`);
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  await booth.getByRole("slider", { name: "Pace" }).fill("200");
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  await expect.poll(() => booth.locator(".script .done").count(), { timeout: 20_000 }).toBeGreaterThan(30);
  const steps = await booth.locator(".script").evaluate(async (el) => {
    const tops: number[] = [];
    for (let i = 0; i < 40; i++) {
      tops.push(el.scrollTop);
      await new Promise((r) => setTimeout(r, 100));
    }
    return tops.slice(1).map((t, i) => t - tops[i]!);
  });
  // It moved, always forwards, and never by as much as a line at once.
  expect(steps.reduce((a, b) => a + b, 0)).toBeGreaterThan(30);
  for (const s of steps) expect(s).toBeGreaterThanOrEqual(0);
  expect(Math.max(...steps)).toBeLessThan(20);
});

test("a background is chosen before recording, is in the film, and is remembered", async ({ page }) => {
  const outside: string[] = [];
  page.on(
    "request",
    (r) => !/^(blob|data):/.test(r.url()) && new URL(r.url()).hostname !== "localhost" && outside.push(r.url()),
  );
  await demo(page);
  await write(page);
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  const places = booth.getByRole("group", { name: "Background" });
  await expect(places.getByRole("button", { name: "My room" })).toHaveAttribute("aria-pressed", "true");
  const navy = places.getByRole("button", { name: "Studio navy" });
  await navy.click();
  await expect(booth.getByRole("button", { name: "Start recording" })).toBeEnabled({ timeout: 30_000 });
  await expect(navy).toHaveAttribute("aria-pressed", "true");
  await fits(page);
  // The test camera shows no person, so the whole picture becomes the wall.
  const corner = () =>
    booth.locator("canvas").evaluate((c: HTMLCanvasElement) => [...c.getContext("2d")!.getImageData(8, 8, 1, 1).data]);
  await expect
    .poll(async () => {
      const [r, g, b] = await corner();
      return b! > r! && r! < 80 && g! < 90;
    })
    .toBe(true);
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  await expect(places).toBeHidden();
  await page.waitForTimeout(3000);
  await booth.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Hello to Harbour Pay is ready" })).toBeVisible();
  const [r, , b] = await page.locator("li.isnew video").evaluate(async (v: HTMLVideoElement) => {
    if (v.readyState < 2) await new Promise((done) => v.addEventListener("loadeddata", done, { once: true }));
    v.currentTime = 1.5;
    await new Promise((done) => v.addEventListener("seeked", done, { once: true }));
    const c = Object.assign(document.createElement("canvas"), { width: v.videoWidth, height: v.videoHeight });
    c.getContext("2d")!.drawImage(v, 0, 0);
    return [...c.getContext("2d")!.getImageData(8, 8, 1, 1).data];
  });
  expect(b!).toBeGreaterThan(r!);
  expect(r!).toBeLessThan(90);
  await page.getByRole("button", { name: "Record again" }).click();
  await expect(navy).toHaveAttribute("aria-pressed", "true", { timeout: 30_000 });
  expect(outside).toEqual([]);
});

test("a background that cannot load says so, and recording still works", async ({ page }) => {
  await page.route("**/backdrops/engine/**", (r) => r.abort());
  await demo(page);
  await write(page);
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  await booth.getByRole("button", { name: "Bright office" }).click();
  await expect(booth.getByText("That background could not be loaded")).toBeVisible();
  await expect(booth.getByRole("button", { name: "My room" })).toHaveAttribute("aria-pressed", "true");
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
});

test("a background that breaks starts again by itself, and if it cannot, says so", async ({ page }) => {
  await demo(page);
  await write(page);
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  const places = booth.getByRole("group", { name: "Background" });
  await places.getByRole("button", { name: "Studio navy" }).click();
  await expect(booth.getByRole("button", { name: "Start recording" })).toBeEnabled({ timeout: 30_000 });
  // The pictures sit side by side, none over the next.
  const boxes = await places
    .getByRole("button")
    .evaluateAll((all) => all.map((b) => [b.getBoundingClientRect(), b.firstElementChild!.getBoundingClientRect()]));
  for (const [b, pic] of boxes) {
    expect(pic!.width).toBeLessThanOrEqual(b!.width);
    expect(pic!.height).toBeCloseTo(boxes[0]![1]!.height, 0);
    expect(b!.height).toBeCloseTo(boxes[0]![0]!.height, 0);
  }
  const breakIt = (times: number) =>
    page.evaluate((n) => {
      type E = { prototype: { send: (o: unknown) => Promise<void> } };
      const proto = (window as unknown as { SelfieSegmentation: E }).SelfieSegmentation.prototype;
      const real = proto.send;
      const w = window as unknown as { broke: number };
      w.broke = 0;
      proto.send = function (o) {
        if (w.broke >= n) return real.call(this, o);
        w.broke++;
        return Promise.reject(new Error("context lost"));
      };
    }, times);
  const broke = () => page.evaluate(() => (window as unknown as { broke: number }).broke);
  await breakIt(1);
  await expect.poll(broke).toBe(1);
  await page.waitForTimeout(3000);
  await expect(places.getByRole("button", { name: "Studio navy" })).toHaveAttribute("aria-pressed", "true");
  await expect(booth.getByText("The background stopped working")).toBeHidden();
  await breakIt(99);
  await expect(booth.getByText("The background stopped working")).toBeVisible();
  await expect(places.getByRole("button", { name: "My room" })).toHaveAttribute("aria-pressed", "true");
});

test("the recorder fits a computer screen", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  await demo(page);
  await write(page);
  await fits(page);
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  await expect(booth.getByRole("button", { name: "Start recording" })).toBeVisible();
  // The script sits at the top, in the middle, under the camera.
  const box = (await booth.locator(".lines").boundingBox())!;
  expect(box.y).toBeLessThan(40);
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(4);
  await page.screenshot({ path: "test-results/booth-desktop.png" });
  await page.close();
});

test("a copy is kept online only when asked, opens on another device, and goes when deleted", async ({
  page,
  browser,
}) => {
  const open = async (p: Page) => {
    await enter(p, "hana@example.com");
    await p.waitForURL(/\/home/);
    await p.goto("/record");
    await expect(p.locator('main [aria-busy="false"]')).toBeVisible();
  };
  await open(page);
  await write(page);
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  await page.waitForTimeout(2500);
  await booth.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByText("has not been sent anywhere")).toBeVisible();

  // A lost connection says so, and the video is still here to try again with.
  await page.route("**/bucket/**", (r) => r.abort());
  await page.getByRole("button", { name: "Keep online" }).click();
  await expect(page.getByText(/did not get there/)).toBeVisible();
  await page.unroute("**/bucket/**");
  await page.getByRole("button", { name: "Keep online" }).click();
  await expect(page.getByText("Kept online. Only you can open it.")).toBeVisible();
  const shelf = page.getByRole("region", { name: "Kept online" });
  await expect(shelf.getByText(/of 1 GB used/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep online" })).toBeHidden();
  await fits(page);

  const other = await browser.newPage();
  await open(other);
  const there = other.getByRole("region", { name: "Kept online" });
  await there.getByRole("button", { name: "Watch" }).click();
  await expect
    .poll(() => there.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 10_000 })
    .toBeGreaterThan(0);
  const [file] = await Promise.all([
    other.waitForEvent("download"),
    there.getByRole("button", { name: "Download" }).click(),
  ]);
  expect((await stat(await file.path())).size).toBeGreaterThan(20_000);
  await there.getByRole("button", { name: "Delete" }).click();
  await other.getByRole("button", { name: "Delete online copy" }).click();
  await expect(there).toBeHidden();
  await other.close();
  // The first device still has its own.
  await page.reload();
  await expect(page.getByRole("region", { name: "Saved on this device" })).toBeVisible();
  await expect(shelf).toBeHidden();
});
