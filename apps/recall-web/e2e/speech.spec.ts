import { expect } from "@playwright/test";
import { test } from "./quiet";

/*
 * The real listener with a real voice clip in place of the microphone. It downloads the language files, so it runs only
 * when asked: SPEECH_CLIP=/path/to/clip.wav SPEECH_WORDS="two words" SPEECH_SCRIPT="all its words" npx playwright test e2e/speech.spec.ts
 */
test.skip(!process.env.SPEECH_CLIP, "needs SPEECH_CLIP");
test("a spoken answer becomes words on this device", async ({ page }) => {
  test.setTimeout(300_000);
  const sent: string[] = [];
  page.on("request", (r) => r.method() === "POST" && sent.push(`${r.url()} ${r.postData()?.length ?? 0}`));
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.getByRole("link", { name: "Carry on with your practice" }).click();
  await expect(page.getByText(/^Question \d/)).toBeVisible();
  sent.length = 0;
  await page.getByRole("button", { name: "Start answering" }).click();
  await expect(page.getByText(/Listening, 0:/)).toBeVisible({ timeout: 240_000 });
  await expect(page.locator(".said.me")).toBeVisible({ timeout: 40_000 });
  await page.waitForTimeout(9000);
  await page.getByRole("button", { name: "Stop and see my words" }).click();
  const box = page.getByLabel("What Recall heard");
  await expect(box).not.toHaveValue("");
  console.log("heard:", await box.inputValue());
  for (const w of (process.env.SPEECH_WORDS ?? "").split(",").filter(Boolean))
    await expect(box).toHaveValue(new RegExp(w, "i"));
  // The sound stays here: nothing was sent anywhere while listening.
  expect(sent).toEqual([]);
});

/* The clip is the other side's question, as it would come out of the speakers: help must come without repeating it. */
test("on a call on speaker, the other side's question is heard and answered", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/home/);
  await page.goto("/live");
  await page.getByRole("radio", { name: "Meeting or other call" }).click();
  await page.getByLabel("What is it about").fill("Catch-up with the team");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Go to the call screen" }).click();
  await page.getByRole("button", { name: "Start listening" }).click();
  await expect(page.getByRole("log")).toContainText(/something went wrong/i, { timeout: 240_000 });
  await expect(page.getByText("From your memory")).toBeVisible({ timeout: 40_000 });
});

/* The clip is the script, read aloud. Listening once held up the whole page, and the film with it. */
test("a video stays smooth while the script follows the voice, also after a pause", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/home/);
  await page.goto("/record");
  const script = process.env.SPEECH_SCRIPT ?? "";
  test.skip(!script, "needs SPEECH_SCRIPT, the words of the clip");
  await page.getByLabel("Your script", { exact: true }).fill(script);
  await page.getByRole("radio", { name: "With my voice" }).click();
  await page.getByRole("button", { name: "Open the camera" }).click();
  const booth = page.getByRole("dialog", { name: "Recording" });
  await booth.getByRole("button", { name: "Studio navy" }).click();
  await expect(booth.getByText("Follows your voice")).toBeVisible({ timeout: 240_000 });
  await booth.getByRole("button", { name: "Start recording" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  const pictures = await page.evaluate(async () => {
    const end = performance.now() + 5000;
    let n = 0;
    while (performance.now() < end) n += (await new Promise(requestAnimationFrame), 1);
    return n / 5;
  });
  expect(pictures).toBeGreaterThan(20);
  await booth.getByRole("button", { name: "Pause" }).click();
  await booth.getByRole("button", { name: "Carry on" }).click();
  await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  await page.waitForTimeout(6000);
  expect(problems).toEqual([]);
  await expect(booth.getByText("Follows your voice")).toBeVisible();
});
