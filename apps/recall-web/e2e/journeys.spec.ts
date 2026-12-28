import { expect, type Page } from "@playwright/test";
import { test } from "./quiet";

const ANSWER =
  "One night our payout job restarted and some sellers were paid twice. I stopped the queue first. Then I added a key to every payout. It has not happened again, and I learned to test restarts on purpose.";
const demo = async (page: Page) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try the demo" }).click();
  // It builds a whole made-up history, which takes a while when other tests are doing the same.
  await expect(page.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
};
/** Nothing sticks out sideways, whatever the screen. */
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const typeAnswer = async (page: Page, text: string) => {
  await page.getByRole("button", { name: "Type instead" }).click();
  await page.getByLabel("Your answer", { exact: true }).last().fill(text);
  await page.getByRole("button", { name: "Get feedback" }).click();
};

test("the demo opens in one tap, and every page fits and works in both colours", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await demo(page);
  for (const colour of ["light", "dark"]) {
    await page.evaluate((c) => localStorage.setItem("recall-theme", c), colour);
    for (const [path, title] of [
      ["/home", "Welcome back, Tobi"],
      ["/practice", "Practice"],
      ["/live", "Start a call"],
      ["/past", "Past calls"],
      ["/cues", "Cues"],
      ["/memory", "My memory"],
      ["/memory/add", "Add your history"],
      ["/memory/cv", "CVs"],
      ["/plan", "My pass"],
      ["/account", "Account"],
    ] as const) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", colour);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await fits(page);
    }
  }
  expect(errors).toEqual([]);
});

test("a question outside their memory keeps its tag and comes with an answer to say", async ({ page }, info) => {
  await demo(page);
  await page.goto("/practice");
  await page.getByLabel("Job title").fill("Backend engineer");
  await page.getByRole("radio", { name: "8", exact: true }).click();
  await page.getByRole("button", { name: "Start the practice" }).click();
  // The buttons sit in a small bar inside the panel. Styles meant for Home once stretched it into a white blob.
  await expect(page.getByText("Question 1 of 8")).toBeVisible();
  const bar = () =>
    page.locator(".dock").evaluate((el) => {
      const a = el.getBoundingClientRect();
      const b = el.parentElement!.getBoundingClientRect();
      const centred = Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)) < 2;
      return { small: a.height < 70 && a.width < 240, centred, inside: a.top > b.top && a.bottom < b.bottom };
    });
  await expect.poll(bar).toEqual({ small: true, centred: true, inside: true });
  await page.getByRole("tab", { name: "My notes" }).click();
  const tag = page.getByText("Not in your memory or CV");
  await expect(page.getByRole("heading", { level: 3 }).first()).toBeVisible();
  while (!(await tag.isVisible())) {
    const at = page.getByText(/^Question \d of/);
    const before = await at.textContent();
    await page.getByRole("button", { name: "Skip this one" }).click();
    await expect(at).not.toHaveText(before!);
    const notes = page.getByRole("tab", { name: "My notes" });
    if ((await notes.getAttribute("aria-selected")) !== "true") await notes.click();
  }
  const card = page.locator(".sideby");
  await expect(card.getByText("One way to say it")).toBeVisible();
  expect((await card.locator(".better p").last().textContent())!.length).toBeGreaterThan(80);
  await expect(card).not.toContainText(/Say honestly|have not done|new to me/);
  const points = card.locator("ul.bullets");
  await expect(points.locator("li")).not.toHaveCount(0);
  expect(await points.evaluate((el) => getComputedStyle(el).listStyleType)).toBe("disc");
  for (const colour of ["light", "dark"]) {
    await page.evaluate((c) => (document.documentElement.dataset.theme = c), colour);
    await fits(page);
    await page.screenshot({ path: info.outputPath(`outside-${colour}.png`), fullPage: true });
  }
});
test("a practice from the job to saved cues", async ({ page }) => {
  await demo(page);
  await page.goto("/practice");
  await page.getByRole("button", { name: "Start the practice" }).click();
  await expect(page.getByText("Type the job title")).toBeVisible();
  await page.getByLabel("Job title").fill("Backend engineer");
  await page.getByRole("radio", { name: "3", exact: true }).click();
  await page.getByRole("radio", { name: "My stories" }).click();
  await page.getByRole("button", { name: "Start the practice" }).click();
  await expect(page.getByText("Question 1 of 3")).toBeVisible();

  await typeAnswer(page, "Too short");
  await expect(page.getByText("Say or type a little more")).toBeVisible();
  await page.getByLabel("Your answer", { exact: true }).last().fill(ANSWER);
  await page.getByRole("button", { name: "Get feedback" }).click();
  await expect(page.getByText("You covered 4 of 4")).toBeVisible();
  await expect(page.locator("mark").first()).toBeVisible();
  await fits(page);

  await page.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByRole("link", { name: "Saved. Open cues" })).toBeVisible();
  // It is all still there after a reload.
  await page.reload();
  await expect(page.getByText(/Question 2 of/)).toBeVisible();
  await page.getByRole("button", { name: "Finish here" }).click();
  await expect(page.getByRole("heading", { name: "Practice finished" })).toBeVisible();
  await expect(page.getByText("Covered 4 of 4. Saved")).toBeVisible();

  await page.goto("/cues?search=added+a+key+to+every+payout");
  await expect(page.locator(".cue").first()).toBeVisible();
  await page.locator(".cue").nth(1).click();
  await expect(page.locator(".cue").nth(1)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Edit cues" }).click();
  await page.getByLabel("Few words").first().fill("Paid twice at night");
  await page.getByRole("button", { name: "Save cues" }).click();
  await expect(page.locator(".cue").first()).toContainText("Paid twice at night");
});

test("history is sorted, and only what is kept is used", async ({ page }) => {
  await demo(page);
  await page.goto("/memory/add");
  await page.getByRole("button", { name: "Sort my history" }).click();
  await expect(page.getByText("This is too short to use")).toBeVisible();
  await page
    .getByLabel("What you copied")
    .fill(
      "## 4. Decisions and problems\n### The warehouse label printer kept failing\nThe label printer failed every Monday. I found the paper size was wrong and fixed the setting. It has worked since.\nSource: I told you\n",
    );
  await page.getByRole("button", { name: "Sort my history" }).click();
  const item = page.getByRole("article", { name: "The warehouse label printer kept failing" });
  await expect(item).toBeVisible({ timeout: 20_000 });
  await item.getByRole("button", { name: "Keep", exact: true }).click();
  await expect(item).toBeHidden();
  await page.goto("/memory?state=kept&search=label+printer");
  await item.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Title").fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Add a title")).toBeVisible();
  await page.getByLabel("Title").fill("The label printer that hated Mondays");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.goto("/memory?state=kept&search=hated+Mondays");
  await page.getByRole("button", { name: "Make cues" }).click();
  await expect(page.getByRole("heading", { name: "The label printer that hated Mondays" })).toBeVisible();
});

test("a file with nothing usable is refused in plain words, and a good one is read", async ({ page }) => {
  await demo(page);
  await page.goto("/memory/add");
  const photo = { name: "photo.png", mimeType: "image/png", buffer: Buffer.from("not a cv") };
  // Choosing a file does nothing until the page has woken up, so choose until it answers.
  await expect(async () => {
    await page.getByLabel("CV file").setInputFiles(photo);
    await expect(page.locator(".err")).toBeVisible({ timeout: 2000 });
  }).toPass();
  await page.getByLabel("CV file").setInputFiles({
    name: "cv.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Experience\nTest lead, Brightmoor, 2019 to 2022\nLed the testing of a booking app used by 90 clinics.\n\nSkills\nPlaywright, SQL\n".repeat(
        2,
      ),
    ),
  });
  await expect(page).toHaveURL(/\/memory\?state=waiting/);
});

test("deleting asks first, and cancelling changes nothing", async ({ page }) => {
  await demo(page);
  await page.goto("/memory?state=all");
  const all = page.getByRole("link", { name: /^All \(/ });
  const before = await all.textContent();
  await page.getByRole("button", { name: "Delete all my memory" }).click();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(all).toHaveText(before!);
  await page.getByRole("button", { name: "Delete all my memory" }).click();
  await page.getByRole("button", { name: "Delete it all" }).click();
  await expect(all).toHaveText("All (0)");
  await page.getByRole("button", { name: "Start again" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start again" }).click();
  await expect(all).toHaveText(before!);
});

test("signed-out people meet the front door, and unknown pages say so", async ({ page }) => {
  await page.goto("/memory");
  await expect(page.getByText("You are signed out")).toBeVisible();
  expect((await page.goto("/nothing-here"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await demo(page);
  await page.goto("/practice/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  // Nobody can be handed a session through an address.
  await page.context().clearCookies();
  await page.goto("/auth/callback?token=made-up");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("the demo button is the same button before and after the page has finished loading", async ({ page }) => {
  // Kept from the very first moment it exists. It used to be swapped for a twin, and a tap in between was lost.
  await page.addInitScript(() => {
    const look = () => {
      const w = window as unknown as { first?: Element };
      w.first ??= document.querySelector(".explore button") ?? undefined;
      if (!w.first) requestAnimationFrame(look);
    };
    look();
  });
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => (window as unknown as { first: Element }).first.isConnected)).toBe(true);
});

test("every page uses the whole width, and the way to the app, the account and out is in the menu", async ({
  page,
  isMobile,
}) => {
  test.skip(!!isMobile, "For a wide screen");
  await demo(page);
  // The frame is the same on every page, so each one is seen at one of the widths.
  const seen = {
    1280: ["/home", "/cues", "/plan"],
    1600: ["/live", "/memory", "/account"],
    2200: ["/practice", "/memory/add", "/apps"],
  };
  for (const [width, paths] of Object.entries(seen)) {
    await page.setViewportSize({ width: Number(width), height: 860 });
    for (const path of paths) {
      await page.goto(path);
      await expect(page.locator("main h1")).toBeVisible();
      const gap = await page.evaluate(() => {
        const main = document.querySelector("main")!.getBoundingClientRect();
        const inner = document.querySelector("main .inner")!.getBoundingClientRect();
        return [inner.left - main.left, main.right - inner.right];
      });
      expect(gap, `${path} ${width}`).toEqual([32, 32]);
      await fits(page);
    }
  }
  const menu = page.locator("#menu");
  await expect(menu.getByRole("link", { name: /Account$/ })).toBeInViewport({ ratio: 1 });
  await expect(menu.getByRole("group", { name: "Your pass" }).getByRole("link")).toHaveText(["My pass", "Payments"]);
  await expect(menu.getByRole("button", { name: "Sign out" })).toBeInViewport({ ratio: 1 });
  await menu.getByRole("button", { name: /^Get the app/ }).click();
  await expect(page).toHaveURL(/\/apps$/);
});
test("the top bar fits beside the open menu on a tablet", async ({ page }) => {
  await demo(page);
  await page.evaluate(() => localStorage.setItem("recall-menu", "full"));
  for (const width of [700, 768, 900, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    await page.evaluate(() => (document.documentElement.dataset.menu = "full"));
    await fits(page);
  }
});
test("the menu folds away, comes back, and marks where you are", async ({ page }) => {
  await demo(page);
  const wide = page.viewportSize()!.width >= 1100;
  const menu = page.getByRole("complementary", { name: "Menu" });
  if (wide) {
    await page.getByRole("button", { name: "Make the menu smaller" }).click();
    await page.reload();
    // The choice is remembered, and the icons still say where they go.
    await expect(page.locator("html")).toHaveAttribute("data-menu", "small");
    await expect(menu.getByRole("link", { name: "Dosinex Recall" })).toBeVisible();
    await menu.getByRole("link", { name: "My stories" }).click();
    await expect(menu.getByRole("link", { name: "My stories" })).toHaveAttribute("aria-current", "page");
    await expect(menu.locator("[aria-current=page]")).toHaveCount(1);
    await page.getByRole("button", { name: "Open the menu" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-menu", "full");
  } else {
    await expect(menu).toBeHidden();
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("button", { name: "Make the menu smaller" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await page.getByRole("button", { name: "More" }).click();
    await menu.getByRole("link", { name: "CVs" }).click();
    await expect(page.getByRole("heading", { name: "CVs", level: 1 })).toBeVisible();
    await expect(menu).toBeHidden();
  }
});

test("home shows progress, and a point on the line opens its practice", async ({ page }) => {
  await demo(page);
  await page.goto("/practice");
  await expect(page.getByRole("region", { name: "Stories ready to tell" })).toContainText("2 of 3");
  await expect(page.getByRole("region", { name: "What your answers cover" })).toContainText("What you learned");
  await page.getByRole("link", { name: "Backend engineer: 1 of 4" }).click();
  await expect(page).toHaveURL(/\/practice\//);
});
