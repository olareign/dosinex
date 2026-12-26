import {
  _electron as electron,
  type ElectronApplication,
  expect,
  type Page,
  test as base,
  type WebSocketRoute,
} from "@playwright/test";
import { signToken } from "@dosinex/recall/tokens";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { person, signIn } from "../../recall-extension/e2e/browser";

const WEB = "http://localhost:3110";
const SETTINGS = "http://localhost:3117/v1/admin/settings";
const QUESTION = "Tell me about a time you fixed payouts.";
const STORY = {
  title: "Moved payouts to a queue",
  body: "Payouts failed every day at Harbour Pay. I moved them to a queue with retries. Failures stopped within a week.",
};

async function turnDesktop(on: boolean) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) })}`,
  };
  const now = (await (await fetch(SETTINGS, { headers })).json()) as {
    settings: { features: Record<string, boolean> };
  };
  now.settings.features.desktop = on;
  expect((await fetch(SETTINGS, { method: "PUT", headers, body: JSON.stringify(now) })).status).toBe(200);
}

type Desk = { app: ElectronApplication; home: Page };
const test = base.extend<{ desk: Desk }>({
  // eslint-disable-next-line no-empty-pattern
  desk: async ({}, use) => {
    const data = mkdtempSync(join(tmpdir(), "recall-desktop-"));
    const app = await electron.launch({
      args: [".e2e-dist/main.cjs", `--user-data-dir=${data}`, "--use-fake-device-for-media-stream", "--mute-audio"],
    });
    // The computer's own questions are for a person, so they are answered here.
    await app.evaluate(({ systemPreferences, dialog }) => {
      systemPreferences.askForMediaAccess = () => Promise.resolve(true);
      // "Leave", when it asks before a call is lost.
      dialog.showMessageBoxSync = () => 1;
    });
    await app.context().addInitScript(() => {
      localStorage.setItem("recall-consent", "25 December 2026|no");
      if ("speechSynthesis" in globalThis) speechSynthesis.speak = () => undefined;
    });
    const home = await app.firstWindow();
    await use({ app, home });
    await app.close();
    rmSync(data, { recursive: true, force: true });
  },
});

/** Stands in for the computer's sound, which a test may not listen to. */
const fakeSound = (home: Page) =>
  home.evaluate(() => {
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
async function openCall(home: Page) {
  await home.goto(`${WEB}/sign-in`);
  await signIn(home);
  await home.waitForURL(/home/);
  await home.goto(`${WEB}/live`);
  await home.getByLabel("Job title").fill("Engineer");
  await home.getByRole("checkbox").check();
  await home.getByRole("button", { name: "Go to the call screen" }).click();
}
const cardWindow = ({ app }: Desk) =>
  app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === "Recall answers");
    return w && { top: w.isAlwaysOnTop(), shown: w.isVisible(), box: w.getBounds() };
  });

test.beforeEach(async () => {
  await turnDesktop(true);
  await person("hana@example.com", [STORY]);
});

test("hears a call in any app with no question, and answers on a card above everything", async ({ desk }) => {
  const { app, home } = desk;
  const sockets: WebSocketRoute[] = [];
  const heard: number[] = [];
  await app.context().routeWebSocket(/speech-to-text/, (ws) => {
    const i = sockets.push(ws) - 1;
    heard[i] = 0;
    ws.onMessage(() => void heard[i]!++);
    ws.send(JSON.stringify({ message_type: "session_started" }));
  });
  await openCall(home);
  await expect(home.getByText("Recall hears your call in any app")).toBeVisible();
  await expect(home.getByRole("button", { name: "My call is on speaker" })).toBeHidden();
  await fakeSound(home);
  const opened = app.waitForEvent("window");
  await home.getByRole("button", { name: "Start listening" }).click();
  const card = await opened;
  await expect(card.getByText("Listening for a question")).toBeVisible();
  await expect.poll(() => heard.filter((n) => n > 5).length, { message: "both sides are heard" }).toBe(2);
  // Recall steps out of the way, and goes on working.
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isMinimized())))
    .toBe(true);
  expect(await cardWindow(desk)).toMatchObject({ top: true, shown: true });

  sockets[0]!.send(JSON.stringify({ message_type: "committed_transcript", text: QUESTION, segment_index: 0 }));
  await expect(card.locator("li").first()).toBeVisible({ timeout: 20_000 });
  // The window fits the card, so nothing under it is blocked.
  const tall = await card.locator(".c").evaluate((n) => (n as HTMLElement).offsetHeight);
  await expect.poll(async () => (await cardWindow(desk))!.box.height).toBe(tall + 24);
  expect((await cardWindow(desk))!.box.width).toBe(404);
  await expect(card.getByRole("button", { name: "Float outside" })).toBeHidden();
  await card.screenshot({ path: "test-results/shots/card.png", omitBackground: true });

  // To the other corner, and see-through.
  const before = (await cardWindow(desk))!.box;
  await card.locator(".grip").press("ArrowLeft");
  await expect.poll(async () => (await cardWindow(desk))!.box.x).toBeLessThan(before.x);
  await card.locator("input").fill("0");
  await expect(card.locator(".c")).toHaveCSS("background-color", /rgba\(20, 16, 50, 0\)/);

  // The shortcuts work from other apps, during the call only.
  const taken = () =>
    app.evaluate(({ globalShortcut }) => ["Alt+S", "Alt+A", "Alt+P"].map((k) => globalShortcut.isRegistered(k)));
  expect(await taken()).toEqual([true, true, true]);
  // Closing in the middle of a call asks first, and staying keeps the call.
  const asked = await app.evaluate(async ({ BrowserWindow, dialog }) => {
    let said = "";
    dialog.showMessageBoxSync = ((_: unknown, o: { message: string }) => ((said = o.message), 0)) as never;
    BrowserWindow.getAllWindows()
      .find((w) => w.getTitle() !== "Recall answers")!
      .close();
    await new Promise((r) => setTimeout(r, 1000));
    return said;
  });
  await app.evaluate(({ dialog }) => void (dialog.showMessageBoxSync = () => 1));
  expect(asked).toBe("Leave this page?");
  expect(await cardWindow(desk)).toMatchObject({ shown: true });

  await card.getByRole("button", { name: "Pause" }).click();
  await expect(card.getByText(/^Paused/)).toBeVisible();

  await card.getByRole("button", { name: "End" }).click();
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isMinimized())))
    .toBe(false);
  await home.getByRole("dialog").getByRole("button", { name: /^End/ }).click();
  await expect(home.getByRole("heading", { name: "The call has ended" })).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => cardWindow(desk)).toBeUndefined();
  expect(await taken()).toEqual([false, false, false]);
});

test("asks the computer for its screen and sound, and explains a refusal", async ({ desk }) => {
  const { app, home } = desk;
  await app.evaluate(({ desktopCapturer, dialog }) => {
    const g = globalThis as unknown as { asked: unknown[]; told: string[] };
    g.asked = [];
    g.told = [];
    desktopCapturer.getSources = (o) => {
      g.asked.push(o.types);
      return Promise.reject(new Error("not allowed"));
    };
    dialog.showMessageBox = ((o: { message: string }) => {
      g.told.push(o.message);
      return Promise.resolve({ response: 1, checkboxChecked: false });
    }) as never;
  });
  await openCall(home);
  await home.getByRole("button", { name: "Start listening" }).click();
  await expect(home.getByText("Nothing was shared, so the call cannot be heard yet")).toBeVisible();
  const said = await app.evaluate(() => {
    const g = globalThis as unknown as { asked: unknown[]; told: string[] };
    return [g.asked, g.told];
  });
  expect(said[0]).toEqual([["screen"]]);
  if (process.platform === "darwin") expect(said[1]).toEqual(["Recall needs to hear your call and see screenshots"]);
  expect(await cardWindow(desk)).toBeUndefined();
});

test("opens on Recall's own sign-in, not on the website", async ({ desk }) => {
  const { home } = desk;
  await expect(home).toHaveURL(`${WEB}/sign-in`);
  await expect(home.getByRole("heading", { name: "Welcome to Recall" })).toBeVisible();
  await home.screenshot({ path: "test-results/shots/entry.png" });
  await signIn(home);
  await expect(home).toHaveURL(/\/home/);
  await home.goto(`${WEB}/account`);
  await home.getByRole("button", { name: "Sign out" }).first().click();
  await expect(home).toHaveURL(`${WEB}/sign-in`);
});

test("other sites open in the person's browser and never get the app's powers", async ({ desk }) => {
  const { app, home } = desk;
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { out: string[] };
    g.out = [];
    shell.openExternal = (u) => Promise.resolve(void g.out.push(u));
  });
  await home.goto(`${WEB}/pricing`);
  expect(await home.evaluate(() => "recallDesktop" in window)).toBe(true);
  expect(await home.evaluate(() => typeof (globalThis as { require?: unknown }).require)).toBe("undefined");
  await home.evaluate(() => void window.open("https://example.com/a"));
  await home.evaluate(() => void (location.href = "https://example.com/b"));
  await home.evaluate(() => void window.open("file:///etc/passwd"));
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { out: string[] }).out))
    .toEqual(["https://example.com/a", "https://example.com/b"]);
  const at = () =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.getTitle() !== "Recall answers")!
        .webContents.getURL(),
    );
  expect(await at()).toBe(`${WEB}/pricing`);
  // Another site that somehow opens here still gets nothing.
  await home.goto("http://localhost:3118/meeting");
  expect(await home.evaluate(() => "recallDesktop" in window)).toBe(false);
});

test("the demo's sample call shows on the card, and switched off there is none", async ({ desk }) => {
  const { app, home } = desk;
  const sample = async () => {
    await home.goto(`${WEB}/live`);
    await home.getByRole("button", { name: "Try a sample call" }).click();
    await home.getByRole("button", { name: "Play the sample call" }).click();
    await expect(home.getByText(/Listening, 0:|Paused/).first()).toBeVisible();
  };
  await home.goto(`${WEB}/sign-in`);
  await home.getByRole("button", { name: "Try the demo" }).click();
  await expect(home.getByRole("heading", { name: "Welcome back, Tobi" })).toBeVisible({ timeout: 30_000 });
  const opened = app.waitForEvent("window");
  await sample();
  await expect((await opened).getByText("Listening for a question")).toBeVisible();
  await turnDesktop(false);
  await sample();
  await expect.poll(() => cardWindow(desk)).toBeUndefined();
});
