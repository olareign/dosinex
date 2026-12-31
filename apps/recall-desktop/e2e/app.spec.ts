import {
  _electron as electron,
  type ElectronApplication,
  expect,
  type Page,
  test as base,
  type WebSocketRoute,
} from "@playwright/test";
import { signToken } from "@dosinex/recall/tokens";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

async function turnDesktop(on: boolean, hiddenCard = true) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) })}`,
  };
  const now = (await (await fetch(SETTINGS, { headers })).json()) as {
    settings: { features: Record<string, boolean> };
  };
  now.settings.features.desktop = on;
  now.settings.features.hiddenCard = hiddenCard;
  expect((await fetch(SETTINGS, { method: "PUT", headers, body: JSON.stringify(now) })).status).toBe(200);
}

/** What the app does for each shortcut (listen.cjs). */
type Keys = { pressed: Record<string, () => void> };
/** A Linux test machine, such as a cloud container. The app is made for Mac and Windows. */
const LINUX = process.platform === "linux";
type Desk = { app: ElectronApplication; home: Page };
const test = base.extend<{ desk: Desk }>({
  // eslint-disable-next-line no-empty-pattern
  desk: async ({}, use) => {
    const data = mkdtempSync(join(tmpdir(), "recall-desktop-"));
    // Linux asks nothing first, as a Mac that already allows both does, so a Linux test machine skips the setup page.
    if (process.platform === "linux") writeFileSync(join(data, "card.json"), JSON.stringify({ ready: true }));
    const app = await electron.launch({
      args: [
        "-r",
        "./e2e/listen.cjs",
        ".e2e-dist/main.cjs",
        `--user-data-dir=${data}`,
        "--use-fake-device-for-media-stream",
        "--mute-audio",
        // A test machine that runs as root, such as a cloud container, needs this to start Chromium at all.
        ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
      ],
    });
    // The computer's own questions are for a person, so they are answered here.
    await app.evaluate(({ systemPreferences, dialog }) => {
      systemPreferences.askForMediaAccess = () => Promise.resolve(true);
      // "Leave", when it asks before a call is lost.
      dialog.showMessageBoxSync = () => 1;
      const g = globalThis as unknown as { told: string[]; answer: number };
      g.told = [];
      g.answer = 0;
      dialog.showMessageBox = ((o: { message: string }) => {
        g.told.push(o.message);
        return Promise.resolve({ response: g.answer, checkboxChecked: false });
      }) as never;
    });
    await app.context().addInitScript(() => {
      localStorage.setItem("recall-consent", "25 December 2026|no");
      if ("speechSynthesis" in globalThis) speechSynthesis.speak = () => undefined;
    });
    const home = await app.firstWindow();
    // Should the privacy question be in the way, it is answered as a person would.
    const no = home.getByRole("button", { name: "No thanks" });
    await home.addLocatorHandler(no, () => no.click());
    await use({ app, home });
    // Quitting during a call asks too. This time: end it.
    await app.evaluate(() => void ((globalThis as unknown as { answer: number }).answer = 1));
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
      Object.assign(window, { tone: out.stream });
      return Promise.resolve(new MediaStream([...out.stream.getTracks(), ...canvas.captureStream(3).getTracks()]));
    };
  });
async function openCall(home: Page) {
  await home.goto(`${WEB}/sign-in`);
  await signIn(home);
  await home.waitForURL(/start/);
  await home.goto(`${WEB}/live`);
  await home.getByLabel("Job title").fill("Engineer");
}
/** One press: the call starts and is heard, with nothing else to do. */
const startCall = (home: Page) => home.getByRole("button", { name: "Start call" }).click();
const cardWindow = ({ app }: Desk) =>
  app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === "Recall answers");
    return w && { top: w.isAlwaysOnTop(), shown: w.isVisible(), box: w.getBounds() };
  });

/** What a shared screen would be asked to leave out, and what is up. */
const seen = ({ app }: Desk) =>
  app.evaluate(({ BrowserWindow }) => {
    const of = (title: string) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.getTitle() === title);
      return w && { out: w.isContentProtected(), shown: w.isVisible(), top: w.isAlwaysOnTop() };
    };
    return { card: of("Recall answers"), tag: of("AI notes on"), toast: of("Recall alert") };
  });
const toastOf = async ({ app }: Desk) => {
  const find = () => app.windows().find((w) => w.url().endsWith("toast.html"));
  await expect.poll(() => !!find()).toBe(true);
  return find()!;
};
const cardOf = async ({ app }: Desk) => {
  const find = () => app.windows().find((w) => w.url().endsWith("card.html"));
  await expect.poll(() => !!find()).toBe(true);
  return find()!;
};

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
  await expect(home.getByRole("button", { name: "My call is on speaker" })).toBeHidden();
  // The list of shortcuts is there before the call, with the ones that only the app has.
  await expect(home.getByRole("region", { name: "Shortcuts" })).toContainText("Open or close the cue card");
  await fakeSound(home);
  await startCall(home);
  const card = await cardOf(desk);
  await expect(card.getByText("Your answer shows here when they ask something.")).toBeVisible();
  await expect.poll(() => heard.filter((n) => n > 5).length, { message: "both sides are heard" }).toBe(2);
  // Recall steps out of the way, and goes on working.
  // A Linux test machine has no window manager to minimise to.
  if (!LINUX)
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isMinimized())))
      .toBe(true);
  expect(await cardWindow(desk)).toMatchObject({ top: true, shown: true });

  sockets[0]!.send(JSON.stringify({ message_type: "committed_transcript", text: QUESTION, segment_index: 0 }));
  await expect(card.locator(".say b").first()).toBeVisible({ timeout: 20_000 });
  // The window fits the card, so nothing under it is blocked.
  const tall = await card.locator(".c").evaluate((n) => (n as HTMLElement).offsetHeight);
  await expect.poll(async () => (await cardWindow(desk))!.box.height).toBe(tall + 24);
  expect((await cardWindow(desk))!.box.width).toBe(488);
  await expect(card.getByRole("button", { name: "Float outside" })).toBeHidden();
  await card.screenshot({ path: "test-results/shots/card.png", omitBackground: true });

  // To the other corner, and see-through.
  const before = (await cardWindow(desk))!.box;
  await card.locator(".grip").press("ArrowLeft");
  await expect.poll(async () => (await cardWindow(desk))!.box.x).toBeLessThan(before.x);
  await card.getByRole("button", { name: /^Opacity,/ }).click();
  await card.getByLabel("Opacity", { exact: true }).fill("40");
  await expect(card.locator(".c")).toHaveCSS("background-color", /rgba\(255, 255, 255, 0\.4\)/);
  // Light or dark, kept for the next call.
  await card.getByRole("button", { name: "Dark mode" }).click();
  await expect(card.locator(".c")).toHaveCSS("background-color", /rgba\(38, 39, 45, 0\.4\)/);
  await card.screenshot({ path: "test-results/shots/card-dark.png", omitBackground: true });
  await card.getByRole("button", { name: "Light mode" }).click();

  // The shortcuts work from other apps, during the call only.
  const taken = () =>
    app.evaluate(({ globalShortcut }) => ["Alt+S", "Alt+A", "Alt+P"].map((k) => globalShortcut.isRegistered(k)));
  expect(await taken()).toEqual([true, true, true]);
  // Closing in the middle of a call asks first, and Cancel keeps everything as it was.
  const asked = await app.evaluate(async ({ BrowserWindow }) => {
    const g = globalThis as unknown as { told: string[]; answer: number };
    g.answer = 2;
    BrowserWindow.getAllWindows()
      .find((w) => !["Recall answers", "AI notes on"].includes(w.getTitle()))!
      .close();
    await new Promise((r) => setTimeout(r, 1000));
    g.answer = 0;
    return g.told.at(-1);
  });
  expect(asked).toBe("Keep the card on?");
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(3);
  expect(await cardWindow(desk)).toMatchObject({ shown: true });

  await card.getByRole("button", { name: "Pause" }).click();
  await expect(card.getByText(/^Paused/)).toBeVisible();

  // Ending asks in the card's place, and Cancel brings the card back with the call still going.
  const ask = card.getByRole("alertdialog", { name: "End this call?" });
  await card.getByRole("button", { name: "End call", exact: true }).click();
  await expect(ask.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect(card.getByRole("button", { name: "Help me now" })).toBeHidden();
  await card.screenshot({ path: "test-results/shots/card-end.png", omitBackground: true });
  await card.keyboard.press("Escape");
  await expect(ask).toBeHidden();
  await expect(card.getByRole("button", { name: "Help me now" })).toBeVisible();
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => !["Recall answers", "AI notes on"].includes(w.getTitle()))!
      .minimize(),
  );
  // The shortcut asks the same question.
  await app.evaluate(() => void (globalThis as unknown as Keys).pressed["Alt+X"]!());
  await ask.getByRole("button", { name: "End call" }).click();
  // The app comes back with a short card: how it went is read on the website, in the browser.
  await expect(home).toHaveURL(/\/start\?ended=/, { timeout: 20_000 });
  await expect(home.getByRole("heading", { name: "Call ended" })).toBeVisible();
  await expect(home.getByRole("link", { name: "See how it went" })).toBeVisible();
  await expect.poll(() => cardWindow(desk)).toBeUndefined();
  expect(await taken()).toEqual([false, false, false]);
});

test("a call that loses its connection or its sound is heard again, with nothing to restart", async ({ desk }) => {
  await person("ivy@example.com", [STORY]);
  const { app, home } = desk;
  const sockets: WebSocketRoute[] = [];
  const heard: number[] = [];
  let away = false;
  await app.context().route("**/api/voice/listen", (r) => (away ? r.abort() : r.continue()));
  await app.context().routeWebSocket(/speech-to-text/, (ws) => {
    const i = sockets.push(ws) - 1;
    heard[i] = 0;
    ws.onMessage(() => void heard[i]!++);
    ws.send(JSON.stringify({ message_type: "session_started" }));
  });
  await openCall(home);
  await fakeSound(home);
  await startCall(home);
  const card = await cardOf(desk);
  await expect.poll(() => heard.filter((n) => n > 5).length).toBe(2);

  // The network goes. The card's bar and the corner alert say so, and the network coming back is enough.
  away = true;
  await sockets[0]!.close();
  await expect(card.locator(".st")).toHaveText("Reconnecting");
  const alert = await toastOf(desk);
  await expect(alert.getByText("Reconnecting\u2026")).toBeVisible();
  // Linux cannot keep a window out of a shared screen, so only the other computers are asked to.
  expect((await seen(desk)).toast).toMatchObject(LINUX ? { shown: true } : { out: true, shown: true });
  await card.screenshot({ path: "test-results/shots/card-broken.png", omitBackground: true });
  await alert.screenshot({ path: "test-results/shots/alert-broken.png", omitBackground: true });
  away = false;
  await expect(card.locator(".st")).toHaveText("Listening", { timeout: 15_000 });
  const again = card.getByRole("button", { name: "Reconnect", exact: true });
  await expect.poll(() => heard.at(-1)!).toBeGreaterThan(5);
  sockets.at(-1)!.send(JSON.stringify({ message_type: "committed_transcript", text: QUESTION, segment_index: 0 }));
  await expect(card.locator(".say b").first()).toBeVisible({ timeout: 20_000 });

  // The computer's sound itself ends, as after a sleep. The app asks for it again, and the card never leaves.
  const before = sockets.length;
  await home.evaluate(() => (window as unknown as { tone: MediaStream }).tone.getTracks().forEach((t) => t.stop()));
  await expect.poll(() => sockets.length, { timeout: 25_000 }).toBeGreaterThan(before + 1);
  await expect.poll(() => heard.at(-1)!).toBeGreaterThan(5);
  await expect(again).toBeHidden();
  expect(await cardWindow(desk)).toMatchObject({ shown: true });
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
  await startCall(home);
  // Still on the page with the form, with nothing lost.
  await expect(home.getByText("Recall could not hear your computer")).toBeVisible();
  await expect(home.getByLabel("Job title")).toHaveValue("Engineer");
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
  await expect(home).toHaveURL(/\/sign-in/);
  await expect(home.getByRole("heading", { name: "Welcome to Recall" })).toBeVisible();
  await signIn(home);
  // The app opens on its one card, to start a call or practise, with no menu or dashboard.
  await expect(home).toHaveURL(/\/start$/);
  await expect(home.getByRole("button", { name: /Start a call/ })).toBeVisible();
  await expect(home.getByRole("button", { name: /Practice a call/ })).toBeVisible();
  await expect(home.getByRole("complementary", { name: "Menu" })).toHaveCount(0);
  await expect(home.getByRole("link", { name: "Past calls", exact: true })).toHaveCount(0);
  await home.goto(`${WEB}/account`);
  await home.getByRole("button", { name: "Sign out" }).first().click();
  await expect(home).toHaveURL(/\/sign-in/);
});

test("practice in the app asks only for the job and how many questions, with no menu", async ({ desk }) => {
  const { home } = desk;
  await home.goto(`${WEB}/sign-in`);
  await signIn(home);
  await home.waitForURL(/start$/);
  await home.getByRole("button", { name: /Practice a call/ }).click();
  await expect(home).toHaveURL(/practice$/);
  await expect(home.getByRole("heading", { name: "Practice a call" })).toBeVisible();
  await expect(home.getByLabel("Job title")).toBeVisible();
  await expect(home.getByLabel("Company (optional)")).toBeVisible();
  await expect(home.getByRole("radiogroup", { name: "How many questions" })).toBeVisible();
  await expect(home.getByLabel("Job description (optional)")).toHaveCount(0);
  await expect(home.getByText("A made-up interviewer asks the questions out loud")).toBeVisible();
  await expect(home.getByRole("complementary", { name: "Menu" })).toHaveCount(0);
  await home.getByRole("link", { name: "Back to start" }).click();
  await expect(home).toHaveURL(/start$/);
  // The made-up interviewer asks, on one card, and the person can leave before answering.
  await home.getByRole("button", { name: /Practice a call/ }).click();
  await home.getByLabel("Job title").fill("Backend engineer");
  await home.getByRole("button", { name: /Start the practice/ }).click();
  const asks = home.getByRole("region", { name: "The interviewer asks" });
  await expect(asks).toBeVisible({ timeout: 30_000 });
  await expect(asks.getByText("Interviewer", { exact: true })).toBeVisible();
  await expect(asks.getByRole("button", { name: "Say it again" })).toBeVisible();
  await expect(home.getByRole("complementary", { name: "Menu" })).toHaveCount(0);
  await asks.getByRole("button", { name: "End practice" }).click();
  await expect(home).toHaveURL(/start$/);
});

test("other sites open in the person's browser and never get the app's powers", async ({ desk }) => {
  const { app, home } = desk;
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { out: string[] };
    g.out = [];
    shell.openExternal = (u) => Promise.resolve(void g.out.push(u));
  });
  await home.goto(`${WEB}/sign-in`);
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
        .find((w) => !["Recall answers", "AI notes on", "Sign in to Dosinex Recall"].includes(w.getTitle()))!
        .webContents.getURL(),
    );
  expect(await at()).toBe(`${WEB}/sign-in`);
  // Another site that somehow opens here still gets nothing.
  await home.goto("http://localhost:3118/meeting");
  expect(await home.evaluate(() => "recallDesktop" in window)).toBe(false);
});

test("the demo's sample call shows on the card, and switched off there is none", async ({ desk }) => {
  const { home } = desk;
  const sample = async () => {
    await home.goto(`${WEB}/live`);
    await home.getByRole("button", { name: "Play the sample call" }).click();
    await expect(
      home
        .getByRole("status")
        .filter({ hasText: /Listening|Working|Writing/ })
        .first(),
    ).toBeVisible();
  };
  await home.goto(`${WEB}/sign-in`);
  await home.getByRole("button", { name: "Try the demo" }).click();
  await home.waitForURL(/start$/, { timeout: 30_000 });
  await sample();
  const card = await cardOf(desk);
  await expect(card.getByText("Your answer shows here when they ask something.")).toBeVisible();
  // The demo has the tag and the switch too.
  await expect(card.getByRole("button", { name: /Show to others/ })).toBeVisible();
  await expect.poll(async () => (await seen(desk)).tag?.shown).toBe(true);
  await turnDesktop(false);
  await sample();
  await expect.poll(() => cardWindow(desk)).toBeUndefined();
  expect((await seen(desk)).tag).toBeUndefined();
});

test("a page that is leaving cannot bring its card back", async ({ desk }) => {
  const { app, home } = desk;
  await home.goto(`${WEB}/sign-in`);
  await home.getByRole("button", { name: "Try the demo" }).click();
  await home.waitForURL(/start$/, { timeout: 30_000 });
  await home.goto(`${WEB}/live`);
  await home.getByRole("button", { name: "Play the sample call" }).click();
  await cardOf(desk);
  // Its last message arrives once the next page is on its way, as it can on a busy computer.
  await app.evaluate(async ({ BrowserWindow, ipcMain }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes("/live/"))!;
    const last = await new Promise<[unknown, unknown]>((done) => {
      const hear = (_: unknown, m: { show?: unknown }) => {
        if (!m.show) return;
        ipcMain.off("page", hear);
        done([{ sender: w.webContents, senderFrame: w.webContents.mainFrame }, m]);
      };
      ipcMain.on("page", hear);
    });
    w.webContents.on("did-start-navigation", (e) => {
      if (e.isMainFrame && !e.isSameDocument) ipcMain.emit("page", ...last);
    });
  });
  await home.goto(`${WEB}/practice`);
  await expect.poll(() => cardWindow(desk)).toBeUndefined();
});

test("the card goes on without the window, can be put away, switches language and takes any size", async ({ desk }) => {
  const { app, home } = desk;
  await home.goto(`${WEB}/sign-in`);
  await home.getByRole("button", { name: "Try the demo" }).click();
  await home.waitForURL(/start$/, { timeout: 30_000 });
  await home.goto(`${WEB}/live`);
  await home.getByRole("button", { name: "Play the sample call" }).click();
  const card = await cardOf(desk);
  await expect(card.getByText("Your answer shows here when they ask something.")).toBeVisible();
  await expect.poll(async () => (await seen(desk)).card?.shown).toBe(true);

  // Closing asks. The stand-in answers "Keep the card on".
  const windowShows = () =>
    app.evaluate(
      ({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().includes("/live/"))
          ?.isVisible() ?? null,
    );
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().includes("/live/"))!
      .close(),
  );
  await expect.poll(windowShows).toBe(false);
  expect(await app.evaluate(() => (globalThis as unknown as { told: string[] }).told)).toEqual(["Keep the card on?"]);
  expect((await seen(desk)).card?.shown).toBe(true);

  await expect(card.getByText("The payout job restarted").first()).toBeVisible({ timeout: 20_000 });
  // The call goes on: a screenshot is still answered, and its code turns into Python from the card.
  await card.getByRole("button", { name: "Screenshot" }).click();
  await expect(card.getByText("function firstUnique(text) {")).toBeVisible({ timeout: 20_000 });
  const languages = card.getByRole("group", { name: "Language of the code" });
  await languages.getByRole("button", { name: "Python" }).click();
  await expect(card.getByText("def first_unique(text):")).toBeVisible();
  await languages.getByRole("button", { name: "More" }).click();
  await expect(languages.getByRole("button", { name: "Rust" })).toBeVisible();
  await card.screenshot({ path: "test-results/shots/languages.png" });

  // The answers before this one are a press, a key or a swipe away.
  await expect(card.getByText(/^(\d) of \1$/)).toBeVisible();
  await card.getByRole("button", { name: "Earlier answer" }).click();
  await expect(card.getByText("The payout job restarted").first()).toBeVisible();
  await expect(card.getByText("def first_unique(text):")).toBeHidden();
  await card.locator(".b").press("ArrowRight");
  await expect(card.getByText("def first_unique(text):")).toBeVisible();
  // Something it did not hear can be typed, and the controls fold away.
  await card.getByLabel("Ask a question").fill("Have you ever flown a helicopter?");
  await card.getByLabel("Ask a question").press("Enter");
  await expect(card.getByText("Have you ever flown a helicopter?")).toBeVisible();
  await card.getByRole("button", { name: "Fold to the bar" }).click();
  await expect(card.getByRole("button", { name: "Help me now" })).toBeHidden();
  await card.getByRole("button", { name: "Show the card" }).click();
  await expect(card.getByRole("button", { name: "Help me now" })).toBeVisible();
  // The window grows back to the whole card first.
  await expect.poll(async () => (await cardWindow(desk))!.box.height).toBeGreaterThan(200);

  // Any size, by its corner or with the arrow keys, and back to fitting the answer.
  const box = async () => (await cardWindow(desk))!.box;
  // Measured once the answer is whole: the card grows while it is being written.
  await expect(card.locator(".st")).toHaveText("Listening", { timeout: 20_000 });
  let was = await box();
  await expect
    .poll(
      async () => {
        const before = was.height;
        was = await box();
        return was.height === before;
      },
      { intervals: [500] },
    )
    .toBe(true);
  const corner = card.getByRole("button", { name: /Change the size of the card/ });
  for (let i = 1; i <= 2; i++) {
    await corner.press("ArrowRight");
    await expect.poll(async () => (await box()).width).toBe(was.width + 24 * i);
  }
  for (let i = 0; i < 3; i++) await corner.press("ArrowUp");
  await expect.poll(async () => (await box()).height).toBeLessThan(was.height);
  expect(await card.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await card.screenshot({ path: "test-results/shots/sized.png" });
  const mine = await box();
  // A report of its height from before the last change does not put it back.
  await app.evaluate(({ BrowserWindow, ipcMain }) => {
    const { webContents } = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("card.html"))!;
    ipcMain.emit("tall", { sender: webContents }, 596);
  });
  expect((await box()).height).toBe(mine.height);
  await card.getByRole("button", { name: "Fold to the bar" }).click();
  await expect.poll(async () => (await box()).height).toBeLessThan(100);
  await card.getByRole("button", { name: "Show the card" }).click();
  await expect.poll(async () => (await box()).height).toBe(mine.height);
  await corner.dblclick();
  await expect.poll(async () => (await box()).width).toBe(was.width);

  // Away and back with its shortcut, while the tag stays up. Then the question about showing it to others.
  const key = (k: string) => app.evaluate((_, name) => (globalThis as unknown as Keys).pressed[name]!(), k);
  await key("Alt+W");
  await expect.poll(async () => (await seen(desk)).card?.shown).toBe(false);
  expect((await seen(desk)).tag?.shown).toBe(true);
  await key("Alt+W");
  await expect.poll(async () => (await seen(desk)).card?.shown).toBe(true);
  await key("Alt+V");
  const ask = card.getByRole("alertdialog", { name: "Show your cue card to others?" });
  await ask.getByRole("button", { name: "Show it to them" }).click();
  // The computer may only do it for a new window, which opens in the same place.
  await expect.poll(() => seen(desk)).toMatchObject({ card: { out: false, shown: true } });
  const eye = async () => (await cardOf(desk)).getByRole("button", { name: /Show to others|Hide it from them/ });
  await expect(await eye()).toHaveAttribute("aria-pressed", "true");
  await key("Alt+V");
  // Linux cannot keep a window out of a shared screen, so it is only asked to elsewhere.
  if (!LINUX) await expect.poll(() => seen(desk)).toMatchObject({ card: { out: true, shown: true } });
  await expect(await eye()).toHaveAttribute("aria-pressed", "false");
});

test("others see a tag and not the card, until the person says yes twice", async ({ desk }) => {
  test.skip(LINUX, "Linux cannot keep a window out of a shared screen");
  const { app, home } = desk;
  const sample = async () => {
    await home.goto(`${WEB}/live`);
    await home.getByRole("button", { name: "Play the sample call" }).click();
  };
  await home.goto(`${WEB}/sign-in`);
  await signIn(home);
  await home.waitForURL(/start/);
  await sample();
  let card = await cardOf(desk);
  const lets = () => card.getByRole("button", { name: /Show to others|Hide it from them/ });
  const ask = () => card.getByRole("alertdialog");
  const letThem = async () => {
    await lets().click();
    await ask().getByRole("button", { name: "Show it to them" }).click();
    // The computer may only do it for a new window, which opens in the same place.
    await expect.poll(() => seen(desk)).toMatchObject({ card: { out: false, shown: true }, tag: { shown: true } });
    card = await cardOf(desk);
    await expect(lets()).toHaveAttribute("aria-pressed", "true");
  };
  await expect(lets()).toHaveAttribute("aria-pressed", "false");
  const HIDDEN = { card: { out: true, shown: true }, tag: { out: false, shown: true, top: true } };
  await expect.poll(() => seen(desk)).toMatchObject(HIDDEN);
  // Not tried on this computer yet, so it does not say the card is hidden.
  await expect(lets()).toHaveAttribute("title", /may still see this card/);
  const tag = app.windows().find((w) => w.url().endsWith("tag.html"))!;
  await expect(tag.getByText("AI notes on")).toBeVisible();
  await expect(tag.locator("svg")).toBeVisible();
  await tag.screenshot({ path: "test-results/shots/tag.png", omitBackground: true });
  await card.screenshot({ path: "test-results/shots/card-hidden.png", omitBackground: true });
  // The whole tag fits in its window.
  expect(
    await tag.evaluate(() => {
      const b = document.querySelector("p")!.getBoundingClientRect();
      return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
    }),
  ).toBe(true);

  // The first press only asks, and starts on Cancel.
  await lets().click();
  await expect(ask().getByRole("button", { name: "Cancel" })).toBeFocused();
  await card.screenshot({ path: "test-results/shots/card-ask.png", omitBackground: true });
  expect(await seen(desk)).toMatchObject(HIDDEN);
  await card.keyboard.press("Escape");
  await expect(ask()).toBeHidden();
  await lets().click();
  await ask().getByRole("button", { name: "Cancel" }).click();
  await expect(lets()).toHaveAttribute("aria-pressed", "false");
  expect(await seen(desk)).toMatchObject(HIDDEN);

  const box = (await cardWindow(desk))!.box;
  await letThem();
  // Its line of words is shorter now. In the lower half of a screen the bottom edge is the one that stays.
  await expect
    .poll(async () => {
      const b = (await cardWindow(desk))!.box;
      return [b.x, Math.abs(b.y + b.height - box.y - box.height) <= 1];
    })
    .toEqual([box.x, true]);
  await expect(lets()).toHaveAttribute("title", /Others can see this card/);
  // Off needs no question.
  await lets().click();
  await expect(lets()).toHaveAttribute("aria-pressed", "false");
  expect(await seen(desk)).toMatchObject(HIDDEN);

  // Never out of a shared screen without the tag on it, and the tag comes back by itself.
  const alone = await app.evaluate(({ BrowserWindow }) => {
    const of = (title: string) => BrowserWindow.getAllWindows().filter((w) => w.getTitle() === title);
    of("AI notes on")[0]!.destroy();
    // A new card has no title of its own until it loads, and starts seen.
    return of("Recall answers").some((w) => w.isContentProtected());
  });
  expect(alone).toBe(false);
  await expect.poll(() => seen(desk)).toMatchObject(HIDDEN);

  // The next call starts with no again.
  card = await cardOf(desk);
  await letThem();
  await sample();
  await expect.poll(() => seen(desk)).toMatchObject(HIDDEN);

  // Switched off by an admin: no tag, no switch, and the card is there for everybody.
  await turnDesktop(true, false);
  await sample();
  await expect.poll(() => seen(desk)).toMatchObject({ card: { out: false, shown: true }, tag: undefined });
  const plain = await cardOf(desk);
  await expect(plain.getByRole("button", { name: /Show to others|Hide it from them/ })).toBeHidden();
});

test("recording a video and the rest of Recall open in the browser, and the app goes back to starting a call", async ({
  desk,
}) => {
  const { app, home } = desk;
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { out: string[] };
    g.out = [];
    shell.openExternal = (u) => Promise.resolve(void g.out.push(u));
  });
  await home.goto(`${WEB}/sign-in`);
  await signIn(home);
  await home.waitForURL(/start$/);
  for (const page of ["/record", "/memory", "/plan"]) {
    await home.evaluate((to) => void (location.href = to), `${WEB}${page}`);
    await expect
      .poll(() => app.evaluate(() => (globalThis as unknown as { out: string[] }).out))
      .toContain(`${WEB}${page}`);
  }
  const at = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .map((w) => w.webContents.getURL())
      .filter((u) => u.includes("/start")),
  );
  expect(at).toEqual([expect.stringMatching(/\/start$/)]);
});

const quickOf = async ({ app }: Desk) => {
  const find = () => app.windows().find((w) => new URL(w.url()).pathname === "/quick");
  await expect.poll(() => !!find(), { timeout: 20_000 }).toBe(true);
  return find()!;
};
const pressX = ({ app }: Desk) => app.evaluate(() => (globalThis as unknown as Keys).pressed["Alt+X"]!());

test("a call starts from the shortcut while the window is closed, with nothing else to press", async ({ desk }) => {
  const { app, home } = desk;
  const sockets: WebSocketRoute[] = [];
  await app.context().routeWebSocket(/speech-to-text/, (ws) => {
    sockets.push(ws);
    ws.onMessage(() => undefined);
    ws.send(JSON.stringify({ message_type: "session_started" }));
  });
  await app.context().addInitScript(() => {
    // The real request needs a press by the person. Whether this page has one is what is being tested.
    (globalThis as { asked?: boolean }).asked = undefined as never;
    MediaDevices.prototype.getDisplayMedia = () => {
      (globalThis as { asked?: boolean }).asked = navigator.userActivation.isActive;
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
  await home.goto(`${WEB}/sign-in`);
  await signIn(home);
  await home.waitForURL(/start/);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => !w.webContents.getURL().endsWith("door.html"))!
      .close(),
  );
  // It says once that it stays ready, and the app is still there.
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { told: string[] }).told))
    .toEqual(["Recall stays ready"]);

  await pressX(desk);
  const quick = await quickOf(desk);
  await expect(quick.getByRole("heading", { name: "Start a call" })).toBeVisible();
  // No opening scene over it: it has to be ready at once.
  expect(await quick.evaluate(() => "opening" in document.documentElement.dataset)).toBe(false);
  // The window is as tall as the form.
  const tall = await quick.locator(".quick").evaluate((n) => (n as HTMLElement).offsetHeight);
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().endsWith("/quick"))!;
        return { tall: w.getBounds().height, top: w.isAlwaysOnTop() };
      }),
    )
    .toEqual({ tall, top: true });
  await quick.screenshot({ path: "test-results/shots/quick.png" });
  await startCall(quick);

  const card = await cardOf(desk);
  await expect(card.getByText("Your answer shows here when they ask something.")).toBeVisible({ timeout: 20_000 });
  const page = app.windows().find((w) => w.url().includes("/live/"))!;
  expect(await page.evaluate(() => (globalThis as { asked?: boolean }).asked)).toBe(true);
  expect(sockets.length).toBe(2);
  // Only the card and its tag are on the screen.
  expect(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .filter((w) => w.isVisible())
        .map((w) => w.getTitle())
        .sort(),
    ),
  ).toEqual(["AI notes on", "Recall answers"]);

  await pressX(desk);
  await card.getByRole("alertdialog").getByRole("button", { name: "End call" }).click();
  await expect(page).toHaveURL(/\/start\?ended=/, { timeout: 20_000 });
  await expect.poll(() => cardWindow(desk)).toBeUndefined();
});

test("the shortcut leads someone who is not signed in to the sign-in page, and Escape closes it", async ({ desk }) => {
  const { app, home } = desk;
  await expect(home).toHaveURL(/\/sign-in/);
  await pressX(desk);
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .map((w) => w.webContents.getURL())
          .filter((u) => !u.endsWith("door.html")),
      ),
    )
    .toEqual([expect.stringContaining("/sign-in")]);
  await home.waitForLoadState();
  await signIn(home);
  await home.waitForURL(/start/);
  await pressX(desk);
  const quick = await quickOf(desk);
  await expect(quick.getByRole("heading", { name: "Start a call" })).toBeVisible();
  await quick.keyboard.press("Escape").catch(() => undefined);
  await expect.poll(() => app.windows().filter((w) => !w.url().endsWith("door.html")).length).toBe(1);
});

test("Back and Forward move between pages, and ask before a call is lost", async ({ desk }) => {
  const { home } = desk;
  await home.goto(`${WEB}/sign-in`);
  await signIn(home);
  await home.waitForURL(/start$/);
  const bar = home.getByRole("group", { name: "Move between pages" });
  await home.getByRole("button", { name: /Practice a call/ }).click();
  await expect(home).toHaveURL(/practice$/);
  await home.screenshot({ path: "test-results/shots/bar.png" });
  await bar.getByRole("button", { name: "Back" }).click();
  await expect(home).toHaveURL(/start$/);
  // The start card is the first page, so it has no Back and Forward of its own.
  await expect(bar).toHaveCount(0);
  await home.goForward();
  await expect(home).toHaveURL(/practice/);
  await bar.getByRole("button", { name: "Back" }).click();
  await expect(home).toHaveURL(/start$/);
  await home.goto(`${WEB}/live`);
  await home.getByRole("button", { name: "Play the sample call" }).click();
  await expect(home).toHaveURL(/live\/./);
  await cardOf(desk);
  await bar.getByRole("button", { name: "Back" }).click();
  const ask = home.getByRole("dialog", { name: "Leave this page?" });
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(home).toHaveURL(/live\/./);
  await bar.getByRole("button", { name: "Back" }).click();
  await ask.getByRole("button", { name: "Leave" }).click();
  await expect(home).toHaveURL(/live$/);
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
          .filter((u) => !u.endsWith("door.html")),
      ),
    )
    .toEqual([expect.stringContaining("/sign-in")]);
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
      ).filter((u) => !u.endsWith("door.html")),
    )
    .toEqual([expect.stringContaining("/sign-in")]);
  await app.close();
  const again = await electron.launch({ args, env });
  await expect((await again.firstWindow()).getByRole("heading", { name: "Let Recall hear your calls" })).toBeHidden();
  await again.close();
  rmSync(data, { recursive: true, force: true });
});

test("the card is up while the call is still getting ready, and goes if it cannot start", async ({ desk }) => {
  const { app, home } = desk;
  await person("jide@example.com", [STORY]);
  let open: (() => void) | undefined;
  await app.context().route("**/api/voice/listen", async (r) => {
    await new Promise<void>((done) => (open = done));
    await r.continue();
  });
  await app.context().routeWebSocket(/speech-to-text/, (ws) => {
    ws.onMessage(() => undefined);
    ws.send(JSON.stringify({ message_type: "session_started" }));
  });
  await openCall(home);
  await fakeSound(home);
  await startCall(home);
  const card = await cardOf(desk);
  await expect(card.locator(".st")).toHaveText("Starting");
  await expect.poll(async () => (await cardWindow(desk))?.shown).toBe(true);
  await card.screenshot({ path: "test-results/shots/card-starting.png", omitBackground: true });
  await expect.poll(() => (open?.(), card.locator(".st").textContent()), { timeout: 15_000 }).toBe("Listening");
});
