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
/** A Mac calls the Alt key Option, and the card says it as this computer does. */
const ALT = process.platform === "darwin" ? "Option" : "Alt";
const LINUX = process.platform === "linux";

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

const args = (data: string) => [
  "-r",
  "./e2e/listen.cjs",
  ".e2e-dist/main.cjs",
  `--user-data-dir=${data}`,
  "--use-fake-device-for-media-stream",
  "--mute-audio",
  ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
];
async function launch(data: string, more: string[] = [], env: Record<string, string> = {}) {
  const app = await electron.launch({
    args: [...args(data), ...more],
    env: { ...process.env, ...env } as Record<string, string>,
  });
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
    // The made-up microphone beeps once a second, and can be copied and stopped like a real one.
    MediaDevices.prototype.getDisplayMedia = async () => {
      const sound = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false },
      });
      const canvas = document.createElement("canvas");
      canvas.getContext("2d")!.fillRect(0, 0, 10, 10);
      return new MediaStream([...sound.getTracks(), ...canvas.captureStream(3).getTracks()]);
    };
  });
  return app;
}
type Desk = { app: ElectronApplication; card: Page; panel: Page; data: string; token: string };
const CV = `Ada Obi
Platform engineer, Copper Lane, 2019 to 2026
Moved forty services to a new network without stopping sales.
Skills: Terraform, PostgreSQL`;
/** What the app would send itself, as the signed-in person. */
async function asPerson(token: string, method: string, path: string, body: object) {
  const r = await fetch(`${WEB}/api/desk/${path}`, {
    method,
    headers: { "Content-Type": "application/json", "x-recall-desktop": "1", Cookie: `recall_session=${token}` },
    body: JSON.stringify(body),
  });
  expect(r.ok, `${method} ${path}: ${r.status}`).toBe(true);
  return r.status === 204 ? null : r.json();
}
/** Signed in with a cookie, which the sign-in form would stop after a few tries across a whole suite. */
const test = base.extend<{ has: { cv: string; role: string }; desk: Desk }>({
  /** What the person already has. Without a CV or a role, the card must ask before a call. */
  has: [{ cv: CV, role: "Platform engineer" }, { option: true }],
  desk: async ({ has }, use) => {
    const data = mkdtempSync(join(tmpdir(), "recall-desktop-"));
    writeFileSync(join(data, "card.json"), JSON.stringify({ ready: true }));
    const { token } = await person(`hana-${crypto.randomUUID().slice(0, 8)}@example.com`, [STORY]);
    if (has.cv) {
      const made = await asPerson(token, "POST", "cvs", {
        name: "Ada-Obi-CV.txt",
        data: Buffer.from(has.cv).toString("base64"),
      });
      if (has.role) await asPerson(token, "PUT", "cvs/details", { cvId: made.cv.id, role: has.role });
    }
    const first = await launch(data);
    await first.firstWindow();
    await first.evaluate(async ({ session }, value) => {
      await session.defaultSession.cookies.set({
        url: "http://localhost:3110",
        name: "recall_session",
        value,
        httpOnly: true,
        expirationDate: Date.now() / 1000 + 86_400,
      });
      await session.defaultSession.cookies.flushStore();
    }, token);
    await first.close();
    const app = await launch(data);
    const find = () => app.windows().find((w) => w.url().endsWith("card.html"));
    await expect.poll(() => !!find(), { timeout: 20_000 }).toBe(true);
    const side = () => app.windows().find((w) => w.url() === "about:blank");
    await expect.poll(() => !!side()).toBe(true);
    const panel = side()!;
    await use({ app, card: find()!, panel, data, token });
    // A call that a failed test left on holds the app open, and would hold up every test after it.
    const stuck = setTimeout(() => app.process().kill("SIGKILL"), 8_000);
    // A test may have closed it already.
    await app.close().catch(() => undefined);
    clearTimeout(stuck);
    rmSync(data, { recursive: true, force: true });
  },
});
/** The windows a person can see, by title. */
const shown = ({ app }: Desk) =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .filter((w) => w.isVisible())
      .map((w) => w.getTitle()),
  );

test.beforeEach(async () => {
  await turnDesktop(true);
});

const boxes = ({ app }: Desk) =>
  app.evaluate(({ BrowserWindow }) => {
    const of = (t: string) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.isVisible() && w.getTitle() === t)
        ?.getBounds() ?? null;
    return { card: of("Recall answers"), panel: of("Recall panel") };
  });
/** Another app takes the keyboard. Taking it off one of our windows by hand only gives it to the next one on a Mac. */
const pressOutside = ({ app }: Desk) =>
  app.evaluate(async ({ BrowserWindow }) => {
    const ours = BrowserWindow.getAllWindows().filter((w) => /^Recall (answers|panel)$/.test(w.getTitle()));
    for (const w of ours) w.isFocused = () => false;
    ours[0]!.emit("blur");
    await new Promise((r) => setTimeout(r, 250));
    for (const w of ours) delete (w as Partial<typeof w>).isFocused;
  });
const listens = (card: Page) =>
  expect(card.getByText(/Listening to the call|Recall is listening/).first()).toBeVisible({ timeout: 30_000 });
async function end({ card, panel }: Desk) {
  await card.getByRole("button", { name: `End call (${ALT} X)` }).click();
  await panel.getByRole("button", { name: "End call", exact: true }).click();
  await expect(card.getByRole("heading", { name: "Call ended" })).toBeVisible({ timeout: 30_000 });
}

test("after sign-in the cue card opens straight away, with nothing behind it", async ({ desk }) => {
  const { card } = desk;
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await expect(card.getByText(/Platform engineer, with Ada-Obi-CV\.txt/)).toBeVisible();
  await expect(card.getByText(`or press ${ALT} X from any app`)).toBeVisible();
  await expect(card.locator("button.start")).toBeVisible();
  await expect.poll(() => shown(desk)).toEqual(["Recall answers"]);
  await card.screenshot({ path: "test-results/shots/ready.png" });
});

test("every form opens outside the card, and the card never changes size", async ({ desk }) => {
  const { card, panel, app } = desk;
  await expect(card.locator("button.start")).toBeVisible();
  const before = (await boxes(desk)).card!;
  const apart = async () => {
    await expect.poll(async () => (await boxes(desk)).panel).not.toBeNull();
    const b = await boxes(desk);
    expect([b.card!.width, b.card!.height]).toEqual([before.width, before.height]);
    // Both windows have a clear edge of 12 around what is drawn.
    const below = b.panel!.y + 12 >= b.card!.y + b.card!.height - 12;
    const above = b.panel!.y + b.panel!.height - 12 <= b.card!.y + 12;
    expect(below || above).toBe(true);
  };
  for (const name of [/^(Cloud and DevOps|General)/, /^Answer speed/, /^Opacity/, "Help and shortcuts"]) {
    const b = card.getByRole("button", { name }).first();
    await b.click();
    await apart();
    await b.click();
    await expect.poll(async () => (await boxes(desk)).panel).toBeNull();
  }
  // It went back to where it stood, and both windows are kept out of a shared screen alike.
  await expect.poll(async () => (await boxes(desk)).card).toEqual(before);
  await card.getByRole("button", { name: "Help and shortcuts" }).click();
  await apart();
  const kept = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .filter((w) => /^Recall (answers|panel)$/.test(w.getTitle()))
      .map((w) => w.isContentProtected()),
  );
  expect(new Set(kept).size).toBe(1);
  await expect(panel.getByText("Shortcuts, in any app")).toBeVisible();
});

/**
 * The controls on the card that a press cannot reach, because the computer would move the window instead. It reads the
 * areas as the computer does: in the page's order, each one adds to the moving area or takes from it, so a later part
 * can cover an earlier button. A scripted click never meets this.
 */
const covered = (card: Page) =>
  card.evaluate(() => {
    const areas = [...document.querySelectorAll<HTMLElement>("body *")].flatMap((n) => {
      const what = getComputedStyle(n).getPropertyValue("app-region");
      const r = n.getBoundingClientRect();
      return r.width && r.height && (what === "drag" || what === "no-drag") ? [{ what, r }] : [];
    });
    const moves = (x: number, y: number) =>
      areas.filter(({ r }) => x >= r.left && x < r.right && y >= r.top && y < r.bottom).at(-1)?.what === "drag";
    const middle = (n: Element) => {
      const r = n.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2] as const;
    };
    const controls = [...document.querySelectorAll<HTMLElement>(".wrap button, .wrap input, .wrap .z")].filter(
      (n) => n.getBoundingClientRect().width && !n.closest(".drag"),
    );
    return {
      count: controls.length,
      blocked: controls.filter((n) => moves(...middle(n))).map((n) => n.getAttribute("aria-label") || n.className),
      heading: [...document.querySelectorAll("h2")]
        .filter((n) => n.getBoundingClientRect().width)
        .some((n) => moves(...middle(n))),
      grip: moves(...middle(document.querySelector(".drag button")!)),
    };
  });
test("the card moves by any part that is not a control, and every control can be pressed", async ({ desk }) => {
  const { card } = desk;
  await expect(card.locator("button.start")).toBeVisible();
  const ready = await covered(card);
  expect(ready.count).toBeGreaterThan(8);
  expect(ready).toMatchObject({ blocked: [], heading: process.platform === "darwin", grip: true });
  const wrap = card.locator(".wrap");
  const before = await wrap.getAttribute("style");
  await card.getByRole("button", { name: /^(Dark|Light) mode$/ }).click();
  await expect(wrap).not.toHaveAttribute("style", before!);
  await card.locator("button.start").click();
  await listens(card);
  expect((await covered(card)).blocked).toEqual([]);
  await end(desk);
  expect((await covered(card)).blocked).toEqual([]);
});

test("a press outside the card closes the open form and keeps what was typed", async ({ desk }) => {
  const { card, panel } = desk;
  const outside = () => pressOutside(desk);
  const field = card.getByRole("button", { name: /^(Cloud and DevOps|General)/ });
  await field.click();
  await panel.getByRole("tab", { name: /Target job & role/ }).click();
  await panel.getByLabel("Company").fill("Harbour Pay");
  await outside();
  await expect.poll(async () => (await shown(desk)).includes("Recall panel")).toBe(false);
  await expect(card.getByRole("heading", { name: "Ready for Harbour Pay" })).toBeVisible();
  await expect(field).toHaveAttribute("aria-expanded", "false");
  // The other forms too, and with nothing open it does nothing.
  for (const opener of [
    card.getByRole("button", { name: "Help and shortcuts" }),
    card.locator(".chip[aria-expanded]").nth(1),
  ]) {
    await opener.click();
    await expect.poll(async () => (await shown(desk)).includes("Recall panel")).toBe(true);
    await outside();
    await expect.poll(async () => (await shown(desk)).includes("Recall panel")).toBe(false);
  }
  await outside();
  await expect(card.getByRole("heading", { name: "Ready for Harbour Pay" })).toBeVisible();
  // The empty part of the card is outside the form too. It moves the card again once the form is closed.
  const empty = { x: 430, y: 290 };
  for (const opener of [field, card.getByRole("button", { name: "Close Recall" })]) {
    await opener.click();
    await expect.poll(async () => (await shown(desk)).includes("Recall panel")).toBe(true);
    expect(await covered(card)).toMatchObject({ blocked: [], heading: false, grip: true });
    await card.mouse.click(empty.x, empty.y);
    await expect.poll(async () => (await shown(desk)).includes("Recall panel")).toBe(false);
    expect((await covered(card)).heading).toBe(process.platform === "darwin");
  }
  // For the question, a press outside is the same as Cancel.
  await expect(card.locator("button.start")).toBeVisible();
});

test("Start listens on the card, End says the call ended, and how it went shows inside the card", async ({ desk }) => {
  const { card } = desk;
  await card.locator("button.start").click();
  await listens(card);
  // The page that listens stays hidden: the card is still the only window.
  expect((await shown(desk)).filter((t) => t !== "Recall answers" && t !== "AI notes on")).toEqual([]);
  // The bars follow the sound that is heard.
  // The beeps are short, so the highest the bar got is kept.
  await card.evaluate(() => {
    const wrap = document.querySelector<HTMLElement>(".wrap")!;
    const g = globalThis as unknown as { loudest: number };
    g.loudest = 0;
    new MutationObserver(() => (g.loudest = Math.max(g.loudest, Number(wrap.style.getPropertyValue("--u3"))))).observe(
      wrap,
      {
        attributeFilter: ["style"],
      },
    );
  });
  await expect
    .poll(() => card.evaluate(() => (globalThis as unknown as { loudest: number }).loudest), { timeout: 20_000 })
    .toBeGreaterThan(0.3);
  await card.screenshot({ path: "test-results/shots/listening.png" });
  // What the typing key does. The key itself is taken only while a real listener is connected, which there is not here.
  await desk.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.getTitle() === "Recall answers")!;
    win.focus();
    win.webContents.send("card", { press: "type" });
  });
  await expect(card.getByLabel("Ask a question")).toBeFocused();
  await end(desk);
  await card.screenshot({ path: "test-results/shots/ended.png" });
  // What was true while it listened is not left standing.
  await expect(card.getByText("Recall is listening. Your pass time is counting now.")).toHaveCount(0);
  const before = (await boxes(desk)).card!;
  const row = card.locator(".row");
  const names = () => row.getByRole("button").evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")));
  const buttons = await names();
  await card.getByRole("button", { name: "See how it went" }).click();
  await expect(card.getByRole("tab", { name: "How it went" })).toBeVisible();
  // It takes the place of the answer. The card keeps its size and its bottom row, and nothing opens beside it.
  await expect(card.getByLabel("Ask a question")).toBeHidden();
  expect((await boxes(desk)).card).toEqual(before);
  expect(await shown(desk)).not.toContain("Recall panel");
  expect(await names()).toEqual(buttons);
  expect((await covered(card)).blocked).toEqual([]);
  await card.screenshot({ path: "test-results/shots/review.png" });
  await card.getByRole("tab", { name: "Conversation" }).click();
  await expect(card.getByRole("tab", { name: "Conversation" })).toHaveAttribute("aria-selected", "true");
  // The clock in the bottom row shows the list beside it, and hides it again.
  const clock = card.getByRole("button", { name: /^Past calls/ });
  await clock.click();
  await expect(card.getByRole("listitem")).toHaveCount(1);
  expect((await boxes(desk)).card).toEqual(before);
  await card.screenshot({ path: "test-results/shots/review-list.png" });
  await clock.click();
  await expect(card.getByRole("listitem")).toHaveCount(0);
  // A form still opens from the bottom row, and a press outside closes only the form.
  await card.getByRole("button", { name: "Help and shortcuts" }).click();
  await expect.poll(async () => (await boxes(desk)).panel).not.toBeNull();
  await pressOutside(desk);
  await expect.poll(async () => (await boxes(desk)).panel).toBeNull();
  await expect(card.getByRole("tab", { name: "How it went" })).toBeVisible();
  await card.getByRole("button", { name: "Close review" }).click();
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await expect(card.getByLabel("Ask a question")).toBeVisible();
});

test("every way to start counts 3, 2, 1 first, and Cancel starts nothing", async ({ desk }) => {
  const { card, app } = desk;
  const made = () => app.evaluate(() => (globalThis as unknown as { calls: string[] }).calls.length);
  await app.evaluate(({ session }) => {
    const g = globalThis as unknown as { calls: string[] };
    g.calls = [];
    const ask = session.defaultSession.fetch.bind(session.defaultSession);
    session.defaultSession.fetch = (url, init) => {
      if (init?.method === "POST" && String(url).endsWith("/calls")) g.calls.push(String(url));
      return ask(url, init);
    };
  });
  const timer = (n: number) => card.getByRole("timer", { name: `Starting in ${n}` });
  const play = card.locator(".row").getByRole("button", { name: "Start listening" });
  await play.click();
  await expect(timer(3)).toBeVisible();
  await card.screenshot({ path: "test-results/shots/count.png" });
  await expect(timer(2)).toBeVisible();
  // The same button stops it, and so does Cancel, Escape and opening the details.
  await card.locator(".row").getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await card.locator("button.start").click();
  await card.locator(".count").getByRole("button", { name: "Cancel" }).click();
  await card.locator("button.start").click();
  await expect(timer(3)).toBeVisible();
  await card.keyboard.press("Escape");
  await expect(card.locator("button.start")).toBeVisible();
  const field = card.getByRole("button", { name: /^(Cloud and DevOps|General)/ });
  await card.locator("button.start").click();
  await field.click();
  await expect(card.locator("button.start")).toBeVisible();
  await field.click();
  // So does looking at past calls.
  await card.locator("button.start").click();
  await card.getByRole("button", { name: /^Past calls/ }).click();
  await new Promise((r) => setTimeout(r, 3500));
  await card.getByRole("button", { name: "Close review" }).click();
  await expect(card.locator("button.start")).toBeVisible();
  expect(await made()).toBe(0);
  // The shortcut counts too, and pressing it twice starts one call.
  await app.evaluate(() => {
    const press = (globalThis as unknown as { pressed: Record<string, () => void> }).pressed["Alt+X"]!;
    press();
    press();
  });
  for (const n of [3, 2, 1]) await expect(timer(n)).toBeVisible();
  await listens(card);
  expect(await made()).toBe(1);
  await end(desk);
});

test("close asks first: Hide it keeps Recall and its shortcut, and minimize leaves a small bar", async ({ desk }) => {
  const { card, panel, app } = desk;
  const close = card.getByRole("button", { name: "Close Recall" });
  await close.click();
  await expect(panel.getByRole("heading", { name: "Close Recall?" })).toBeVisible();
  await panel.screenshot({ path: "test-results/shots/close.png" });
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect.poll(() => shown(desk)).toEqual(["Recall answers"]);
  await close.click();
  await panel.getByRole("button", { name: "Hide it" }).click();
  await expect.poll(() => shown(desk)).toEqual([]);
  // The first press of the shortcut brings it back. It does not start a call by itself.
  await app.evaluate(() => (globalThis as unknown as { pressed: Record<string, () => void> }).pressed["Alt+X"]!());
  await expect.poll(() => shown(desk)).toEqual(["Recall answers"]);
  await expect(card.locator("button.start")).toBeVisible();
  await expect(card.getByRole("timer")).toHaveCount(0);
  await card.getByRole("button", { name: /^Minimize/ }).click();
  await expect(card.getByRole("button", { name: /^Open the card/ })).toBeVisible();
  await expect.poll(async () => (await boxes(desk)).card!.height).toBeLessThan(100);
  await card.getByRole("button", { name: /^Open the card/ }).click();
  await expect(card.locator("button.start")).toBeVisible();
  // What the minimize key sends, both ways.
  const fold = () =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.getTitle() === "Recall answers")!
        .webContents.send("card", { press: "fold" }),
    );
  await fold();
  await expect(card.locator("button.start")).toBeHidden();
  await fold();
  await expect(card.locator("button.start")).toBeVisible();
  await close.click();
  const gone = app.waitForEvent("close");
  await panel
    .getByRole("button", { name: "Close Recall" })
    .click()
    .catch(() => undefined);
  await gone;
});

test("started with the computer, the shortcut shows the card at once, even when Recall's server is slow", async ({
  desk,
}) => {
  await desk.app.close();
  const app = await launch(desk.data, ["--waiting"], { RECALL_SLOW: "1" });
  try {
    const now = { ...desk, app };
    await expect
      .poll(() => app.evaluate(() => "Alt+X" in (globalThis as unknown as { pressed: object }).pressed))
      .toBe(true);
    expect(await shown(now)).toEqual([]);
    await app.evaluate(() => (globalThis as unknown as { pressed: Record<string, () => void> }).pressed["Alt+X"]!());
    await expect.poll(() => shown(now), { timeout: 5_000 }).toEqual(["Recall answers"]);
  } finally {
    await app.close();
  }
});

test("the installed app starts with the computer by itself, and says so once", async ({ desk }) => {
  await desk.app.close();
  const did = (app: ElectronApplication) =>
    app.evaluate(() => {
      const g = globalThis as unknown as { logins: object[]; notes: string[] };
      return { logins: g.logins, notes: g.notes };
    });
  const first = await launch(desk.data, [], { RECALL_INSTALLED: "1" });
  try {
    await expect
      .poll(() => did(first), { timeout: 20_000 })
      .toEqual({ logins: [{ openAtLogin: true, args: ["--waiting"] }], notes: [`${ALT} X now works in any app`] });
  } finally {
    await first.close();
  }
  // Switched off by the person since then: it is never switched on again.
  const again = await launch(desk.data, [], { RECALL_INSTALLED: "1" });
  try {
    await expect.poll(() => shown({ ...desk, app: again }), { timeout: 20_000 }).toEqual(["Recall answers"]);
    await new Promise((r) => setTimeout(r, 1_000));
    expect(await did(again)).toEqual({ logins: [], notes: [] });
  } finally {
    await again.close();
  }
});

test("close during a call asks, saves the call, then closes the app", async ({ desk }) => {
  const { card, panel, app, token } = desk;
  await card.locator("button.start").click();
  await listens(card);
  await card.getByRole("button", { name: "Close Recall" }).click();
  await expect(panel.getByRole("heading", { name: "End this call and close Recall?" })).toBeVisible();
  await panel.screenshot({ path: "test-results/shots/close-call.png" });
  await panel.getByRole("button", { name: "Keep my call going" }).click();
  await listens(card);
  await card.getByRole("button", { name: "Close Recall" }).click();
  const gone = app.waitForEvent("close", { timeout: 30_000 });
  await panel
    .getByRole("button", { name: "End and close" })
    .click()
    .catch(() => undefined);
  await gone;
  const calls = await (
    await fetch(`${WEB}/api/desk/calls?page=1`, {
      headers: { "x-recall-desktop": "1", Cookie: `recall_session=${token}` },
    })
  ).json();
  expect(calls.items).toHaveLength(1);
  expect(calls.items[0].ended).toBe(true);
});

test("call details go into the call, come back for the next one without the company, and a call can be deleted", async ({
  desk,
}) => {
  const { card, panel } = desk;
  const field = card.getByRole("button", { name: /^(Cloud and DevOps|General)/ });
  await expect(card.getByText(/Platform engineer, with/)).toBeVisible();
  await field.click();
  await expect(panel.getByText("Before your meeting")).toBeVisible();
  await expect(panel.getByLabel("Your full name")).toHaveValue("Ada Obi");
  await expect(panel.getByText("No CV, only my memory")).toHaveCount(0);
  await panel.getByRole("tab", { name: /Target job & role/ }).click();
  await panel.getByLabel("Company").fill("Harbour Pay");
  // Cancel puts back what was saved.
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await field.click();
  await panel.getByRole("tab", { name: /Target job & role/ }).click();
  await expect(panel.getByLabel("Company")).toHaveValue("");
  await panel.getByLabel("Company").fill("Harbour Pay");
  await panel.getByLabel(/Job responsibilities/).fill("Skills: PostgreSQL, Kubernetes");
  await panel.screenshot({ path: "test-results/shots/details.png" });
  // The topics come from the CV and the job.
  await panel.getByRole("tab", { name: /Interview focus area/ }).click();
  await expect(panel.getByRole("button", { name: "Kubernetes" })).toBeVisible();
  await panel.getByRole("button", { name: "Kubernetes" }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(card.getByRole("heading", { name: "Ready for Harbour Pay" })).toBeVisible();
  await card.locator("button.start").click();
  await listens(card);
  await end(desk);
  await card.getByRole("button", { name: "See how it went" }).click();
  await expect(card.getByRole("heading", { name: "Platform engineer, Harbour Pay" })).toBeVisible();
  await card.getByRole("button", { name: "Delete this call" }).click();
  await card.getByRole("button", { name: "Delete call" }).click();
  await expect(card.getByRole("heading", { name: "Platform engineer, Harbour Pay" })).toBeHidden();
  await expect(card.getByText("Call deleted")).toBeVisible();
  await expect(card.getByText("Your calls show here once they end")).toBeVisible();
  await card.getByRole("button", { name: "Close review" }).click();
  // A new call keeps the role, never the company.
  await expect(card.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  await card.locator("button.start").click();
  await listens(card);
  // The same window all along. It used to be replaced at the start of every call after the first.
  await new Promise((r) => setTimeout(r, 1500));
  expect(card.isClosed()).toBe(false);
  // During a call past calls open beside the card, so they never cover an answer.
  await card.getByRole("button", { name: /^Past calls/ }).click();
  await expect(panel.getByText("Past calls", { exact: true }).first()).toBeVisible();
  await expect(card.getByLabel("Ask a question")).toBeVisible();
  await card.getByRole("button", { name: /^Past calls/ }).click();
  await end(desk);
  await card.getByRole("button", { name: "See how it went" }).click();
  await expect(card.getByRole("heading", { name: "Platform engineer", exact: true })).toBeVisible();
  // A new call starts from here as well.
  await card.getByRole("button", { name: "Start a new call" }).click();
  await listens(card);
  await end(desk);
});

test.describe("with no CV yet", () => {
  test.use({ has: { cv: "", role: "" } });
  test("Start and Alt X ask for a CV, and the call starts once the CV and role are there", async ({ desk }) => {
    const { card, panel, app } = desk;
    await expect(card.locator("button.start")).toBeVisible();
    await app.evaluate(() => (globalThis as unknown as { pressed: Record<string, () => void> }).pressed["Alt+X"]!());
    await expect(panel.getByText("Add your CV to start. Every answer comes from it.")).toBeVisible();
    await panel.screenshot({ path: "test-results/shots/need-cv.png" });
    const choose = panel.waitForEvent("filechooser");
    await panel
      .getByText(/^Upload/)
      .first()
      .click();
    await (await choose).setFiles({ name: "Ada-Obi-CV.txt", mimeType: "text/plain", buffer: Buffer.from(CV) });
    await expect(panel.getByText("Ada-Obi-CV.txt").first()).toBeVisible();
    // The role came from the CV, so nothing else is asked.
    await panel.getByRole("button", { name: "Save and start" }).click();
    await listens(card);
    await end(desk);
  });
});

test.describe("with a CV that names no role", () => {
  test.use({ has: { cv: "Ada Obi. I like long walks, good bread and the sea. I read a lot of books.", role: "" } });
  test("Start asks only for the role, then starts", async ({ desk }) => {
    const { card, panel } = desk;
    await card.locator("button.start").click();
    await expect(panel.getByText("Add the role to start")).toBeVisible();
    await panel.screenshot({ path: "test-results/shots/need-role.png" });
    // Not without it.
    await panel.getByRole("button", { name: "Save and start" }).click();
    await expect(panel.getByText("Add the role to start")).toBeVisible();
    await panel.getByLabel("Role").first().fill("Baker");
    await panel.getByRole("button", { name: "Save and start" }).click();
    await listens(card);
    await end(desk);
  });
});

test("the pass page opens in the browser, never in the app", async ({ desk }) => {
  const { card, panel, app } = desk;
  const chip = card.locator("button.pass");
  test.skip(!(await chip.isVisible()), "This test person's time is not counted, so there is no pass bar");
  await chip.click();
  await panel.getByRole("button", { name: /Buy more pass|Buy a pass/ }).click();
  await panel.getByRole("button", { name: "Open the pass page" }).click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened))
    .toEqual([`${WEB}/plan`]);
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
