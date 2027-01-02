import { signToken } from "@dosinex/recall/tokens";
import { type APIRequestContext, expect, type Page } from "@playwright/test";
import { enter, signIn } from "./door";
import { test } from "./quiet";

// Changes settings everyone shares, so it runs by itself, last (see playwright.config.ts).
// Both change what everyone sees, so one waits for the other.
test.describe.configure({ mode: "serial" });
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
/** Pictures for a person to look at, only when asked for. */
async function shots(page: Page, name: string) {
  const to = process.env.SHOTS;
  if (!to) return;
  const was = page.viewportSize()!;
  for (const theme of ["light", "dark"])
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${to}/${name}-${width}-${theme}.png` });
    }
  await page.setViewportSize(was);
}
test.afterEach(async ({ request }) => {
  await turn(request, true);
  await speaking(request, true);
});

test("switching things off is said in words, and answers can still be typed", async ({ page, request }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeVisible();
  await signIn(page, "cara@example.com");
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
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Be ready for every interview question" })).toBeVisible();
  await page.goto("/sign-in");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeHidden();
});

test("someone without a pass is told so, buys one, and sees their live time", async ({ page, request }) => {
  test.setTimeout(120_000);
  const sell = async (on: boolean) => {
    const now = await (await request.get(settings, { headers: headers() })).json();
    now.settings.features.passes = on;
    expect((await request.put(settings, { headers: headers(), data: now })).status()).toBe(200);
  };
  await sell(true);
  try {
    // Paystack's own page: it sends the person straight back.
    await page.route("https://checkout.paystack.test/**", (r) =>
      r.fulfill({ status: 302, headers: { Location: new URL(r.request().url()).searchParams.get("back")! } }),
    );
    await page.goto("/sign-in");
    await signIn(page, "member@example.com");
    await expect(page.getByRole("heading", { name: "Welcome, Ada" })).toBeVisible();
    await page.goto("/live");
    await page.getByLabel("Job title").fill("Product designer");
    await page.getByRole("button", { name: "My call is on speaker" }).click();
    await expect(page.getByText("Live calls need a pass.")).toBeVisible();
    await page.getByRole("link", { name: "See passes" }).click();
    await expect(page.getByRole("heading", { name: "You are on the free plan" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Get Gold" }).click();
    await expect(page.getByText("Payment received. Your Gold pass (30 days) has started.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Your pass" })).toContainText("40 h");
    // Used and left are at the top of every page, and nothing is wider than the phone.
    for (const place of ["/home", "/memory", "/practice", "/live", "/account"]) {
      await page.goto(place);
      await expect(page.locator("a.hours")).toContainText("40 h left");
      await expect(page.locator("a.hours")).toContainText("0 min used of 40 h");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await shots(page, "fine");
    for (const state of process.env.SHOTS ? ["low", "last"] : []) {
      await page.locator("a.hours").evaluate((a, st) => {
        a.setAttribute("data-state", st);
        a.querySelector("b")!.textContent = st === "low" ? "55 min left" : "You have 25 min left";
        a.querySelector("i")!.style.width = st === "low" ? "97.7%" : "99%";
        a.insertAdjacentHTML("beforeend", '<span class="do">Add more time</span>');
        if (st === "last") a.querySelector(".do")!.remove();
      }, state);
      await shots(page, `bar-${state}`);
    }

    // The last half hour counts down on the call itself, in red, with a way to add time.
    let left = 1812;
    await page.route(/\/live\/[\w-]+$/, async (r) => {
      if (r.request().method() !== "POST") return r.fallback();
      const answer = await r.fetch();
      const body = (await answer.text()).replace(/"secondsLeft":\d+/, `"secondsLeft":${left}`);
      await r.fulfill({ response: answer, body });
    });
    await page.routeWebSocket(/speech-to-text\/realtime/, (ws) =>
      ws.send(JSON.stringify({ message_type: "session_started" })),
    );
    await page.goto("/live");
    await page.getByLabel("Job title").fill("Product designer");
    await page.getByRole("button", { name: "Start call" }).click();
    const ending = page.getByRole("timer");
    await expect(page.locator(".cs-left")).toBeVisible({ timeout: 25_000 });
    // Seen in full beside the clock, on the narrowest phone too. It was hidden on phones once.
    await page.setViewportSize({ width: 360, height: 780 });
    await expect(page.locator(".cs-left")).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(ending).toContainText(/Your live time ends in 29:5\d/, { timeout: 15_000 });
    await expect(ending.getByRole("link", { name: "Add more time" })).toHaveAttribute("href", "/plan");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shots(page, "call");
    // It stands still while paused, and stops at nothing left.
    await page.getByRole("button", { name: "Pause" }).click();
    const stood = await ending.textContent();
    await page.waitForTimeout(2200);
    expect(await ending.textContent()).toBe(stood);
    left = 590;
    await page.getByRole("button", { name: "Carry on" }).click();
    await expect(ending).toHaveAttribute("data-last", "true");
    // The page ends where its content ends, so the countdown and the call buttons stay in sight however far down it is.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect(ending).toBeInViewport();
    await expect(page.getByRole("toolbar", { name: "Call controls" })).toBeInViewport({ ratio: 1 });
    await shots(page, "last");
    await page.getByRole("button", { name: "Pause" }).click();
    left = 0;
    await page.getByRole("button", { name: "Carry on" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Your live time is used up" })).toBeVisible();
    await expect(page.getByText("Not listening")).toBeVisible();
    await expect(ending).toBeHidden();
  } finally {
    await sell(false);
  }
});

test("an owner shares hours by a link, a friend accepts them, and the owner takes back what is left", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(120_000);
  const sell = async (on: boolean) => {
    const now = await (await request.get(settings, { headers: headers() })).json();
    now.settings.features.passes = on;
    expect((await request.put(settings, { headers: headers(), data: now })).status()).toBe(200);
  };
  const fits = async (p: Page) =>
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await sell(true);
  const theirs = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await page.route("https://checkout.paystack.test/**", (r) =>
      r.fulfill({ status: 302, headers: { Location: new URL(r.request().url()).searchParams.get("back")! } }),
    );
    await enter(page, "owner@example.com");
    await page.goto("/plan");
    // Before paying, the one pass that can be shared says so.
    const cards = page.getByRole("region", { name: "Choose a pass" }).getByRole("article");
    await expect(cards.filter({ hasText: "Share your hours with up to 3 people" })).toHaveCount(1);
    await expect(cards.filter({ hasText: "Gold" })).toContainText("Share your hours with up to 3 people");
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await fits(page);
      await shots(page, `gold-${width}`);
    }
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.getByRole("button", { name: "Get Gold" }).click();
    const pass = page.getByRole("region", { name: "Who has your hours" });
    await expect(pass.getByText("0 of 4 places used")).toBeVisible();

    const invite = async (name: string, more = 0) => {
      await pass.getByRole("button", { name: "Share hours" }).click();
      const box = page.getByRole("dialog", { name: "Share your hours" });
      await box.getByRole("button", { name: "Make the link" }).click();
      await expect(box.getByText("Type their name, so you can tell people apart")).toBeVisible();
      await box.getByLabel("Their name").fill(name);
      for (let i = 0; i < more; i++) await box.getByRole("button", { name: "One hour more" }).click();
      if (more) await expect(box.getByText("You keep 30 h.")).toBeVisible();
      if (more) await shots(page, "share-box");
      await box.getByRole("button", { name: "Make the link" }).click();
      const made = page.getByRole("dialog", { name: `Invite ${name}` });
      const link = await made.getByLabel(`${name}'s own link`).inputValue();
      expect(link).toMatch(/^http:\/\/localhost:3110\/join\/[\w-]{32}$/);
      return { made, link };
    };
    const { made, link } = await invite("Amina", 6);
    await made.getByRole("button", { name: "Copy link" }).click();
    await expect(made.getByText(/Paste it to Amina|Select the link above/)).toBeVisible();
    await made.getByLabel("Or send it by email").fill("amina");
    await made.getByRole("button", { name: "Send", exact: true }).click();
    await expect(made.getByText(/full email address/)).toBeVisible();
    await made.getByLabel("Or send it by email").fill("amina@example.com");
    await made.getByRole("button", { name: "Send", exact: true }).click();
    await expect(made.getByText("Sent to amina@example.com.")).toBeVisible();
    await fits(page);
    await shots(page, "share-link");
    await made.getByRole("button", { name: "Done" }).click();
    await expect(pass.getByText("Link not opened yet")).toBeVisible();

    // The friend has no account. One form, and the hours are theirs.
    const friend = await theirs.newPage();
    await friend.goto(link);
    await expect(friend.getByRole("heading", { name: "Ada shared a Recall pass with you" })).toBeVisible();
    await expect(friend.getByText("Hours used only")).toBeVisible();
    await fits(friend);
    await shots(friend, "share-ticket");
    await friend.getByRole("button", { name: "Accept 10 hours" }).click();
    const join = friend.getByRole("dialog", { name: "Create your free account" });
    await join.getByLabel("Your name").fill("Amina Bello");
    await join.getByLabel("Email").fill("amina-friend@example.com");
    await join.getByLabel("Password", { exact: true }).fill("a long enough password");
    await join.getByRole("checkbox").check();
    await join.getByRole("button", { name: "Create account" }).click();
    await expect(friend.getByText("The hours Ada shared are yours now.")).toBeVisible({ timeout: 20_000 });
    await expect(friend.getByRole("region", { name: "Hours shared by Ada" })).toContainText("left of 10 h");
    await expect(friend.locator("a.hours")).toContainText("10 h left");
    await fits(friend);
    await shots(friend, "share-friend");
    // The link is used up, and says nothing about whose it was.
    await friend.goto(link);
    await expect(friend.getByRole("heading", { name: "This link was already used" })).toBeVisible();
    await expect(friend.getByText("Ada")).toBeHidden();
    await friend.goto("/join/nonsense");
    await expect(friend.getByRole("heading", { name: "This link does not work any more" })).toBeVisible();
    await shots(friend, "share-gone");

    await page.goto("/plan");
    // How many screenshots are free is said here, to someone who has the pass.
    const own = page.getByRole("region", { name: "Your pass" }).first();
    await expect(own).toContainText("30 of 30");
    await expect(own).toContainText("Extra screenshots use 3 minutes each.");
    await (await invite("Daniel")).made.getByRole("button", { name: "Done" }).click();
    await expect(pass.getByText("2 of 3 places used")).toBeVisible();
    await expect(pass.getByText("0 min used", { exact: true })).toHaveCount(2);
    await fits(page);
    await pass.getByRole("button", { name: "Change Amina" }).click();
    await shots(page, "share-owner");
    await pass.getByRole("button", { name: "One hour more" }).click();
    await pass.getByRole("button", { name: "Save" }).click();
    await expect(pass.getByText("11 h left")).toBeVisible();
    await pass.getByRole("button", { name: "Change Amina" }).click();
    await pass.getByRole("button", { name: "Stop sharing" }).click();
    await expect(pass.getByText("11 h come back to you.")).toBeVisible();
    await pass.getByRole("button", { name: "Yes, stop sharing" }).click();
    await expect(pass.getByText("1 of 3 places used")).toBeVisible();
    await expect(page.locator("a.hours")).toContainText("34 h left");
    await friend.goto("/plan");
    await expect(friend.getByRole("heading", { name: "You are on the free plan" })).toBeVisible();
  } finally {
    await sell(false);
    await theirs.close();
  }
});

test("without a pass, videos are three minutes with one download, and a longer one names its pass", async ({
  page,
  request,
}) => {
  const sell = async (on: boolean) => {
    const now = await (await request.get(settings, { headers: headers() })).json();
    now.settings.features.passes = on;
    expect((await request.put(settings, { headers: headers(), data: now })).status()).toBe(200);
  };
  await page.goto("/sign-in");
  // Its one free download is used here, so each run needs a person of its own.
  await signIn(page, `friend${test.info().repeatEachIndex}-${test.info().retry}@example.com`);
  await expect(page).toHaveURL(/\/home/);
  await sell(true);
  try {
    await page.goto("/record");
    const use = page.getByRole("region", { name: "Your video plan" });
    await expect(use).toContainText("3 minutes");
    await expect(use).toContainText("1 of 1");
    await expect(use).toContainText("0 MB of 100 MB");
    const lengths = page.getByRole("radiogroup", { name: "Longest it can be" });
    await lengths.getByRole("radio", { name: "3 min", exact: true }).click();
    await expect(lengths.getByRole("radio", { name: "3 min", exact: true })).toHaveAttribute("aria-checked", "true");
    // One that needs a pass says which, and changes nothing.
    await lengths.getByRole("radio", { name: "15 min" }).click();
    await expect(page.getByText("Videos of 15 min come with the Silver pass (7 days).")).toBeVisible();
    await expect(lengths.getByRole("radio", { name: "3 min", exact: true })).toHaveAttribute("aria-checked", "true");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/record-free.png`, fullPage: true });

    // Two videos on this device: the second has no download left.
    await page.getByLabel("Your script", { exact: true }).fill("Hello, I am Femi. Thank you for watching.");
    for (let i = 0; i < 2; i++) {
      await page.getByRole("button", { name: "Open the camera" }).click();
      const booth = page.getByRole("dialog", { name: "Recording" });
      await booth.getByRole("button", { name: "Start recording" }).click({ timeout: 30_000 });
      await expect(booth.getByText("Recording", { exact: true })).toBeVisible();
      await page.waitForTimeout(1500);
      await booth.getByRole("button", { name: "Finish" }).click();
      const card = page.locator("li.isnew");
      if (!i) {
        const [file] = await Promise.all([
          page.waitForEvent("download"),
          card.getByRole("button", { name: "Download" }).click(),
        ]);
        expect(file.suggestedFilename()).toMatch(/^my-video/);
        await expect(use).toContainText("0 of 1");
      } else {
        await expect(card.getByRole("link", { name: "Get more downloads" })).toHaveAttribute("href", "/plan");
        // The one that was counted can be downloaded again.
        await expect(
          page.getByRole("region", { name: "Saved on this device" }).getByRole("link", { name: "Download" }),
        ).toBeVisible();
      }
    }
  } finally {
    await sell(false);
  }
});

test("with video backgrounds off, people record with their own room and are offered no other", async ({
  page,
  request,
}) => {
  const backdrops = async (on: boolean) => {
    const now = await (await request.get(settings, { headers: headers() })).json();
    now.settings.features.backdrops = on;
    expect((await request.put(settings, { headers: headers(), data: now })).status()).toBe(200);
  };
  // A real account: the demo always shows everything.
  await page.goto("/sign-in");
  await signIn(page, "cara@example.com");
  await expect(page).toHaveURL(/\/home/);
  // As if one had been chosen on this device before.
  await page.evaluate(() => localStorage.setItem("recall-backdrop", "navy"));
  await backdrops(false);
  try {
    await page.goto("/record");
    await page.getByLabel("Your script", { exact: true }).fill("Hello, I am Tobi. Thank you for watching.");
    await page.getByRole("button", { name: "Open the camera" }).click();
    const booth = page.getByRole("dialog", { name: "Recording" });
    await expect(booth.getByRole("button", { name: "Start recording" })).toBeEnabled({ timeout: 30_000 });
    await expect(booth.getByRole("group", { name: "Background" })).toBeHidden();
    await expect(booth.locator("canvas")).toBeHidden();
  } finally {
    await backdrops(true);
  }
});

test("with screenshots off, the call has no button for them", async ({ page, request }) => {
  const set = async (on: boolean) => {
    const now = await (await request.get(settings, { headers: headers() })).json();
    now.settings.features.screenshots = on;
    expect((await request.put(settings, { headers: headers(), data: now })).status()).toBe(200);
  };
  await page.goto("/sign-in");
  await signIn(page, "cara@example.com");
  await expect(page).toHaveURL(/\/home/);
  await set(false);
  try {
    await page.goto("/live");
    await page.getByRole("button", { name: "Play the sample call" }).click();
    await expect(page.getByRole("button", { name: "Help me now" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Screenshot" })).toBeHidden();
  } finally {
    await set(true);
  }
});

test("a computer is invited to the desktop app, and finds every download with its steps", async ({ page, request }) => {
  const offered = async (on: boolean) => {
    const now = await (await request.get(settings, { headers: headers() })).json();
    now.settings.features.desktop = on;
    expect((await request.put(settings, { headers: headers(), data: now })).status()).toBe(200);
  };
  await offered(true);
  const invite = page.getByRole("complementary", { name: "Recall for your computer" });
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
  await invite.getByRole("link", { name: "See the app" }).click();
  await expect(page.getByRole("heading", { name: "Get the app" })).toBeVisible();
  await expect(invite).toBeHidden();
  const desktop = page.getByRole("region", { name: /Desktop app/ });
  await desktop.getByRole("button", { name: "Mac", exact: true }).click();
  await expect(desktop).toContainText("Not available on the App Store");
  await expect(desktop.getByRole("link", { name: "Mac with Apple chip" })).toHaveAttribute("href", /Mac-Apple\.dmg$/);
  await expect(desktop.getByRole("link", { name: "Mac with Intel chip" })).toHaveAttribute("href", /Mac-Intel\.dmg$/);
  await expect(desktop).toContainText("Open Anyway");
  await expect(desktop.getByRole("heading", { name: "Shortcuts on Mac" })).toBeVisible();
  await expect(desktop.locator("dl")).toContainText("Option");
  await expect(desktop.locator("dl")).toContainText("Minimize or open the cue card");
  await desktop.getByRole("button", { name: "Windows" }).click();
  await expect(desktop).toContainText("Not available on the Microsoft Store");
  await expect(desktop).not.toContainText("Not available on the App Store");
  await expect(desktop.getByRole("link", { name: "Download for Windows" })).toHaveAttribute("href", /Setup\.exe$/);
  await expect(desktop).toContainText("Run anyway");
  await expect(desktop.getByRole("heading", { name: "Shortcuts on Windows" })).toBeVisible();
  await expect(desktop.locator("dl")).toContainText("Alt");
  await expect(desktop.locator("dl")).not.toContainText("Option");
  await expect(page.getByText("extension")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add Recall to this phone" })).toBeHidden();
  await page
    .locator("#menu")
    .getByRole("button", { name: /^Get the app/ })
    .click();
  await expect(page).toHaveURL(/\/apps$/);
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}`).toBe(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/g-${width}.png`, fullPage: true });
  }
  // The steps stand beside the film where there is room for both, level with its top, and under it on a phone.
  const film = desktop.locator("video");
  const steps = desktop.locator(".waysteps");
  const both = async () => [(await film.boundingBox())!, (await steps.boundingBox())!] as const;
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const [f, s] = await both();
    expect(s.x, `${width}`).toBeGreaterThan(f.x + f.width);
    expect(Math.abs(s.y - f.y), `${width}`).toBeLessThan(2);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const [f, s] = await both();
  expect(s.y).toBeGreaterThan(f.y + f.height);
  await page.setViewportSize({ width: 1280, height: 900 });
  // Each computer has its own film of the install. It loads only when asked, and plays.
  for (const [name, file] of [
    ["Mac", "mac"],
    ["Windows", "windows"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    const film = page.locator(".watch video");
    await expect(film).toHaveAttribute("src", `/install/${file}.mp4`);
    expect((await request.get(`/install/${file}.jpg`)).ok()).toBe(true);
    expect(await film.evaluate((v: HTMLVideoElement) => v.readyState)).toBe(0);
    for (const width of [360, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const box = (await film.boundingBox())!;
      expect(Math.abs(box.width / box.height - 16 / 9), `${file} ${width}`).toBeLessThan(0.03);
      // The menu slides for a quarter of a second after a new width, so this is what the page settles on.
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), {
          message: `${file} ${width}`,
        })
        .toBe(0);
      if (process.env.SHOTS)
        await page.screenshot({ path: `${process.env.SHOTS}/v-${file}-${width}.png`, fullPage: true });
    }
    // The test browser may have no H.264, so there the file itself is checked.
    const plays = await film.evaluate(async (v: HTMLVideoElement) => {
      if (!v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"')) return "cannot";
      v.muted = true;
      await v.play();
      await new Promise((r) => v.addEventListener("timeupdate", r, { once: true }));
      v.pause();
      return "plays";
    });
    console.log(file, plays);
    const part = await request.get(`/install/${file}.mp4`, { headers: { range: "bytes=0-99" } });
    expect([part.status(), part.headers()["content-type"]]).toEqual([206, "video/mp4"]);
  }
  // Anyone sees the same page outside, drawn the same way: the public site's own styles once stretched its cards.
  const gap = () =>
    page
      .locator(".getway")
      .first()
      .evaluate((e) => getComputedStyle(e).rowGap);
  const inside = await gap();
  await page.goto("/get");
  expect(await gap()).toBe(inside);
  await page.goto("/apps");
  await offered(false);
  await page.reload();
  await expect(desktop).toHaveCount(0);
});

test("a pass is bought, received, kept as a receipt, and runs out", async ({ page, request }, info) => {
  // Each run buys as someone new.
  const buyer = `buyer${info.repeatEachIndex}.${info.retry}@example.com`;
  test.setTimeout(150_000);
  const now = async () => (await request.get(settings, { headers: headers() })).json();
  const before = (await now()).settings;
  const save = async (change: (s: typeof before) => void) => {
    const next = await now();
    change(next.settings);
    expect((await request.put(settings, { headers: headers(), data: next })).status()).toBe(200);
  };
  const paystack = (says: string) => request.post("http://localhost:3118/paystack", { data: { says } });
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // One practice in the smallest pass and none for free, so the end of it is quickly reached.
  await save((s) => {
    s.features.passes = true;
    s.freePractices = 0;
    s.passes[0].practices = 1;
  });
  try {
    await page.route("https://checkout.paystack.test/**", (r) =>
      r.fulfill({ status: 302, headers: { Location: new URL(r.request().url()).searchParams.get("back")! } }),
    );
    // In Nigeria prices start in naira, and anywhere else in dollars.
    await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "NG" });
    await enter(page, buyer);
    await page.goto("/plan");
    const buy = page.getByRole("region", { name: /^(Choose a pass|Add more time)$/ });
    await expect(buy.getByRole("button", { name: "Naira" })).toHaveAttribute("aria-pressed", "true");
    await expect(buy.getByRole("article", { name: "Silver pass (7 days)" })).toContainText("₦15,000");
    await page.setExtraHTTPHeaders({ "x-vercel-ip-country": "GB" });
    await page.reload();
    await expect(buy.getByRole("button", { name: "Dollars" })).toHaveAttribute("aria-pressed", "true");
    await expect(buy.locator(".price")).toHaveText(["$4", "$10", "$35"]);
    // What Paystack will take is on the ticket too.
    await expect(buy.getByText("You pay ₦55,000")).toBeVisible();
    await fits();
    await shots(page, "buy-dollars");
    await buy.getByRole("button", { name: "Naira" }).click();
    await expect(buy.locator(".price")).toHaveText(["₦5,000", "₦15,000", "₦55,000"]);
    await shots(page, "buy-naira");
    await buy.getByRole("button", { name: "Dollars" }).click();

    // Nothing to use yet.
    const practise = async () => {
      await page.goto("/practice");
      await page.getByLabel("Job title").fill("Product designer");
      await page.getByRole("button", { name: "Start the practice" }).click();
    };
    await practise();
    await expect(page.getByText("You have used your free practices.")).toBeVisible();

    // They come back without paying: no pass, and the payment says so.
    await paystack("abandoned");
    await page.getByRole("link", { name: "See passes" }).click();
    await buy.getByRole("button", { name: "Get Bronze" }).click();
    await expect(page.getByText("That payment was not completed")).toBeVisible();
    await expect(page.getByRole("heading", { name: "You are on the free plan" })).toBeVisible();
    await page.getByRole("link", { name: "See all payments" }).click();
    await expect(page.getByRole("heading", { name: "Payments", exact: true })).toBeVisible();
    await page.getByRole("link", { name: /Bronze pass/ }).click();
    await expect(page.getByRole("article", { name: "Payment" })).toContainText("Not completed");
    await shots(page, "payment-open");

    // Then the money arrives after all.
    await paystack("success");
    await page.getByRole("button", { name: "Check this payment" }).click();
    const receipt = page.getByRole("article", { name: "Receipt" });
    await expect(receipt).toContainText("₦5,000");
    await expect(receipt).toContainText(/RCL-\d{6}/);
    await expect(receipt).toContainText(buyer);
    await expect(receipt).toContainText("3 h of live help and 1 practice");
    await fits();
    await shots(page, "receipt");
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("navigation", { name: "Main" }).first()).toBeHidden();
    await expect(receipt.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
    await page.emulateMedia({ media: null });

    // The pass is there, gives its one practice, and then says it is used up.
    await page.goto("/plan");
    const pass = page.getByRole("region", { name: "Your pass" });
    await expect(pass).toContainText("3 h");
    await expect(pass).toContainText("1 of 1");
    await practise();
    await expect(page.getByLabel("Your answer")).toBeVisible();
    await page.goto("/plan");
    await expect(pass).toContainText("0 of 1");
    await practise();
    await expect(page.getByText("You have used the practices in your pass.")).toBeVisible();

    // Another one adds to it.
    await page.getByRole("link", { name: "See passes" }).click();
    await buy.getByRole("button", { name: "Get Silver" }).click();
    await expect(page.getByText("Payment received. Your Silver pass (7 days) has started.")).toBeVisible();
    await expect(pass).toContainText("8 of 9");
    await expect(pass).toContainText("13 h");
    await page.getByRole("link", { name: "See receipt" }).click();
    await expect(receipt).toContainText("₦15,000");

    await page.goto("/plan/payments");
    await expect(page.locator(".pays li")).toHaveCount(2);
    await fits();
    await expect(page.getByLabel("Sort", { exact: true })).toBeVisible();
    // On a tablet and a phone the two lists share a row, the same size.
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 820 });
      const [a, b] = await Promise.all(
        ["Status", "Sort"].map((n) => page.getByLabel(n, { exact: true }).boundingBox()),
      );
      expect([Math.round(a!.y), Math.round(a!.width)]).toEqual([Math.round(b!.y), Math.round(b!.width)]);
      await fits();
    }
    await page.setViewportSize({ width: 1280, height: 820 });
    await shots(page, "payments");
    await page.getByLabel("Search payments").fill("silver");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.locator(".pays li")).toHaveCount(1);
    await page.goto("/plan/payments?status=review");
    await expect(page.getByRole("heading", { name: "Nothing matches" })).toBeVisible();

    // Nobody else can open the receipt.
    const link = await (async () => {
      await page.goto("/plan/payments");
      return (await page.locator(".pays a").first().getAttribute("href"))!;
    })();
    await enter(page, "stranger2@example.com");
    await page.goto(link);
    await expect(page.getByText("₦15,000")).toBeHidden();
    await expect(page.getByRole("article")).toHaveCount(0);
  } finally {
    await paystack("success");
    await save((s) => Object.assign(s, before));
  }
});
