import { expect, type Page, test } from "@playwright/test";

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
const card = (page: Page) => page.getByRole("complementary", { name: "Keep Recall one tap away" });

test("the invitation waits, respects a no, and is always there for someone who asks", async ({ page }) => {
  await demo(page);
  await offer(page);
  // A first visit is left alone.
  await expect(card(page)).toBeHidden();
  await page.evaluate(() => localStorage.setItem("app-visits", "2"));
  await page.goto("/home");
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
  await page.getByRole("main").getByRole("button", { name: "Get the app" }).click();
  await card(page).getByRole("button", { name: "Get the app" }).click();
  await expect(page).toHaveTitle("asked");
  await expect(card(page)).toBeHidden();
});

test("a browser that cannot install says how to do it by hand", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("button", { name: "Get the app" }).click();
  await expect(card(page)).toContainText(/In Chrome or Edge/);
  await card(page).getByRole("button", { name: "Got it" }).click();
  await expect(card(page)).toBeHidden();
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
    await page.goto("/sign-in", { waitUntil: "commit" });
    await page.waitForFunction(() => document.documentElement?.dataset.opening === "on");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement, "::before").backgroundImage)).toContain(
      "/opening/light.svg",
    );
    await expect.poll(() => opening(page)).toBeUndefined();
    await expect.poll(() => told.length).toBe(1);
    expect(Object.keys(JSON.parse(told[0]!) as object).sort()).toEqual(["device", "id"]);
    await page.reload();
    expect(await opening(page)).toBeUndefined();
    await page.waitForLoadState("networkidle");
    expect(told).toHaveLength(1);
    // Someone who has the app is not told to get it.
    await expect(page.getByRole("button", { name: "Get the app" })).toHaveCount(0);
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
