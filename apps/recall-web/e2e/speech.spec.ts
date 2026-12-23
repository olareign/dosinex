import { expect, test } from "@playwright/test";

/*
 * The real listener with a real voice clip in place of the microphone. It downloads the language files, so it runs only
 * when asked: SPEECH_CLIP=/path/to/clip.wav SPEECH_WORDS="two words" npx playwright test e2e/speech.spec.ts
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
