import { _electron as electron, type ElectronApplication, expect, type Page, test as base } from "@playwright/test";
import { signToken } from "@dosinex/recall/tokens";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { person } from "../../recall-extension/e2e/browser";

/*
 * The app as it is now: after the permissions and signing in, the cue card is the only thing on the screen. It starts
 * a call with Start, listens through a hidden page, and shows the call details, the pass and past calls below itself.
 */
const WEB = "http://localhost:3110";
const SETTINGS = "http://localhost:3117/v1/admin/settings";
const STORY = {
  title: "Moved payouts to a queue",
  body: "Payouts failed every day at Harbour Pay. I moved them to a queue with retries. Failures stopped within a week.",
};
const LINUX = process.platform === "linux";

async function turnDesktop(on: boolean) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) })}`,
  };
  const now = (await (await fetch(SETTINGS, { headers })).json()) as { settings: { features: Record<string, boolean> } };
  now.settings.features.desktop = on;
  expect((await fetch(SETTINGS, { method: "PUT", headers, body: JSON.stringify(now) })).status).toBe(200);
}

const args = (data: string) => [
  "-r",
  "./e2e/listen.cjs",
  ".e2e-dist/main.cjs",
  `--user-data-dir=${data}`,
  "--use-fake-device-for-media-stream",
  "--mute-audio",
  ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
];
async function launch(data: string): Promise<ElectronApplication> {
  const app = await electron.launch({ args: args(data) });
  await app.evaluate(({ systemPreferences, dialog, shell }) => {
    systemPreferences.askForMediaAccess = () => Promise.resolve(true);
    dialog.showMessageBoxSync = () => 1;
    const g = globalThis as unknown as { opened: string[] };
    g.opened = [];
    shell.openExternal = (url) => Promise.resolve(void g.opened.push(url));
  });
  // Stands in for the computer's sound, which a test may not listen to.
  await app.context().addInitScript(() => {
    localStorage.setItem("recall-consent", "25 December 2026|no");
    if ("speechSynthesis" in globalThis) speechSynthesis.speak = () => undefined;
    MediaDevices.prototype.getDisplayMedia = () => {
      const sound = new AudioContext();
      const out = sound.createMediaStreamDestination();
      const tone = sound.createOscillator();
      tone.connect(out);
      tone.start();
      const canvas = document.createElement("canvas");
      canvas.getContext("2d")!.fillRect(0, 0, 10, 10);
      return Promise.resolve(new MediaStream([...out.stream.getTracks(), ...canvas.captureStream(3).getTracks()]));
    };
  });
  return app;
}
type Desk = { app: ElectronApplication; card: Page; data: string };
/** Signed in with a cookie, which the sign-in form would stop after a few tries across a whole suite. */
const test = base.extend<{ desk: Desk }>({
  desk: async ({}, use) => {
    const data = mkdtempSync(join(tmpdir(), "recall-desktop-"));
    writeFileSync(join(data, "card.json"), JSON.stringify({ ready: true }));
    const { token } = await person("hana@example.com", [STORY]);
    const first = await launch(data);
    await first.firstWindow();
    await first.evaluate(async ({ session }, value) => {
      await session.defaultSession.cookies.set({ url: "http://localhost:3110", name: "recall_session", value, httpOnly: true, expirationDate: Date.now() / 1000 + 86_400 });
      await session.defaultSession.cookies.flushStore();
    }, token);
    await first.close();
    const app = await launch(data);
    const find = () => app.windows().find((w) => w.url().endsWith("card.html"));
    await expect.poll(() => !!find(), { timeout: 20_000 }).toBe(true);
    await use({ app, card: find()!, data });
    await app.close();
    rmSync(data, { recursive: true, force: true });
  },
});
/** The windows a person can see, by title. */
const shown = ({ app }: Desk) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.isVisible()).map((w) => w.getTitle()));

test.beforeEach(async () => {
  await turnDesktop(true);
});

test("after sign-in the cue card opens straight away, with nothing behind it", async ({ desk }) => {
  const { card } = desk;
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await expect(card.locator("button.start")).toBeVisible();
  await expect.poll(() => shown(desk)).toEqual(["Recall answers"]);
  await card.screenshot({ path: "test-results/shots/ready.png" });
});

test("Start listens on the card, End says the call ended, and how it went opens below the card", async ({ desk }) => {
  const { card } = desk;
  await card.locator("button.start").click();
  await expect(card.getByText(/Listening to the call|Recall is listening/).first()).toBeVisible({ timeout: 30_000 });
  // The page that listens stays hidden: the card is still the only window.
  await expect.poll(() => shown(desk)).toEqual(expect.arrayContaining(["Recall answers"]));
  expect((await shown(desk)).filter((t) => t !== "Recall answers" && t !== "AI notes on")).toEqual([]);
  await card.screenshot({ path: "test-results/shots/listening.png" });
  await card.getByRole("button", { name: "End call (Alt X)" }).click();
  await card.getByRole("button", { name: "End call", exact: true }).click();
  await expect(card.getByRole("heading", { name: "Call ended" })).toBeVisible({ timeout: 30_000 });
  await card.screenshot({ path: "test-results/shots/ended.png" });
  await card.getByRole("button", { name: "See how it went" }).click();
  await expect(card.getByText("Past calls", { exact: true }).first()).toBeVisible();
  await expect(card.getByRole("tab", { name: "How it went" })).toBeVisible();
  await card.screenshot({ path: "test-results/shots/past.png" });
});

test("call details saved on the card go into the call, and a call can be deleted", async ({ desk }) => {
  const { card } = desk;
  await card.getByRole("button", { name: "General" }).click();
  await expect(card.getByText("Before your meeting")).toBeVisible();
  await card.getByRole("tab", { name: "Target job & role" }).click();
  await card.getByLabel("Role").fill("Platform engineer");
  await card.getByLabel("Company").fill("Harbour Pay");
  // Cancel puts back what was saved.
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await card.getByRole("button", { name: "General" }).click();
  await card.getByRole("tab", { name: "Target job & role" }).click();
  await expect(card.getByLabel("Company")).toHaveValue("");
  await card.getByLabel("Role").fill("Platform engineer");
  await card.getByLabel("Company").fill("Harbour Pay");
  await card.screenshot({ path: "test-results/shots/details.png" });
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByRole("heading", { name: "Ready for Harbour Pay" })).toBeVisible();
  await expect(card.getByText(/Details saved\. Platform engineer/)).toBeVisible();
  await card.locator("button.start").click();
  await expect(card.getByText(/Listening to the call|Recall is listening/).first()).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "End call (Alt X)" }).click();
  await card.getByRole("button", { name: "End call", exact: true }).click();
  await card.getByRole("button", { name: "See how it went" }).click();
  await expect(card.getByRole("heading", { name: "Platform engineer, Harbour Pay" })).toBeVisible();
  // A new call keeps the role, never the company.
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeHidden();
  await card.getByRole("button", { name: "Delete this call" }).click();
  await card.getByRole("button", { name: "Delete call" }).click();
  await expect(card.getByRole("heading", { name: "Platform engineer, Harbour Pay" })).toBeHidden();
});

test("the pass page opens in the browser, never in the app", async ({ desk }) => {
  const { card, app } = desk;
  const chip = card.locator("button.pass");
  test.skip(!(await chip.isVisible()), "This test person's time is not counted, so there is no pass bar");
  await chip.click();
  await card.getByRole("button", { name: /Buy more pass|Buy a pass/ }).click();
  await card.getByRole("button", { name: "Open the pass page" }).click();
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened)).toEqual([`${WEB}/plan`]);
  expect(await shown(desk)).toEqual(["Recall answers"]);
});

test("the first time on a Mac, both permissions are asked for on one page before anything else", async () => {
  test.skip(process.platform !== "darwin", "Only a Mac asks");
  const data = mkdtempSync(join(tmpdir(), "recall-desktop-"));
  const args = [
    "-r",
    "./e2e/listen.cjs",
    ".e2e-dist/main.cjs",
    `--user-data-dir=${data}`,
    ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
  ];
  const app = await electron.launch({ args, env: { ...process.env, RECALL_FIRST: "1" } as Record<string, string> });
  await app.evaluate(({ systemPreferences, shell, desktopCapturer }) => {
    const g = globalThis as unknown as { did: string[] };
    g.did = [];
    systemPreferences.askForMediaAccess = (what) => Promise.resolve(!!g.did.push(what));
    desktopCapturer.getSources = () => Promise.resolve([]);
    shell.openExternal = (url) => Promise.resolve(void g.did.push(url));
  });
  const page = await app.firstWindow();
  await expect(page.getByRole("heading", { name: "Let Recall hear your calls" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.screenshot({ path: "test-results/shots/setup.png" });
  await page.getByRole("button", { name: "Allow" }).click();
  await page.getByRole("button", { name: "Open Settings" }).click();
  await expect(page.getByRole("button", { name: "Open Recall again" })).toBeVisible();
  expect(await app.evaluate(() => (globalThis as unknown as { did: string[] }).did)).toEqual([
    "microphone",
    expect.stringContaining("Privacy_ScreenCapture"),
  ]);
  // The switches are pressed in the computer's settings, and the page sees it by itself.
  await app.evaluate(() => void ((globalThis as { allowed?: string }).allowed = "granted"));
  for (const n of [0, 1]) await expect(page.getByText("Allowed").nth(n)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeEnabled();
  await page.screenshot({ path: "test-results/shots/setup-done.png" });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .map((w) => w.webContents.getURL())
          .filter((u) => !u.endsWith("welcome.html")),
      ),
    )
    .toEqual([]);
  // Nobody is signed in, so step 2 of the same window asks them to.
  await expect(page.getByRole("heading", { name: "Sign in to Recall" })).toBeVisible();
  await app.close();
  // Asked once, even if they did not finish.
  const again = await electron.launch({ args, env: { ...process.env, RECALL_FIRST: "1" } as Record<string, string> });
  await expect((await again.firstWindow()).getByRole("heading", { name: "Let Recall hear your calls" })).toBeHidden();
  await again.close();
  rmSync(data, { recursive: true, force: true });
});

test("the first time on Windows, one page says what Recall hears and sends them to the right switch", async () => {
  test.skip(LINUX, "Pretending to be Windows needs a Mac or Windows to pretend on");
  const data = mkdtempSync(join(tmpdir(), "recall-desktop-"));
  const env = { ...process.env, RECALL_WINDOWS: "1" } as Record<string, string>;
  const args = [
    "-r",
    "./e2e/listen.cjs",
    ".e2e-dist/main.cjs",
    `--user-data-dir=${data}`,
    ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
  ];
  const app = await electron.launch({ args, env });
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { did: string[]; allowed?: string };
    g.did = [];
    g.allowed = "denied";
    shell.openExternal = (url) => Promise.resolve(void g.did.push(url));
  });
  const page = await app.firstWindow();
  await expect(page.getByRole("heading", { name: "Let Recall hear your calls" })).toBeVisible();
  await expect(page.getByText("Nothing to turn on.")).toBeVisible();
  await expect(page.getByText("Let desktop apps access your microphone")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/setup-windows.png" });
  await page.getByRole("button", { name: "Open Settings" }).click();
  expect(await app.evaluate(() => (globalThis as unknown as { did: string[] }).did)).toEqual([
    "ms-settings:privacy-microphone",
  ]);
  await app.evaluate(() => void ((globalThis as { allowed?: string }).allowed = "granted"));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect
    .poll(async () =>
      (
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.webContents.getURL()))
      ).filter((u) => !u.endsWith("welcome.html")),
    )
    .toEqual([]);
  // Nobody is signed in, so step 2 of the same window asks them to.
  await expect(page.getByRole("heading", { name: "Sign in to Recall" })).toBeVisible();
  await app.close();
  const again = await electron.launch({ args, env });
  await expect((await again.firstWindow()).getByRole("heading", { name: "Let Recall hear your calls" })).toBeHidden();
  await again.close();
  rmSync(data, { recursive: true, force: true });
});

