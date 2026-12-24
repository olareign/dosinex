import { expect, test } from "@playwright/test";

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
  expect(kept).toEqual(["/offline.html"]);
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible();
});

test("the account page says how to install, and offers it when the browser does", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  // It builds a whole made-up history, which takes a while when other tests are doing the same.
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
  await page.goto("/account");
  const card = page.getByRole("region", { name: "Recall as an app" });
  await expect(card).toBeVisible();
  await page.evaluate(() => {
    const e = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: () => Promise.resolve(void (document.title = "asked")),
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    dispatchEvent(e);
  });
  await card.getByRole("button", { name: "Install Recall" }).click();
  await expect(page).toHaveTitle("asked");
  await expect(card.getByRole("button")).toBeHidden();
});
