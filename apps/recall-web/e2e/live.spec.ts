import { expect, type Page } from "@playwright/test";
import { test } from "./quiet";

/* A call from start to remarks. The sample call uses the same help and the same remarks as a real one. */
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const demo = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  // It builds a whole made-up history, which takes a while when other tests are doing the same.
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
};
const shot = (page: Page, name: string, project: string) =>
  process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/${project}-${name}.png`, fullPage: true })
    : undefined;

/** Like a video call: in the middle, at the bottom of the screen, on every size of screen. */
const controlsAtTheBottom = async (page: Page) => {
  const at = (await page.getByRole("toolbar", { name: "Call controls" }).boundingBox())!;
  const main = (await page.locator(".cs").boundingBox())!;
  const { height } = page.viewportSize()!;
  expect(Math.abs(at.x + at.width / 2 - (main.x + main.width / 2))).toBeLessThan(12);
  expect(at.y + at.height).toBeLessThanOrEqual(height);
  expect(at.y + at.height).toBeGreaterThan(height - 60);
};

test("a call gives help from memory, then remarks, then a practice", async ({ page }, info) => {
  // It plays a whole sample call, which alone takes most of the usual limit.
  test.setTimeout(90_000);
  const outside: string[] = [];
  const broken: string[] = [];
  page.on("pageerror", (e) => broken.push(e.message));
  page.on("request", (r) => new URL(r.url()).hostname !== "localhost" && outside.push(r.url()));
  // What the browser is asked to read out. The demo has no natural voice, so it is always the browser's own.
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    speechSynthesis.speak = (u) => {
      spoken.push(u.text);
      setTimeout(() => u.onstart?.(new Event("start") as SpeechSynthesisEvent), 10);
      setTimeout(() => u.onend?.(new Event("end") as SpeechSynthesisEvent), 900);
    };
  });
  const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  await demo(page);
  await page.waitForTimeout(process.env.SHOTS ? 1500 : 0);
  await shot(page, "home", info.project.name);
  await page.goto("/live");
  await expect(page.getByRole("heading", { name: "Start a call", level: 1 })).toBeVisible();
  await shot(page, "setup", info.project.name);

  // One press starts a call, so the page says what starting means. Without a title it says what is missing.
  await expect(page.getByText("By starting, you confirm that notes and AI help are allowed")).toBeVisible();
  await page.getByRole("button", { name: "Start call" }).click();
  await expect(page.getByText("Say what the call is about")).toBeVisible();

  await page.getByRole("button", { name: "Play the sample call" }).click();
  const help = page.getByRole("region", { name: "Help" });
  await expect(help.getByText("Tell me about a time something went wrong at work.")).toBeVisible({ timeout: 15_000 });
  // The interviewer is heard, not only read.
  expect(await spoken()).toEqual([
    "Thanks for joining. I have read your CV, so let's go straight in.",
    "Tell me about a time something went wrong at work.",
  ]);
  await expect(help.getByText("From your memory")).toBeVisible();
  await expect(help.getByText("The night payouts ran twice")).toBeVisible();
  // Help is on screen without scrolling, on a phone too.
  await expect(help.getByText("From your memory")).toBeInViewport();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await fits(page);
  await shot(page, "help", info.project.name);

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Paused" })).toBeVisible();
  // Something it did not hear can be typed, and what is not in memory says so.
  await page.getByRole("button", { name: "Type a question" }).click();
  await page.getByLabel("The question you missed").fill("Have you ever flown a helicopter?");
  await page.getByRole("button", { name: "Get the answer" }).click();
  await expect(help.getByText("General answer, not from your CV")).toBeVisible();
  // The answers before this one are a press away.
  await expect(help.getByText("2 of 2")).toBeVisible();
  await help.getByRole("button", { name: "Earlier answer" }).click();
  await expect(help.getByText("Tell me about a time something went wrong at work.")).toBeVisible();
  await help.getByRole("button", { name: "Later answer" }).click();
  await expect(help.getByText("Have you ever flown a helicopter?")).toBeVisible();
  // One press sends the screen straight to Recall: nothing to paste, and the answer comes with its code.
  await page.getByRole("button", { name: "Screenshot", exact: true }).click();
  await expect(help.getByText("From your screenshot")).toBeVisible();
  await expect(help.getByText("function firstUnique(text) {")).toBeVisible();
  // The same answer in another language, and back again.
  const languages = help.getByRole("group", { name: "Language of the code" });
  await expect(languages.getByRole("button", { name: "JavaScript" })).toHaveAttribute("aria-pressed", "true");
  await languages.getByRole("button", { name: "Python" }).click();
  await expect(help.getByText("def first_unique(text):")).toBeVisible();
  await languages.getByRole("button", { name: "More" }).click();
  await languages.getByRole("button", { name: "Kotlin" }).click();
  await expect(help.getByText("fun firstUnique(text: String)")).toBeVisible();
  await fits(page);
  await shot(page, "languages", info.project.name);
  await languages.getByRole("button", { name: "Fewer" }).click();
  await expect(languages.getByRole("button", { name: "Swift" })).toHaveCount(0);
  await expect(languages.getByRole("button", { name: "Kotlin" })).toBeVisible();
  await languages.getByRole("button", { name: "JavaScript" }).click();
  await expect(help.getByText("function firstUnique(text) {")).toBeVisible();
  await fits(page);
  await shot(page, "screenshot", info.project.name);
  await controlsAtTheBottom(page);
  // The controls fold away to one small button, and stay so until they are wanted.
  await page.getByRole("button", { name: "Fold the controls away" }).click();
  await expect(page.getByRole("toolbar", { name: "Call controls" })).toBeHidden();
  await page.getByRole("button", { name: "Show the controls" }).click();
  await page.getByRole("button", { name: "Carry on" }).click();
  // With the voice off, the words still come.
  await page.getByRole("button", { name: "Turn the interviewer’s voice off" }).click();
  const before = (await spoken()).length;
  await expect(help.getByText("And how do you help someone new on your team?")).toBeVisible({ timeout: 30_000 });
  expect(await spoken()).toHaveLength(before);

  await page.getByRole("button", { name: "End", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What went well" })).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole("heading", { name: "What you were asked" })).toBeVisible();
  await fits(page);
  await page.waitForTimeout(process.env.SHOTS ? 1500 : 0);
  await shot(page, "remarks", info.project.name);
  // What was said is here and nowhere else, with what Recall suggested in between.
  await page.getByRole("tab", { name: "Conversation" }).click();
  const talk = page.getByRole("region", { name: "What was said" });
  await expect(talk.locator(".saidby.them").first()).toContainText("Interviewer");
  await expect(talk.locator(".saidby.me").first()).toContainText("You");
  await expect(talk.getByText("What Recall suggested").first()).toBeVisible();
  const first = await talk.locator(".saidby.them").first().locator("p").innerText();
  await talk.getByRole("button", { name: "Swap who said what" }).click();
  await expect(talk.locator(".saidby.me").first()).toContainText(first);
  await fits(page);
  await page.getByRole("tab", { name: "How it went" }).click();
  await page.getByRole("button", { name: "Practise these questions" }).click();
  await expect(page.getByText("Question 1 of")).toBeVisible();
  expect(broken).toEqual([]);

  await page.goto("/home");
  await expect(page.getByRole("region", { name: "Your calls" })).toContainText("After Sample call");
  expect(outside).toEqual([]);
});

test("the home page leads with the next call, and a gap can be closed from it", async ({ page }, info) => {
  await demo(page);
  const next = page.getByRole("region", { name: "Your next call" });
  // Planned for the next day in UTC, which is already "today" for someone just past midnight further east.
  await expect(next).toContainText(/Your next call is (today|tomorrow) at/);
  await expect(next).toContainText("Senior backend engineer at Harbour Pay");
  // Any question can be tried on the spot.
  await next.getByLabel("Type a question they might ask").fill("How do you help a junior engineer who is stuck?");
  await next.getByRole("button", { name: "Show me" }).click();
  await expect(next.getByText("From your story “Helped a junior engineer find their feet”")).toBeVisible();
  await next.getByLabel("Type a question they might ask").fill("Have you ever flown a helicopter?");
  await next.getByRole("button", { name: "Show me" }).click();
  await expect(next.getByText("Not in your memory or CV")).toBeVisible();

  const gaps = page.getByRole("region", { name: "Questions you have no story for" });
  const count = await gaps.getByRole("listitem").count();
  await gaps
    .getByRole("button", { name: /^Add a story/ })
    .first()
    .click();
  const form = page.getByRole("form", { name: "Add a story" });
  await form.getByRole("button", { name: "Save the story" }).click();
  await expect(form.getByText("Give it a short name")).toBeVisible();
  const asked = await page.getByRole("dialog").getByRole("heading").innerText();
  await form
    .getByLabel("Your answer, in your own words")
    .fill("I want to look after payments that people depend on every day.");
  await form.getByLabel("A short name for it").fill("Why payments");
  await form.getByRole("button", { name: "Save the story" }).click();
  await expect(page.getByText("Saved to your stories")).toBeVisible();
  await expect(gaps.getByText(asked)).toBeHidden();
  expect(count).toBeGreaterThan(0);
  await fits(page);

  await next.getByRole("link", { name: "Get ready for it" }).click();
  await expect(page.getByText("Your story “Why payments”")).toBeVisible();
  await fits(page);
  await shot(page, "planned", info.project.name);
  // The demo listens on the device, which is a large download.
  await page.route("**/speech/index.js", (r) => r.abort());
  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Start call" }).click();
  await expect(page.getByRole("toolbar", { name: "Call controls" })).toBeVisible();
  await page.goto("/home");
  await expect(next).toContainText("You are on a call");
});

test("a call can be added ahead of time, moved and deleted", async ({ page }) => {
  await demo(page);
  await page.goto("/live");
  const ahead = page.getByRole("region", { name: "Calls coming up" });
  await ahead.getByRole("button", { name: "Add a call" }).click();
  const form = page.getByRole("form", { name: "Add a call" });
  await form.getByRole("button", { name: "Add the call" }).click();
  await expect(form.getByText("Say what the call is about")).toBeVisible();
  await expect(form.getByText("Choose the day and time")).toBeVisible();
  const box = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 16);
  await form.getByLabel("Job title").fill("Platform engineer");
  await form.getByLabel("Day and time").fill(box(-2));
  await form.getByRole("button", { name: "Add the call" }).click();
  await expect(form.getByText("That time has passed")).toBeVisible();
  await form.getByLabel("Day and time").fill(box(5));
  await form.getByRole("button", { name: "Add the call" }).click();
  await expect(page.getByRole("heading", { name: "Platform engineer", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What they are likely to ask" })).toBeVisible();
  await page.getByRole("button", { name: "Change the time" }).click();
  await page.getByRole("form", { name: "Change the time" }).getByLabel("Day and time").fill(box(9));
  await page.getByRole("button", { name: "Save the time" }).click();
  await expect(page.getByText("Time changed")).toBeVisible();
  await page.getByRole("button", { name: "Delete this call" }).click();
  await page.getByRole("button", { name: "Delete call", exact: true }).click();
  await expect(page.getByText("Call deleted")).toBeVisible();
  await expect(ahead.getByText("Platform engineer")).toBeHidden();
});

test("on speaker, the voice from the speakers is not taken out", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = (c) => {
      Object.assign(window, { asked: c });
      return Promise.reject(new DOMException("no", "NotAllowedError"));
    };
  });
  await demo(page);
  await page.goto("/live");
  await page.getByRole("radio", { name: "Meeting" }).click();
  await page.getByLabel("What it is about").fill("Catch-up with the team");
  // The demo listens on the device, which is a large download, so the page says so first.
  await expect(page.getByText("downloads about 170 MB")).toBeVisible();
  await page.getByRole("button", { name: "Start call" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { asked?: MediaStreamConstraints }).asked?.audio))
    .toMatchObject({ echoCancellation: false, noiseSuppression: false });
});

test("a refused microphone says what to do, and a call can be deleted", async ({ page }) => {
  await demo(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  await page.goto("/live");
  await page.getByRole("radio", { name: "Meeting" }).click();
  await page.getByLabel("What it is about").fill("Catch-up with the team");
  await page.getByRole("button", { name: "Start call" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "blocking the microphone" })).toBeVisible();

  await page.goto("/past");
  await page.locator('.calls a[href^="/past/"]').first().click();
  await page.getByRole("button", { name: "Delete this call" }).click();
  await page.getByRole("button", { name: "Delete call", exact: true }).click();
  await expect(page.getByText("Call deleted")).toBeVisible();
});

test("the shortcuts do what the buttons do, and can be turned off", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "A phone has no keyboard");
  await demo(page);
  await page.goto("/live");
  await page.getByRole("button", { name: "Play the sample call" }).click();
  const help = page.getByRole("region", { name: "Help" });
  await expect(page.getByRole("status").filter({ hasText: "Listening" }).first()).toBeVisible();
  await page.keyboard.press("Alt+KeyP");
  await expect(page.getByRole("button", { name: "Carry on" })).toBeVisible();
  await page.keyboard.press("Alt+KeyS");
  await expect(help.getByText("From your screenshot")).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.keyboard.press("Alt+KeyC");
  await expect(page.getByText("Copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("function firstUnique(text) {");

  // The list, and the switch, are on the page that starts a call.
  page.on("dialog", (d) => void d.accept());
  await page.goto("/live");
  const keys = page.getByRole("region", { name: "Shortcuts" });
  await expect(keys.getByText("Help me now")).toBeVisible();
  await keys.getByRole("switch", { name: "Use shortcuts" }).click();
  await page.getByRole("button", { name: "Play the sample call" }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.keyboard.press("Alt+KeyP");
  await page.waitForTimeout(300);
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
});

test("the floating window has the help and the controls", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "Phones have no floating window");
  await demo(page);
  await page.goto("/live");
  await page.getByRole("button", { name: "Play the sample call" }).click();
  await page.getByRole("button", { name: "Float over other apps" }).first().click();
  const inside = (js: string) =>
    page.evaluate(
      (code) =>
        new Function("d", `return ${code}`)(
          (window as unknown as { documentPictureInPicture: { window: Window } }).documentPictureInPicture.window
            .document,
        ) as string,
      js,
    );
  await expect.poll(() => inside("String(!!d.querySelector('.calldock [aria-label=Screenshot]'))")).toBe("true");
  await inside("d.querySelector('.calldock [aria-label=Screenshot]').click() ?? ''");
  await expect.poll(() => inside("d.body.innerText")).toContain("From your screenshot");
  // Named, so a failure says what is too wide.
  expect(
    await inside(
      "[...d.querySelectorAll('body *')].filter((e) => !e.closest('svg, pre *') && e.getBoundingClientRect().right > d.documentElement.clientWidth + 1).map((e) => e.className + ' ' + Math.round(e.getBoundingClientRect().right) + '/' + d.documentElement.clientWidth).join()",
    ),
  ).toBe("");
  expect(await inside("String(d.documentElement.scrollWidth <= d.documentElement.clientWidth)")).toBe("true");
});
