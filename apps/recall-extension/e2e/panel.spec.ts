import { UNPACKED_EXTENSION_ID } from "@dosinex/recall/extension";
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, person, SidePanel, test, turnExtension, WEB } from "./browser";

const PAYOUTS = {
  title: "The night payouts ran twice",
  body: "The payout job restarted and some sellers were paid twice. I stopped the queue first. I found that a payout had no key of its own, and added one. It has not happened again.",
};
const LOGIN = {
  title: "One login for the seller app",
  body: "Moved the seller app to one login. I wrote the token service in Go. Sign-in complaints fell by 60%.",
};
const SITE = "http://localhost:3118/meeting"; // Any other site will do; this one is on this computer.
const OTHER = "http://127.0.0.1:3118/meeting";

test.beforeEach(() => turnExtension(true));
test.afterAll(() => turnExtension(false));

/** Presses Sign in in the panel, and answers on the Recall page that opens. */
async function connect(ext: Parameters<Parameters<typeof test>[2]>[0]["ext"], panel: SidePanel, answer = "Allow") {
  const opens = ext.context.waitForEvent("page");
  await panel.tap("Sign in");
  const approve = await opens;
  const dosinex = approve.getByRole("button", { name: "Continue with Dosinex" });
  await expect(dosinex.or(approve.getByRole("button", { name: "Allow" }))).toBeVisible();
  if (await dosinex.isVisible()) await dosinex.click();
  await approve.getByRole("button", { name: answer }).click();
}
async function shot(panel: SidePanel, name: string) {
  mkdirSync("test-results/shots", { recursive: true });
  const { data } = await panel.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(`test-results/shots/${name}.png`, Buffer.from(data, "base64"));
}

test("welcomes after installing, signs in on a Recall page, and shows cues only once notes are allowed", async ({
  ext,
}) => {
  await person("ada@example.com", [PAYOUTS, LOGIN]);
  expect(ext.id).toBe(UNPACKED_EXTENSION_ID);
  const welcome = () => ext.context.pages().find((p) => p.url().endsWith("/welcome.html"));
  await expect.poll(() => !!welcome()).toBe(true);
  await expect(welcome()!.getByText(/Press (Option|Alt)\+X on any page/)).toBeVisible();

  const page = await ext.context.newPage();
  await page.goto(SITE);
  const panel = await ext.openOn(page);
  await panel.sees("Your stories, one key away", "This panel is visible to others");
  await shot(panel, "signed-out");
  // Closing the window, or saying no, shares nothing and says so.
  await connect(ext, panel, "Not now");
  await panel.sees("You are not signed in. Nothing was shared.");
  await connect(ext, panel);

  await panel.sees("Does this interview allow notes or AI help?", "localhost");
  await panel.lacks(PAYOUTS.title);
  await shot(panel, "ask");
  await panel.tap("No, or I am not sure");
  await panel.sees("Cues are closed here");
  await panel.lacks(PAYOUTS.title);
  await panel.tap("Change my answer");
  await panel.tap("Yes, it allows them");
  await panel.sees(PAYOUTS.title, LOGIN.title, "Notes allowed on localhost");
  await shot(panel, "list");

  await panel.type("queue");
  await expect.poll(panel.text).not.toContain(LOGIN.title);
  await panel.type("zebra");
  await panel.sees("No story matches");
  await panel.tap("Show all stories");
  await panel.tap(PAYOUTS.title);
  await panel.sees("From your memory", "Read the whole story");
  expect(
    await panel.run<number>(`parseFloat(getComputedStyle(document.querySelector(".cues strong")).fontSize)`),
  ).toBeGreaterThanOrEqual(28);
  // Starts with the device's colours, whichever they are, and keeps the ones the person picks.
  const theme = () => panel.run<string>("document.documentElement.dataset.theme");
  if ((await theme()) === "dark") await panel.tap("Use light colours");
  await shot(panel, "cue-light");
  await panel.tap("Use dark colours");
  expect(await theme()).toBe("dark");
  await shot(panel, "cue-dark");
  await panel.tap("Use light colours");
  expect(await panel.run<boolean>("document.documentElement.scrollWidth <= innerWidth")).toBe(true);

  // Sharing closes the cues, in a panel opened again too, until the person says they have stopped.
  await panel.tap("Sharing my screen");
  await panel.sees("Your cues are closed");
  await panel.lacks(PAYOUTS.title, "From your memory");
  expect(await panel.run<string>("document.activeElement.tagName")).toBe("H1");
  await shot(panel, "covered");
  await panel.run("location.reload()").catch(() => undefined);
  await panel.sees("Your cues are closed");
  await panel.tap("I have stopped sharing");
  await panel.sees(PAYOUTS.title);

  // Another site is another question, and until Recall is opened there it cannot tell which site it is.
  await page.goto(OTHER);
  await panel.sees("Open Recall on this page");
  await panel.lacks(PAYOUTS.title);
  await ext.openOn(page);
  await panel.sees("Does this interview allow notes or AI help?", "127.0.0.1");
  await page.goto(SITE);
  await ext.openOn(page);
  await panel.sees(PAYOUTS.title);
});

test("says when it was disconnected in Recall, and signs out", async ({ ext }) => {
  const ada = await person("ada@example.com", [PAYOUTS, LOGIN]);
  const page = await ext.context.newPage();
  await page.goto(SITE);
  const panel = await ext.openOn(page);
  await connect(ext, panel);
  await panel.tap("Yes, it allows them");
  await panel.sees(PAYOUTS.title);

  await page.goto(`${WEB}/account`);
  const card = page.getByRole("region", { name: "Browser extension" });
  await expect(card.getByText(/on (Mac|Linux|Windows)/).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/shots/account-phone.png", fullPage: true });
  await card
    .getByRole("button", { name: /Disconnect/ })
    .first()
    .click();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.getByRole("dialog").getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Disconnected", { exact: true })).toBeVisible();
  await ada.disconnectAll();

  await page.goto(SITE);
  await ext.openOn(page);
  await panel.tap(PAYOUTS.title);
  await panel.sees("This browser is no longer connected to Recall. Sign in again.");
  await panel.lacks(PAYOUTS.title);
  expect(await ext.worker.evaluate(() => chrome.storage.local.get("link"))).toEqual({});

  await connect(ext, panel);
  await panel.sees(PAYOUTS.title);
  await panel.tap("Sign out");
  await panel.sees("You are signed out.");
  await panel.lacks(PAYOUTS.title);
});

test("keeps the cues on screen when the connection drops, and says so", async ({ ext }) => {
  await person("ada@example.com", [PAYOUTS, LOGIN]);
  const page = await ext.context.newPage();
  await page.goto(SITE);
  const panel = await ext.openOn(page);
  await connect(ext, panel);
  await panel.tap("Yes, it allows them");
  await panel.sees(PAYOUTS.title);

  const offline = (off: boolean) =>
    panel.send("Network.emulateNetworkConditions", {
      offline: off,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  await panel.send("Network.enable");
  await offline(true);
  await panel.tap(PAYOUTS.title);
  await panel.sees("You are offline. These are the cues from when you were last connected.", "From your memory");
  await panel.tap("All stories");
  await panel.type("login");
  await panel.sees(LOGIN.title);

  // Opened while offline there is nothing to show yet, and it recovers by itself.
  await panel.run("location.reload()").catch(() => undefined);
  await panel.sees("You are offline", "Try again");
  await offline(false);
  await panel.sees(PAYOUTS.title);
});

test("finishes signing in when the panel is closed half way", async ({ ext }) => {
  await person("ben@example.com");
  const page = await ext.context.newPage();
  await page.goto(SITE);
  const panel = await ext.openOn(page);
  const opens = ext.context.waitForEvent("page");
  await panel.tap("Sign in");
  const approve = await opens;
  await expect(approve.getByRole("button", { name: "Continue with Dosinex" })).toBeVisible();
  await panel.run("window.close()").catch(() => undefined);
  await expect.poll(ext.isOpen).toBe(false);
  await approve.getByRole("button", { name: "Continue with Dosinex" }).click();
  await expect(approve.getByRole("button", { name: "Allow" })).toBeVisible();
  await approve.screenshot({ path: "test-results/shots/approve.png" });
  await approve.getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => ext.worker.evaluate(async () => !!(await chrome.storage.local.get("link")).link)).toBe(true);

  const again = await ext.openOn(page);
  await again.tap("Yes, it allows them");
  // Ben has saved nothing, and sees none of Ada's stories.
  await again.sees("No cues yet");
  await again.lacks(PAYOUTS.title);
  await shot(again, "empty");
});

test("shows the demo its own cues, and closes when the owner switches the extension off", async ({ ext }) => {
  const page = await ext.context.newPage();
  await page.goto(`${WEB}/sign-in`);
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page.getByRole("heading", { name: "You are doing well, Tobi" })).toBeVisible({ timeout: 30_000 });
  await page.goto(SITE);
  const panel = await ext.openOn(page);
  await connect(ext, panel);
  await panel.tap("Yes, it allows them");
  await panel.sees("Demo");
  await expect.poll(() => panel.run<number>(`document.querySelectorAll(".list button").length`)).toBeGreaterThan(0);

  await turnExtension(false);
  await panel.run(`document.querySelector(".list button").click()`);
  await panel.sees("Switched off for now", "The browser extension is switched off for now.");
  await page.goto(`${WEB}/account`);
  await expect(page.getByText("The extension is switched off for now")).toBeVisible();
  await page.goto(`${WEB}/connect-extension?extension=${ext.id}&challenge=${"c".repeat(43)}&state=${"s".repeat(43)}`);
  await expect(page.getByText("The browser extension is switched off for now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Allow" })).toBeHidden();
  await page.goto(`${WEB}/connect-extension`);
  await expect(page.getByText("Open this page from the extension.")).toBeVisible();
});

test("asks each time on a page that is not a website", async ({ ext }) => {
  await person("ada@example.com", [PAYOUTS, LOGIN]);
  const page = await ext.context.newPage();
  await page.goto("chrome://version/");
  const panel = await ext.openOn(page);
  await connect(ext, panel);
  await panel.sees("Your interview may be in another app.");
  await panel.tap("Yes, it allows them");
  await panel.sees(PAYOUTS.title);
  await panel.run("location.reload()").catch(() => undefined);
  await panel.sees("Your interview may be in another app.");
  // A Yes there says nothing about a website opened next in the same tab.
  await panel.tap("Yes, it allows them");
  await panel.sees(PAYOUTS.title);
  await page.goto(SITE);
  await panel.sees("Open Recall on this page");
  await panel.lacks(PAYOUTS.title);
});

test.describe("when another extension already uses Alt+X", () => {
  test.use({ first: ["taken"] });
  test("tells the person, and how to choose other keys", async ({ ext }) => {
    const welcome = () => ext.context.pages().find((p) => p.url().endsWith("/welcome.html"));
    await expect.poll(() => !!welcome()).toBe(true);
    await expect(welcome()!.getByText(/\+X is already used by something else/)).toBeVisible();
    await welcome()!.screenshot({ path: "test-results/shots/welcome-taken.png", fullPage: true });
    const opens = ext.context.waitForEvent("page");
    await welcome()!.getByRole("button", { name: "Choose a shortcut" }).click();
    expect((await opens).url()).toContain("chrome://extensions/shortcuts");

    const page = await ext.context.newPage();
    await page.goto(SITE);
    await (await ext.openOn(page)).sees("No keys open Recall yet.", "Choose a shortcut");
  });
});
