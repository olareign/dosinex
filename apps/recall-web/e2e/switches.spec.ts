import { signToken } from "@dosinex/recall/tokens";
import { type APIRequestContext, expect, type Page } from "@playwright/test";
import { signIn } from "./door";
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
  await page.getByRole("button", { name: "Sign out" }).click();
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
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Go to the call screen" }).click();
    await expect(page.getByText("Live calls need a pass.")).toBeVisible();
    await page.getByRole("link", { name: "See passes" }).click();
    await expect(page.getByRole("heading", { name: "You are on the free plan" })).toBeVisible();
    await page.getByText("30 days", { exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Pay ₦50,000" }).click();
    await expect(page.getByText("Payment received. Your 30-day pass has started.")).toBeVisible();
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
    let left = 1805;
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
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Go to the call screen" }).click();
    await page.getByRole("button", { name: "My call is on speaker" }).click();
    const ending = page.getByRole("timer");
    await expect(page.getByText(/Listening, 0:\d\d\. 30 min left/)).toBeVisible({ timeout: 25_000 });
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
    await page.getByRole("button", { name: "Try a sample call" }).click();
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
  await expect(page.getByRole("heading", { name: "Get the apps" })).toBeVisible();
  await expect(invite).toBeHidden();
  const desktop = page.getByRole("region", { name: /Desktop app/ });
  await expect(desktop).toContainText("Not published yet");
  await desktop.getByRole("button", { name: "Mac", exact: true }).click();
  await expect(desktop.getByRole("link", { name: "Mac with Apple chip" })).toHaveAttribute("href", /Mac-Apple\.dmg$/);
  await expect(desktop.getByRole("link", { name: "Mac with Intel chip" })).toHaveAttribute("href", /Mac-Intel\.dmg$/);
  await expect(desktop).toContainText("Open Anyway");
  await desktop.getByRole("button", { name: "Windows" }).click();
  await expect(desktop.getByRole("link", { name: "Download for Windows" })).toHaveAttribute("href", /Setup\.exe$/);
  await expect(desktop).toContainText("Run anyway");
  await expect(page.getByText("extension")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add Recall to this phone" })).toBeHidden();
  await page.getByRole("complementary", { name: "Menu" }).getByRole("button", { name: "Get the app" }).click();
  await expect(page).toHaveURL(/\/apps$/);
  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}`).toBe(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/g-${width}.png`, fullPage: true });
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
