import { expect, type Page } from "@playwright/test";
import { test } from "./quiet";

test.use({ serviceWorkers: "allow" });

test("Recall can be installed", async ({ page, request }) => {
  await page.goto("/");
  // The tab keeps its own icon, and an iPhone gets one for the home screen.
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /icon\.svg/);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const app = (await (await request.get(href!)).json()) as {
    display: string;
    start_url: string;
    icons: { src: string }[];
  };
  expect(app).toMatchObject({ display: "standalone", start_url: "/home" });
  for (const { src } of app.icons) expect((await request.get(src)).headers()["content-type"]).toBe("image/png");
  const cdp = await page.context().newCDPSession(page);
  // Chrome's own list of what stops an install. Playwright's private windows are the one thing left.
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  expect(installabilityErrors.map((e) => e.errorId).filter((e) => e !== "in-incognito")).toEqual([]);
});

test("without a connection it says so, keeps nothing personal, and carries on after", async ({ page, context }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  // It builds a whole made-up history, which takes a while when other tests are doing the same.
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto("/memory");
  await context.setOffline(true);
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
  const kept = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys())
      for (const r of await (await caches.open(name)).keys()) out.push(new URL(r.url).pathname);
    return out;
  });
  expect(kept.sort()).toEqual([
    "/offline.html",
    "/opening/dark.svg",
    "/opening/light.svg",
    "/opening/sky-dark.svg",
    "/opening/sky-light.svg",
  ]);
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible();
});

const demo = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
};
/** What the browser says when a page can be installed. */
const offer = (page: Page) =>
  page.evaluate(() =>
    dispatchEvent(
      Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: () => Promise.resolve(void (document.title = "asked")),
      }),
    ),
  );
const card = (page: Page) => page.getByRole("complementary", { name: "Put Recall on your home screen" });
const PHONES = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1",
  android: "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36",
};
const onPhone = (page: Page) =>
  page.addInitScript((ua) => Object.defineProperty(navigator, "userAgent", { value: ua }), PHONES.android);

test("on a phone, the invitation comes on a first visit, respects a no, and is always there for someone who asks", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "phone", "a computer gets the desktop app instead");
  await onPhone(page);
  await page.goto("/");
  await offer(page);
  await expect(card(page)).toBeVisible();
  await demo(page);
  await offer(page);
  await expect(card(page)).toBeVisible();
  const box = (await card(page).boundingBox())!;
  const menu = page.getByRole("navigation", { name: "Main, phone" });
  if (await menu.isVisible()) expect(box.y + box.height).toBeLessThanOrEqual((await menu.boundingBox())!.y);
  // Not beside a recording.
  await page.goto("/record");
  await offer(page);
  await expect(card(page)).toBeHidden();
  await page.goto("/home");
  await offer(page);
  await card(page).getByRole("button", { name: "Not now" }).click();
  await page.goto("/account");
  await offer(page);
  await expect(card(page)).toBeHidden();
  await page.goto("/apps");
  await offer(page);
  await page.getByRole("main").getByRole("button", { name: "Add Recall to this phone" }).click();
  await card(page).getByRole("button", { name: "Get the app" }).click();
  await expect(page).toHaveTitle("asked");
  await expect(card(page)).toBeHidden();
});

test("the public page leaves out what an admin switched off", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Get the app" }).click();
  await expect(page.getByRole("heading", { name: "Get Recall where your calls are" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Phone" })).toBeVisible();
  await expect(page.getByRole("region", { name: /Desktop app/ })).toHaveCount(0);
});

for (const [phone, steps] of [
  ["iphone", "Add to Home Screen"],
  ["android", "Add to Home screen"],
] as const)
  test(`an ${phone} that has not been offered one tap gets the steps by itself`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      baseURL,
      userAgent: PHONES[phone],
      viewport: { width: 360, height: 780 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto("/");
    await expect(card(page)).toContainText(steps);
    const box = (await card(page).boundingBox())!;
    expect(box.x).toBe(360 - box.x - box.width);
    await context.close();
  });

test("a phone page fits its screen, and Live sits in the middle of the bar", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await demo(page);
  const bar = page.getByRole("navigation", { name: "Main, phone" });
  const live = (await bar.getByRole("link", { name: "Live" }).boundingBox())!;
  expect(Math.abs(live.x + live.width / 2 - 180)).toBeLessThan(1);
  await expect(bar.getByRole("link")).toHaveText(["Home", "Past calls", "Live", "CVs"]);
  for (const path of [
    "/home",
    "/live",
    "/past",
    "/practice",
    "/cues",
    "/memory",
    "/record",
    "/plan",
    "/account",
    "/apps",
  ]) {
    await page.goto(path);
    const over = await page.getByRole("main").evaluate(
      (main) =>
        [...main.querySelectorAll("*")].filter((e) => {
          const r = e.getBoundingClientRect();
          // The pattern on a ticket runs past its edge, and the ticket cuts it off.
          return r.width > 0 && r.right > innerWidth && !e.matches(".rose");
        }).length,
    );
    expect(over, path).toBe(0);
  }
});

const opening = (page: Page) => page.evaluate(() => document.documentElement.dataset.opening);
test.describe("opened from its icon", () => {
  test.beforeEach(({ page }) =>
    // How an iPhone says a page runs as an app.
    page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true })),
  );
  test("the scene shows once, goes by itself, and the device is counted once", async ({ page }) => {
    const told: string[] = [];
    page.on("request", (r) => r.url().endsWith("/api/app") && told.push(r.postData()!));
    // Heard by Recall, not only sent: until then it is right to try again on the next page.
    const heard = page.waitForResponse((r) => r.url().endsWith("/api/app") && r.ok());
    await page.goto("/sign-in", { waitUntil: "commit" });
    await page.waitForFunction(() => document.documentElement?.dataset.opening === "on");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement, "::before").backgroundImage)).toContain(
      "/opening/light.svg",
    );
    await expect.poll(() => opening(page)).toBeUndefined();
    await heard;
    expect(told).toHaveLength(1);
    expect(Object.keys(JSON.parse(told[0]!) as object).sort()).toEqual(["device", "id"]);
    await page.reload();
    expect(await opening(page)).toBeUndefined();
    await page.waitForLoadState("networkidle");
    expect(told).toHaveLength(1);
    // Someone who has the app is not invited to get it.
    await expect(card(page)).toBeHidden();
  });
  test("a tap ends it at once, and does not press what is behind it", async ({ page }) => {
    await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.documentElement.dataset.opening === "on");
    const link = (await page.getByRole("link", { name: "Dosinex Recall" }).first().boundingBox())!;
    await page.mouse.click(link.x + 5, link.y + 5);
    await expect.poll(() => opening(page), { timeout: 1000 }).toBeUndefined();
    await expect(page).toHaveURL(/sign-in/);
  });
});
test("nothing of it shows in a browser tab", async ({ page }) => {
  await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
  expect(await opening(page)).toBeUndefined();
});
