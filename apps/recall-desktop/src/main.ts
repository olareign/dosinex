import { CARD_PRESSES, type CardPress, type CardView, FromPage, type ToPage } from "@dosinex/recall/extension";
import { SPEEDS, type Speed } from "@dosinex/recall";
import { DESKTOP_SCHEME, readDesktopCode, readDesktopReturn } from "@dosinex/recall/desktop";
import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  screen,
  session,
  shell,
  systemPreferences,
  Tray,
  type WebFrameMain,
} from "electron";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Desk, DeskPass, Details, Said, ToDesk } from "./desk";
import type { CardPlace } from "../../recall-extension/src/store";
import {
  type Box,
  APP_MARK,
  CARD_HEIGHT,
  CARD_WIDTH,
  inApp,
  START,
  cornerOf,
  keepsOut,
  onScreen,
  quickAt,
  readKept,
  shaped,
  panelAt,
  type PanelSide,
  type PanelSize,
  sized,
  type Toast,
  toastAt,
  toastFor,
  whereTo,
} from "./rules";
import { type Asking, isDoor, newAsk, signInAddress } from "./door";
import type { Allowed, DoorAsk, DoorState, SetupAsk, WelcomeView } from "./welcome-bridge";
import { inTheMiddle, readRelease, saveChecked } from "./update";

/*
 * Recall's website in its own window, with two things a browser cannot give it: the sound of any app without a question
 * each time, and an answer card above every other app. Listening, answers and remarks all stay the website's work.
 */

const MAC = process.platform === "darwin";
const file = (name: string) => join(import.meta.dirname, name);
/** Under a page until it has drawn itself. */
const ground = () => (nativeTheme.shouldUseDarkColors ? "#0f1024" : "#f7f6fb");
const safe = { contextIsolation: true, sandbox: true, nodeIntegration: false } as const;

let home: BrowserWindow | null = null;
let card: BrowserWindow | null = null;
let view: CardView | null = null;
/** The small "AI notes on" window that people the screen is shared with always see. */
let tag: BrowserWindow | null = null;
let tagShows = false;
/** Whether they see the card too. Every call starts with no. */
let othersSee = false;
/** The card is asking whether to end the call. Nobody else sees that, whatever they may see of the card. */
let asking = false;
/** The person put the card away with its shortcut. The call goes on, and so does the tag. */
let away = false;

// ── What is kept on this computer: the card's place, and how the app waits in the background ──

const keptIn = () => join(app.getPath("userData"), "card.json");
let kept = readKept(null);
function recallKept(): void {
  try {
    kept = readKept(JSON.parse(readFileSync(keptIn(), "utf8")));
  } catch {
    // The first time, or a damaged file. The usual place is fine.
  }
}
function keep(change: Partial<typeof kept>): void {
  kept = { ...kept, ...change };
  try {
    writeFileSync(keptIn(), JSON.stringify(kept));
  } catch (err) {
    console.warn("[recall] the card's place was not kept:", err instanceof Error ? err.message : "unknown");
  }
}

// ── The card ────────────────────────────────────────────────────────────────

const areaOf = (b: Box): Box => screen.getDisplayMatching(b).workArea;
const toCard = (m: ToDesk) => card?.webContents.send("card", m);
const others = () =>
  view?.hide ? { see: othersSee, sure: keepsOut(process.platform, process.getSystemVersion()) } : undefined;

/** On top of every app, full-screen ones too, without being an app window of its own. */
const FLOATS = {
  // On a Mac a panel floats above full-screen apps, and pressing it leaves the call in front.
  ...(MAC && { type: "panel" }),
  frame: false,
  transparent: true,
  hasShadow: false,
  resizable: false,
  maximizable: false,
  minimizable: false,
  fullscreenable: false,
  skipTaskbar: true,
  alwaysOnTop: true,
  acceptFirstMouse: true,
  show: false,
} as const;
function locked(win: BrowserWindow): void {
  win.setAlwaysOnTop(true, "screen-saver");
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}

/** The card is only ever left out of a shared screen while the tag is on it, saying that Recall is in use. */
function guard(): void {
  if (!card || !view) return;
  const out = view.hide && (!othersSee || asking) && tagShows;
  // Still out from the call before, and the tag is on its way: a new window now would only flicker.
  if (card.isContentProtected() && view.hide && !othersSee && tag && !tagShows) return;
  card.setContentProtection(out);
  panel?.setContentProtection(out);
  if (out || !card.isContentProtected()) return;
  // macOS 26 does not let a window back in once it was left out, so a new one takes its place.
  const was = card;
  const box = was.getBounds();
  openCard(box);
  was.destroy();
}
/** The tag follows the card to another screen, since that may be the shared one, and never leaves it. */
function keepTagNear(): void {
  if (!tag || !card) return;
  const now = tag.getBounds();
  const to = onScreen(now, areaOf(card.getBounds()));
  if (to.x !== now.x || to.y !== now.y) tag.setBounds(to);
}
function openTag(): void {
  const area = screen.getDisplayNearestPoint(kept.at ?? screen.getCursorScreenPoint()).workArea;
  const size = { width: 104, height: 26 };
  const win = new BrowserWindow({
    ...{ ...size, x: Math.round(area.x + (area.width - size.width) / 2), y: area.y + 12 },
    ...FLOATS,
    title: "AI notes on",
    focusable: false,
    webPreferences: safe,
  });
  tag = win;
  locked(win);
  win.webContents.once("did-finish-load", () => {
    if (win.isDestroyed()) return;
    win.showInactive();
    tagShows = true;
    keepTagNear();
    guard();
    drawToast();
  });
  win.on("moved", keepTagNear);
  win.on("closed", () => {
    if (tag !== win) return;
    tag = null;
    tagShows = false;
    // Until the next word from the page brings it back, everybody sees the card.
    guard();
    drawToast();
  });
  // Without a tag the card is not left out either: closing it says so.
  win.webContents.once("did-fail-load", () => win.destroy());
  void win.loadFile(file("tag.html"));
}
function closeTag(): void {
  const was = tag;
  tag = null;
  tagShows = false;
  was?.destroy();
}

// ── The corner alert: time left and the connection, while the tag is up ──────

let toast: BrowserWindow | null = null;
let toastSays: Toast | null = null;
let toastWidth = 220;
/** Listening came back a moment ago, so the alert says so for three seconds. */
let backUntil = 0;
let backLater: NodeJS.Timeout | undefined;
let wasTrouble = false;
/** The app is moving it to follow the card. Only the person's own drag is kept. */
let placing = false;
const toastWanted = (): Toast | null =>
  view?.hide && tagShows && !away && card ? toastFor(view, Date.now() < backUntil) : null;
function placeToast(): void {
  if (!toast || !card) return;
  placing = true;
  toast.setBounds(toastAt(card.getBounds(), toastWidth, kept.toast, areaOf(card.getBounds())));
  setTimeout(() => (placing = false), 80);
}
function drawToast(): void {
  const want = toastWanted();
  if (!want) return closeToast();
  toastSays = want;
  if (toast) toast.webContents.send("toast", want);
  else openToast();
}
function openToast(): void {
  if (!card) return;
  const win = new BrowserWindow({
    ...toastAt(card.getBounds(), toastWidth, kept.toast, areaOf(card.getBounds())),
    title: "Recall alert",
    ...FLOATS,
    webPreferences: { ...safe, preload: file("toast-bridge.cjs") },
  });
  toast = win;
  locked(win);
  // Never in a shared screen, whatever others may see of the card. It only shows while the tag says Recall is on.
  win.setContentProtection(true);
  win.webContents.once("did-finish-load", () => {
    if (win.isDestroyed() || toast !== win) return;
    win.webContents.send("toast", toastSays);
    win.showInactive();
  });
  win.on("moved", () => {
    if (placing || !card || toast !== win) return;
    const t = win.getBounds();
    const c = card.getBounds();
    keep({ toast: { dx: t.x - (c.x + c.width), dy: t.y - (c.y + c.height) } });
  });
  win.on("closed", () => {
    if (toast === win) toast = null;
  });
  void win.loadFile(file("toast.html"));
}
function closeToast(): void {
  const was = toast;
  toast = null;
  toastSays = null;
  was?.destroy();
}
ipcMain.on("toast", (e, act: unknown) => {
  if (!toast || e.sender !== toast.webContents) return;
  if (act === "buy") void shell.openExternal(`${__RECALL_URL__}/plan`);
  else if (act === "again" && view?.lost) press("again");
});
ipcMain.on("toast-wide", (e, width: unknown) => {
  if (!toast || e.sender !== toast.webContents || typeof width !== "number" || !Number.isFinite(width)) return;
  toastWidth = Math.round(Math.min(Math.max(width, 120), 420));
  placeToast();
});

// ── The panel beside the card: a window of its own, so opening a form never changes the card ──

/** The card's page opens it once and draws into it. It waits, hidden, until something is open. */
let panel: BrowserWindow | null = null;
let panelSize: PanelSize | null = null;
let panelSide: PanelSide = "below";
/** Where the card stood before it slid to make room, and where it slid to. */
let stood: { x: number; y: number } | null = null;
let slid: { x: number; y: number } | null = null;

function placePanel(slide: boolean): void {
  if (!card || !panel || !panelSize) return;
  const now = card.getBounds();
  const to = panelAt(now, panelSize, areaOf(now), panelSide, slide);
  panelSide = to.side;
  if (to.card.y !== now.y) {
    stood ??= { x: now.x, y: now.y };
    slid = { x: to.card.x, y: to.card.y };
    card.setBounds(to.card);
  }
  toCard({ most: to.most });
  panel.setBounds(to.box);
}
function closePanel(): void {
  panelSize = null;
  panelSide = "below";
  panel?.hide();
  if (stood && card) card.setBounds({ ...card.getBounds(), ...stood });
  stood = slid = null;
}
ipcMain.on("panel", (e, size: unknown, ask: unknown) => {
  if (!card || !panel || e.sender !== card.webContents) return;
  if (size === null) return closePanel();
  const s = size as Partial<PanelSize>;
  const all = [s.x, s.w, s.h];
  if (!all.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 4000)) return;
  panelSize = { x: s.x!, w: s.w!, h: s.h! };
  placePanel(true);
  panel.setContentProtection(card.isContentProtected());
  if (away) return;
  if (ask === true) {
    panel.show();
    panel.focus();
  } else if (!panel.isVisible()) panel.showInactive();
});

/** A press outside closes the open form. Going between the card and its form also blurs one of them, so it waits a moment. */
function pressedAway(): void {
  setTimeout(() => {
    if (panelSize && !card?.isFocused() && !panel?.isFocused()) toCard({ press: "away" });
  }, 120);
}
/** Folded down to its bar. A new card always opens whole. */
let folded = false;
const fitted = (b: Box): Box => (kept.size ? shaped(b, kept.size, areaOf(b)) : b);
function openCard(place?: Box): void {
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const size = { x: 0, y: 0, width: CARD_WIDTH, height: CARD_HEIGHT };
  const from = kept.at ? { ...size, ...kept.at } : cornerOf(size, kept.place, area);
  const win = new BrowserWindow({
    ...fitted(place ?? onScreen(from, kept.at ? areaOf(from) : area)),
    title: "Recall answers",
    ...FLOATS,
    webPreferences: { ...safe, preload: file("overlay.cjs"), backgroundThrottling: false },
  });
  card = win;
  folded = false;
  locked(win);
  win.on("blur", pressedAway);
  win.webContents.setWindowOpenHandler(({ url, frameName }) =>
    url === "about:blank" && frameName === "recall-panel"
      ? {
          action: "allow",
          overrideBrowserWindowOptions: {
            ...FLOATS,
            title: "Recall panel",
            webPreferences: { ...safe, backgroundThrottling: false },
          },
        }
      : { action: "deny" },
  );
  win.webContents.on("did-create-window", (made) => {
    panel = made;
    panelSize = null;
    stood = slid = null;
    locked(made);
    made.on("blur", pressedAway);
    made.setContentProtection(win.isContentProtected());
    made.on("closed", () => {
      if (panel === made) panel = null;
    });
    win.once("closed", () => made.isDestroyed() || made.destroy());
  });
  win.webContents.once("did-finish-load", () => {
    if (win.isDestroyed()) return;
    if (desk) toCard(deskNote(desk));
    void lastDetails();
    if (view) toCard({ view, place: kept.place, app: true, others: others(), sized: kept.size !== null });
    else if (endedCall) toCard({ ended: endedCall });
    guard();
    // Without taking the keyboard from the call.
    if (!away) win.showInactive();
  });
  // On Windows "moved" comes once, when the card is let go. The panel follows it all the way.
  win.on("move", () => placePanel(false));
  win.on("moved", () => {
    const { x, y } = win.getBounds();
    // Sliding to make room for a panel is not the person choosing a place.
    if (!slid || slid.x !== x || slid.y !== y) {
      stood = slid = null;
      keep({ at: { x, y } });
    }
    keepTagNear();
    placeToast();
  });
  win.on("closed", () => {
    if (card === win) card = null;
  });
  void win.loadFile(file("card.html"));
}
function show(next: CardView | null): void {
  const first = !view;
  // A new answer may have used a free screenshot, so the pass on the card is asked for again.
  const answered = !!next?.id && !!view && next.id !== view.id;
  view = next;
  if (answered) void refreshDesk();
  const trouble = !!next && (next.broken || next.lost);
  if (wasTrouble && next && !trouble) {
    backUntil = Date.now() + 3000;
    clearTimeout(backLater);
    backLater = setTimeout(drawToast, 3100);
  }
  wasTrouble = trouble;
  if (first) othersSee = asking = away = false;
  keys();
  if (first === !!next) drawTray();
  // The call has begun, so the small window that started it is done.
  if (next) {
    closeQuick();
    if (startLate) clearTimeout(startLate);
    startLate = null;
  }
  if (!next?.hide) closeTag();
  else if (!tag) openTag();
  guard();
  if (next && first) {
    callFrom = Date.now();
    endedCall = null;
  }
  if (!next && !first) {
    // The card stays. When End was pressed, the page is still saving the call: its word comes next.
    lastCall = callId ? { seconds: Math.round((Date.now() - callFrom) / 1000), id: callId } : null;
    if (!endPressed) toCard({ phase: "ready" });
    void refreshDesk();
  } else if (next && !card) openCard();
  else if (next) toCard({ view: next, place: undefined, app: true, others: others() });
  drawToast();
}

function letOthers(see: boolean): void {
  if (!view) return;
  othersSee = see;
  guard();
  toCard({ view, place: undefined, app: true, others: others() });
}
/** Puts the card away, or brings it back, while the call goes on. */
function putAway(to: boolean): void {
  if (!view || !card) return;
  away = to;
  if (away) {
    panel?.hide();
    card.hide();
  } else {
    card.showInactive();
    if (panelSize) panel?.showInactive();
  }
  drawToast();
  drawTray();
}
/** They asked to close Recall during a call, so it closes as soon as the call is saved. */
let closeAfter = false;
/** Close on the card, which already asked. A call is ended and saved first. */
function closeApp(): void {
  if (view) {
    closeAfter = true;
    return press("end");
  }
  leaving = true;
  app.quit();
}
/** Brings the card up to ask something only this person sees. */
function askOnCard(what: "end" | "others"): void {
  if (!card) return;
  putAway(false);
  card.show();
  card.focus();
  toCard({ ask: what });
}

ipcMain.on("card", (e, m: unknown) => {
  if (!card || e.sender !== card.webContents || typeof m !== "object" || m === null) return;
  const c = m as Partial<{
    card: CardPress;
    language: string;
    typed: string;
    place: CardPlace;
    others: boolean;
    asking: boolean;
    size: { w: number; h: number } | null;
    small: boolean;
    speed: Speed;
    field: string;
    open: "plan" | "calls" | "call";
    id: string;
    start: true;
    quit: true;
    hide: true;
    theme: "light" | "dark";
    list: "cvs";
    brief: string;
    upload: { name: string; data: string; replaces?: string };
    details: Details;
    keep: boolean;
    topics: { key: string; id: string; job: string };
    pastPage: number;
    pastOpen: string;
    pastDelete: string;
  }>;
  if (typeof c.pastPage === "number" && Number.isInteger(c.pastPage) && c.pastPage >= 1 && c.pastPage <= 1000)
    void pastPage(c.pastPage);
  if (typeof c.pastOpen === "string" && UUID.test(c.pastOpen)) void pastOpen(c.pastOpen);
  if (typeof c.pastDelete === "string" && UUID.test(c.pastDelete)) void pastDelete(c.pastDelete);
  if (c.list === "cvs") void listCvs();
  if (typeof c.brief === "string" && UUID.test(c.brief)) void cvBrief(c.brief);
  if (c.upload && typeof c.upload.name === "string" && typeof c.upload.data === "string") void uploadCv(c.upload);
  if (c.details && typeof c.details === "object" && !view) {
    details = cleanDetails(c.details);
    if (c.keep === true) void keepDetails();
  }
  if (c.topics && typeof c.topics.id === "string" && UUID.test(c.topics.id)) void readTopics(c.topics);
  if (c.start === true) void startCall();
  if (c.quit === true) closeApp();
  if (c.hide === true && !view) {
    closePanel();
    card.hide();
  }
  if (c.theme === "light" || c.theme === "dark") keep({ theme: c.theme });
  if (c.open === "call" && typeof c.id === "string" && /^[0-9a-f-]{36}$/.test(c.id))
    void shell.openExternal(`${__RECALL_URL__}/past/${c.id}`);
  if (typeof c.speed === "string" && !view && SPEEDS.includes(c.speed)) nextSpeed = c.speed;
  if (c.place) {
    const { x, y } = c.place;
    // The slider and the arrow keys both report the place. Only the arrows change the corner.
    if (x !== kept.place.x || y !== kept.place.y) {
      const now = card.getBounds();
      card.setBounds(cornerOf(now, { x, y }, areaOf(now)));
    }
    keep({ place: c.place });
  }
  if (typeof c.others === "boolean") letOthers(c.others);
  if (typeof c.language === "string" && view?.langs.some((l) => l.name === c.language)) tell({ language: c.language });
  if (typeof c.typed === "string" && c.typed.trim()) tell({ typed: c.typed.trim().slice(0, 500) });
  if (typeof c.speed === "string" && view?.speed && SPEEDS.includes(c.speed)) tell({ speed: c.speed });
  if (typeof c.field === "string" && view?.fields.length)
    tell({ field: c.field.replace(/\s+/g, " ").trim().slice(0, 60) });
  if (c.open === "plan") {
    void shell.openExternal(`${__RECALL_URL__}/plan`);
    watchPass();
  }
  if (c.size === null) {
    keep({ size: null });
    card.setBounds(onScreen({ ...card.getBounds(), width: CARD_WIDTH }, areaOf(card.getBounds())));
  } else if (c.size && Number.isFinite(c.size.w) && Number.isFinite(c.size.h)) {
    const now = shaped(card.getBounds(), c.size, areaOf(card.getBounds()));
    keep({ size: { w: now.width, h: now.height } });
    card.setBounds(now);
  }
  if (typeof c.small === "boolean") folded = c.small;
  if (c.small === false) card.setBounds(fitted(card.getBounds()));
  if (typeof c.asking === "boolean") {
    asking = c.asking;
    guard();
  }
  if (c.card && CARD_PRESSES.includes(c.card)) press(c.card);
});
ipcMain.on("tall", (e, height: unknown, width: unknown) => {
  if (!card || e.sender !== card.webContents || typeof height !== "number" || !Number.isFinite(height)) return;
  // The person chose the size. A report from before their last change would put the card back.
  if (kept.size && !folded) return;
  const now = card.getBounds();
  const wide =
    typeof width === "number" && Number.isFinite(width)
      ? Math.round(Math.min(Math.max(width + 24, 200), CARD_WIDTH))
      : now.width;
  card.setBounds(sized({ ...now, width: wide }, height, areaOf(now)));
});

// ── The card before a call: who is in, their pass, and Start ───────────────

const UUID = /^[0-9a-f-]{36}$/;
const NO_DETAILS: Details = {
  name: "",
  cvId: null,
  summary: "",
  field: "",
  role: "",
  company: "",
  job: "",
  topics: [],
  more: "",
};
/** What the card's three steps hold. Only in memory here: Recall keeps them for the next call, never this computer. */
let details: Details = NO_DETAILS;
const line = (v: unknown, most: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, most) : "");
const block = (v: unknown, most: number) => (typeof v === "string" ? v.trim().slice(0, most) : "");
function cleanDetails(d: Partial<Details>): Details {
  return {
    name: line(d.name, 120),
    cvId: typeof d.cvId === "string" && UUID.test(d.cvId) ? d.cvId : null,
    summary: block(d.summary, 4000),
    field: line(d.field, 40),
    role: line(d.role, 160),
    company: line(d.company, 160),
    job: block(d.job, 8000),
    topics: Array.isArray(d.topics)
      ? d.topics
          .map((t) => line(t, 80))
          .filter(Boolean)
          .slice(0, 20)
      : [],
    more: block(d.more, 1000),
  };
}
/** What goes into the call's "about" on Recall, so answers follow the job and the topics. */
function aboutOf(d: Details): string {
  const focus = [...d.topics, d.more].filter(Boolean).join(", ");
  return [
    d.name && `My name: ${d.name}`,
    d.job && `Job responsibilities and description:\n${d.job}`,
    focus && `Interview focus: ${focus}`,
    d.summary && `Summary of my CV, checked by me:\n${d.summary}`,
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 20_000);
}
/** Past calls, read through the app's own route. Recall checks that each one is theirs. */
const OFFLINE = "Recall did not answer. Check your connection and try again.";
async function pastPage(page: number): Promise<void> {
  try {
    const answer = await askDesk(`calls?page=${page}`);
    if (answer.ok) return toCard({ past: (await answer.json()) as never });
    toCard({ pastFailed: "Your past calls could not be shown. Try again in a moment." });
  } catch {
    toCard({ pastFailed: OFFLINE });
  }
}
async function pastOpen(id: string): Promise<void> {
  try {
    const answer = await askDesk(`calls/${id}`);
    if (answer.ok) return toCard({ pastCall: (await answer.json()) as never });
    toCard({
      pastFailed: answer.status === 404 ? "That call is no longer here." : "That call could not be opened. Try again.",
    });
  } catch {
    toCard({ pastFailed: OFFLINE });
  }
}
async function pastDelete(id: string): Promise<void> {
  try {
    const answer = await askDesk(`calls/${id}`, { method: "DELETE" });
    if (answer.ok || answer.status === 404) return toCard({ deleted: id });
    tellCard({
      good: false,
      title: "The call wasn't deleted",
      text: "Recall couldn't delete it just now. Try again in a moment.",
    });
  } catch {
    tellCard({ good: false, title: "The call wasn't deleted", text: OFFLINE });
  }
}
async function lastDetails(): Promise<void> {
  try {
    const answer = await askDesk("cvs/details");
    if (!answer.ok) return toCard({ last: null });
    details = cleanDetails((await answer.json()) as Partial<Details>);
    toCard({ last: details });
  } catch {
    // Offline for now. The card fills in from the CV, or asks.
    toCard({ last: null });
  }
}
/** For the next call. A failure here never stops this one. */
async function keepDetails(): Promise<void> {
  const { company: _, ...rest } = details;
  try {
    const answer = await askDesk("cvs/details", { method: "PUT", body: rest });
    if (!answer.ok) console.warn("[recall] the call details were not kept:", answer.status);
  } catch {
    console.warn("[recall] the call details were not kept: no answer");
  }
}
async function readTopics(t: { key: string; id: string; job: string }): Promise<void> {
  const key = String(t.key);
  try {
    const answer = await askDesk(`cvs/${t.id}/topics`, { method: "POST", body: { job: block(t.job, 8000) } });
    const said = (await answer.json().catch(() => null)) as { topics?: unknown } | null;
    const list =
      answer.ok && Array.isArray(said?.topics) ? said.topics.filter((x): x is string => typeof x === "string") : null;
    toCard({ topics: { key, list } });
  } catch {
    toCard({ topics: { key, list: null } });
  }
}
async function listCvs(): Promise<void> {
  try {
    const answer = await askDesk("cvs");
    if (answer.ok) toCard({ cvs: (await answer.json()) as never });
    else toCard({ cvs: null });
  } catch {
    toCard({ cvs: null });
  }
}
async function cvBrief(id: string): Promise<void> {
  try {
    const answer = await askDesk(`cvs/${id}/brief`);
    const said = (await answer.json().catch(() => null)) as Record<string, unknown> | null;
    if (answer.ok && said) return toCard({ brief: { id, brief: said as never } });
    toCard({
      brief: {
        id,
        failed:
          typeof said?.message === "string" ? said.message : "This CV could not be read. It may be a scanned picture.",
      },
    });
  } catch {
    toCard({ brief: { id, failed: "Recall did not answer. Check your connection and try again." } });
  }
}
async function uploadCv(file: { name: string; data: string; replaces?: string }): Promise<void> {
  try {
    const answer = await askDesk("cvs", {
      method: "POST",
      body: {
        name: file.name.slice(0, 200),
        data: file.data,
        ...(typeof file.replaces === "string" && UUID.test(file.replaces) && { replaces: file.replaces }),
      },
    });
    const said = (await answer.json().catch(() => null)) as { cv?: unknown; message?: unknown } | null;
    if (answer.ok && said?.cv) {
      toCard({ uploaded: said.cv as never });
      return void listCvs();
    }
    toCard({ uploadFailed: typeof said?.message === "string" ? said.message : "That CV was not saved. Try again." });
  } catch {
    toCard({ uploadFailed: "Recall did not answer. Check your connection and try again." });
  }
}

let desk: Desk | null = null;
/** The speed picked on the card for the next call. */
let nextSpeed: Speed | null = null;
/** The call this app started last, when it started listening, and whether its page said it ended. */
let callId: string | null = null;
let callFrom = 0;
let endPressed = false;
let lastCall: { seconds: number; id: string } | null = null;
let endedCall: { seconds: number; id: string } | null = null;
let startLate: NodeJS.Timeout | null = null;

const deskNote = (d: Desk): ToDesk => ({
  desk: { ...d, key: kept.quick && !quickTaken },
  dark: kept.theme ? kept.theme === "dark" : nativeTheme.shouldUseDarkColors,
  place: kept.place,
  sized: kept.size !== null,
  field: "",
  speed: nextSpeed ?? d.speed,
});
/** Asks Recall with the app's own cookie. The proxy route only answers the app (apps/recall-web/app/api/desk). */
async function askDesk(path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
  return session.defaultSession.fetch(`${__RECALL_URL__}/api/desk/${path}`, {
    method: init.method ?? "GET",
    headers: { "X-Recall-Desktop": "1", ...(init.body !== undefined && { "Content-Type": "application/json" }) },
    ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
    credentials: "include",
    signal: AbortSignal.timeout(20_000),
  });
}
const TIER_DAYS: Record<string, number> = { Bronze: 1, Silver: 7, Gold: 30 };
function readDesk(me: Record<string, unknown>): Desk {
  const plan = (me.plan ?? {}) as Record<string, unknown>;
  const pass = (plan.pass ?? null) as Record<string, unknown> | null;
  const features = (me.features ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  // A tester is let in by an admin, and "open" means passes are not on sale: nothing is counted for either.
  const unlimited = plan.access === "tester" || plan.access === "open";
  const of = num(pass?.liveSeconds);
  const left = pass ? num(pass.liveSecondsLeft) : 0;
  const used = Math.max(0, of - left);
  const free = (pass?.screenshots ?? null) as Record<string, unknown> | null;
  const days = typeof pass?.tier === "string" ? (TIER_DAYS[pass.tier] ?? 0) : 0;
  const state: DeskPass["state"] = unlimited
    ? "unlimited"
    : !pass
      ? "none"
      : left < 60
        ? "out"
        : left <= 900
          ? "last"
          : left <= 1800
            ? "low"
            : "fine";
  const speeds = (me.speeds ?? null) as { start?: unknown } | null;
  return {
    name: String(me.name ?? ""),
    email: String(me.email ?? ""),
    pass: {
      leftSeconds: unlimited ? null : left,
      ofSeconds: of,
      usedSeconds: used,
      part: of ? Math.min(1, Math.max(0, 1 - left / of)) : 0,
      state,
      name: pass ? (days ? `${days}-day pass` : "Pass") : "",
      endsAt: typeof pass?.endsAt === "string" ? pass.endsAt : "",
      selling: plan.selling === true,
      shots: !unlimited && free ? { left: num(free.left), of: num(free.of), minutes: num(free.minutes) } : null,
    },
    speed:
      speeds && typeof speeds.start === "string" && SPEEDS.includes(speeds.start as Speed)
        ? (speeds.start as Speed)
        : null,
    fields: Array.isArray(me.fields) ? me.fields.filter((f): f is string => typeof f === "string").slice(0, 40) : [],
    shots: features.screenshots === true,
  };
}
/** Who is in and how their pass stands. False: nobody is signed in. */
async function refreshDesk(): Promise<boolean> {
  try {
    const answer = await askDesk("me");
    if (answer.status === 401) return false;
    if (!answer.ok) return true;
    desk = readDesk((await answer.json()) as Record<string, unknown>);
    toCard(deskNote(desk));
  } catch {
    // Offline for now. The card says so when they press Start.
  }
  return true;
}
/** After the pass page opens in the browser, the card asks now and then, so new hours show without a restart. */
let passWatch: NodeJS.Timeout | null = null;
function watchPass(): void {
  if (passWatch) clearInterval(passWatch);
  let asks = 0;
  passWatch = setInterval(() => {
    if (++asks > 40 && passWatch) clearInterval(passWatch);
    void refreshDesk();
  }, 15_000);
}
/** How long a press of the shortcut waits to hear who is signed in, before the card shows anyway. */
const DESK_WAIT = 1_000;
/** The card, straight away after sign-in. No window behind it. A slow connection never holds it back. */
async function openDesk(): Promise<void> {
  const signedIn = refreshDesk();
  // Known from before: the card shows at once, and the answer only corrects it.
  if (!desk) {
    const late = new Promise<true>((r) => setTimeout(() => r(true), DESK_WAIT));
    if (!(await Promise.race([signedIn, late]))) return openWelcome("sign");
  }
  if (!card) openCard();
  else card.show();
  if ((await signedIn) || view || starting) return;
  desk = null;
  card?.destroy();
  openWelcome("sign");
}
function tellCard(said: Said): void {
  toCard({ said });
  if (card && !card.isVisible()) card.showInactive();
}
function stopStarting(): void {
  if (startLate) clearTimeout(startLate);
  startLate = null;
  starting = null;
}
/** Start on the card: the call is made here, and the hidden page listens. Its pass time counts only from now. */
async function startCall(): Promise<void> {
  if (view || starting) return;
  toCard({ phase: "starting" });
  let answer: Response;
  try {
    const d = details;
    answer = await askDesk("calls", {
      method: "POST",
      body: { key: crypto.randomUUID(), title: d.role, company: d.company, about: aboutOf(d), cvId: d.cvId },
    });
  } catch {
    toCard({ phase: "ready" });
    return tellCard({
      good: false,
      title: "Couldn't start the call",
      text: "Recall did not answer. Check your connection and try again.",
      act: "again",
    });
  }
  if (answer.status === 401) {
    toCard({ phase: "ready" });
    return openWelcome("sign");
  }
  const said = (await answer.json().catch(() => null)) as { id?: unknown; code?: unknown; message?: unknown } | null;
  if (!answer.ok || typeof said?.id !== "string") {
    toCard({ phase: "ready" });
    const noPass = answer.status === 402 || said?.code === "NO_HOURS" || said?.code === "NO_PASS";
    return tellCard({
      good: false,
      title: noPass ? "No pass time left" : "Couldn't start the call",
      text:
        typeof said?.message === "string"
          ? said.message
          : "Something went wrong on Recall's side. Try again in a moment.",
      act: noPass ? "buy" : "again",
    });
  }
  void keepDetails();
  callId = said.id;
  starting = { id: said.id, late: setTimeout(() => undefined, 0) };
  // If listening has not begun by then, the card says so instead of waiting for ever.
  startLate = setTimeout(() => {
    stopStarting();
    toCard({ phase: "ready" });
    tellCard({
      good: false,
      title: "Recall couldn't start listening",
      text: "Check your connection, then press Start again.",
      act: "again",
    });
  }, 30_000);
  const path = `/live/${said.id}`;
  if (home) home.loadURL(__RECALL_URL__ + path).catch(() => undefined);
  else openHome(path, false);
}

// ── Starting a call from any app ───────────────────────────────────────────

let quick: BrowserWindow | null = null;
/** The call the small window asked for, until its card is up. */
let starting: { id: string; late: NodeJS.Timeout } | null = null;

function closeQuick(): void {
  if (starting) clearTimeout(starting.late);
  starting = null;
  const was = quick;
  quick = null;
  was?.destroy();
}
/** Something the person has to read or do, so the whole window takes over from the small one. */
function showPage(): void {
  closeQuick();
  toFront();
}
function fromQuick(m: Extract<FromPage, { quick: unknown }>["quick"]): void {
  if (!quick) return;
  if (m === "close") return closeQuick();
  if ("tall" in m) return quick.setBounds(quickAt(m.tall, areaOf(quick.getBounds()), quick.getBounds()));
  // The card is up within seconds. If not, the whole window says why.
  starting = { id: m.open, late: setTimeout(showPage, 25_000) };
  const path = `/live/${m.open}`;
  if (home) home.loadURL(__RECALL_URL__ + path).catch(() => undefined);
  else openHome(path, false);
}
/** Word from the call's page. */
function stands(call: "ready" | "stuck" | "ended"): void {
  if (call === "stuck") {
    const during = !!view || endPressed;
    endPressed = closeAfter = false;
    stopStarting();
    if (!during) toCard({ phase: "ready" });
    return tellCard(
      during
        ? {
            good: false,
            title: "The call didn't end",
            text: "Recall couldn't save it just now. Check your connection, then press End again. Your words are kept.",
          }
        : {
            good: false,
            title: "Recall couldn't start listening",
            text: "Check that Recall may use your microphone and the sound of calls, then press Start again.",
            act: "again",
          },
    );
  }
  // The card shows its short "Call ended" message, which leads to how it went and to a new call.
  if (call === "ended") {
    endPressed = false;
    if (closeAfter) {
      leaving = true;
      return app.quit();
    }
    endedCall = lastCall ?? (callId ? { seconds: Math.round((Date.now() - callFrom) / 1000), id: callId } : null);
    if (endedCall) toCard({ ended: endedCall });
    else toCard({ phase: "ready" });
    void refreshDesk();
    return;
  }
  if (!starting || !home || new URL(home.webContents.getURL()).pathname !== `/live/${starting.id}`) return;
  // The person pressed Start on the card. The page may only ask for sound after a press, so this one counts.
  const speed = nextSpeed;
  void home.webContents.executeJavaScript("0", true).then(() => {
    if (!starting) return;
    tell({ start: true });
    if (speed) tell({ speed });
    if (details.field && details.field !== "General") tell({ field: details.field });
    // A new call keeps the job and the CV, never the company.
    details = { ...details, company: "" };
  });
}

/** Works in every app, for as long as Recall is open or waiting in the background. */
const QUICK_KEY = "Alt+X";
function quickPress(): void {
  // The first time, the two permissions and signing in come before a call.
  if (welcome) return toFront();
  if (!view) {
    if (!card) return void openDesk();
    // The card starts the call, since it knows whether a CV or a role is still missing.
    // Put away with Hide it: the first press brings it back, and only the next one starts a call.
    if (!card.isVisible()) return card.showInactive();
    return toCard({ press: "start" });
  }
  askOnCard("end");
}
let quickTaken = false;
function quickKey(): void {
  globalShortcut.unregister(QUICK_KEY);
  const was = quickTaken;
  quickTaken = kept.quick && !globalShortcut.register(QUICK_KEY, quickPress);
  if (quickTaken && !was)
    note(
      `${MAC ? "Option" : "Alt"} X is used by another app`,
      `Close that app and open Recall again, or start a call from Recall's icon ${BY_ICON}.`,
    );
  drawTray();
  if (desk) toCard(deskNote(desk));
}

// ── New versions ────────────────────────────────────────────────────────────

/** The version they can get by hand. A Mac forgets the permissions of an app that changes itself until it is signed. */
let fresh: string | null = null;
const getFresh = () => void shell.openExternal(`${__RECALL_URL__}/get`);
const busy = () => {
  if (view || starting || quick) return true;
  const at = home?.webContents.getURL();
  return at ? inTheMiddle(new URL(at).pathname) : false;
};
function sayFresh(version: string): void {
  if (fresh === version) return;
  fresh = version;
  drawTray();
  const word = new Notification({ title: `Recall ${version} is ready`, body: "Press here to get it.", silent: true });
  word.on("click", getFresh);
  word.show();
}
let updating = false;
/** Asks the website now and then. On Windows the new version is saved, checked, put in and opened, when nothing is going on. */
async function update(): Promise<void> {
  if (updating) return;
  updating = true;
  try {
    const answer = await fetch(`${__RECALL_URL__}/api/release`, { signal: AbortSignal.timeout(20_000) });
    if (!answer.ok) return;
    const release = readRelease(await answer.json(), app.getVersion());
    if (!release) return;
    if (process.platform !== "win32" || !release.windows) return sayFresh(release.version);
    const setup = join(mkdtempSync(join(app.getPath("temp"), "recall-update-")), "Dosinex-Recall-Setup.exe");
    const { body } = await fetch(release.windows.url, { signal: AbortSignal.timeout(30 * 60_000) });
    if (!body) return;
    await saveChecked(body, release.windows.sha256, setup);
    while (busy()) await new Promise((r) => setTimeout(r, 30_000));
    new Notification({ title: "Updating Recall", body: "It opens again by itself in a moment.", silent: true }).show();
    keep({ behind: !home?.isVisible() });
    spawn(setup, ["--updated", "/S", "--force-run"], { detached: true, stdio: "ignore" })
      .on("error", (err) => {
        keep({ behind: false });
        console.warn("[recall] the new version did not start:", err.message);
      })
      .on("spawn", () => {
        // Nothing is open that would be lost, so no page is asked whether it may close.
        leaving = true;
        app.quit();
      })
      .unref();
  } catch (err) {
    // Tried again later. The version they have goes on working.
    console.warn("[recall] no new version this time:", err instanceof Error ? err.message : err);
  } finally {
    updating = false;
  }
}
function watchForUpdates(): void {
  if (!app.isPackaged) return;
  setTimeout(() => void update(), 20_000);
  setInterval(() => void update(), 4 * 60 * 60_000);
}

// ── Waiting in the background ───────────────────────────────────────────────

let tray: Tray | null = null;
let quitting = false;
const BY_ICON = MAC ? "at the top of your screen" : "near the clock";
function note(title: string, body: string): void {
  new Notification({ title, body, silent: true }).show();
}
/** Windows only finds the setting again when it is asked for with the same words it was made with. */
const AT_LOGIN = { args: ["--waiting"] };
const opensAtLogin = () => app.getLoginItemSettings(AT_LOGIN).openAtLogin;
/**
 * A shortcut only works while Recall runs, so it starts with the computer, out of sight. Set once, said once, and never
 * again after that: whoever switches it off keeps it off.
 */
function startWithComputer(): void {
  if (!app.isPackaged || kept.login) return;
  keep({ login: true });
  if (opensAtLogin()) return;
  app.setLoginItemSettings({ openAtLogin: true, ...AT_LOGIN });
  drawTray();
  const key = `${MAC ? "Option" : "Alt"} X`;
  if (opensAtLogin())
    note(`${key} now works in any app`, `Recall opens with your computer. Switch this off from its icon ${BY_ICON}.`);
  else
    note(
      `Keep ${key} working`,
      MAC
        ? "In System Settings, General, Login Items, add Dosinex Recall."
        : "In Settings, Apps, Startup, turn on Dosinex Recall.",
    );
}
async function openAtLogin(on: boolean): Promise<void> {
  app.setLoginItemSettings({ openAtLogin: on, ...AT_LOGIN });
  if (on && !opensAtLogin())
    await dialog.showMessageBox({
      type: "info",
      message: "Your computer did not allow that",
      detail: MAC
        ? "Open System Settings, then General, then Login Items, and add Dosinex Recall there."
        : "Open Settings, then Apps, then Startup, and turn on Dosinex Recall there.",
      buttons: ["OK"],
    });
  drawTray();
}
function drawTray(): void {
  if (!tray) return;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: view ? "End the call" : "Start a call",
        ...(kept.quick && !quickTaken && { accelerator: QUICK_KEY, registerAccelerator: false }),
        click: quickPress,
      },
      ...(view ? [{ label: away ? "Show the card" : "Hide the card", click: () => putAway(!away) }] : []),
      { label: "Open Recall", click: toFront },
      { type: "separator" },
      {
        label: `Use ${MAC ? "Option" : "Alt"} X in every app`,
        type: "checkbox",
        checked: kept.quick,
        click: (i) => {
          keep({ quick: i.checked });
          quickKey();
        },
      },
      ...(quickTaken ? [{ label: "Another app already uses that shortcut", enabled: false }] : []),
      {
        label: "Open when I sign in to this computer",
        type: "checkbox",
        checked: opensAtLogin(),
        click: (i) => void openAtLogin(i.checked),
      },
      { type: "separator" },
      ...(fresh ? [{ label: `Get Recall ${fresh}`, click: getFresh }] : []),
      { label: "Quit Recall", click: () => app.quit() },
    ]),
  );
}
function openTray(): void {
  tray = new Tray(nativeImage.createFromPath(file("icon.png")).resize({ width: MAC ? 18 : 16, height: MAC ? 18 : 16 }));
  tray.setToolTip("Dosinex Recall");
  if (!MAC) tray.on("click", toFront);
  drawTray();
}
/** Once: that closing the window is not the end of it, and where to find it. */
async function sayWaiting(): Promise<void> {
  if (kept.told || quitting) return;
  keep({ told: true });
  const { checkboxChecked } = await dialog.showMessageBox({
    type: "info",
    message: "Recall stays ready",
    detail: `Press ${MAC ? "Option" : "Alt"} X in any app to start a call. To close Recall fully, choose Quit from its icon ${MAC ? "at the top of your screen" : "near the clock"}.`,
    ...(!opensAtLogin() && { checkboxLabel: "Open Recall when I sign in to this computer" }),
    buttons: ["OK"],
  });
  if (checkboxChecked) await openAtLogin(true);
}

/** Closing or quitting during a call asks first: the card can go on without the window. */
let closing = false;
let leaving = false;
async function askToClose(quit: boolean): Promise<void> {
  if (closing) return;
  closing = true;
  const { response } = await dialog
    .showMessageBox({
      type: "question",
      message: "Keep the card on?",
      detail: "Your call is still on. Recall can go on listening and answering on the card, without this window.",
      buttons: ["Keep the card on", quit ? "End the call and quit" : "End the call", "Cancel"],
      defaultId: 0,
      cancelId: 2,
    })
    .finally(() => (closing = false));
  if (response === 2) return;
  if (response === 1 && quit) {
    leaving = true;
    return app.quit();
  }
  const onCall = view !== null;
  hideHome();
  if (response === 1) return onCall ? press("end") : undefined;
  // The call may have ended while the question was up.
  if (!onCall) return;
  const on = new Notification({
    title: "The card is still on",
    body: `Open Recall again from its icon ${MAC ? "at the top of your screen" : "near the clock"}.`,
    silent: true,
  });
  on.on("click", toFront);
  on.show();
}
/** Out of sight, with its page and the call going on. */
function hideHome(): void {
  const win = home;
  if (!win) return;
  if (!win.isFullScreen()) return win.hide();
  // A Mac leaves an empty black screen behind when a full-screen window is hidden.
  win.once("leave-full-screen", () => win.hide());
  win.setFullScreen(false);
}

// ── Recall's page ───────────────────────────────────────────────────────────

const isRecall = (frame: WebFrameMain | null) => frame !== null && frame.origin === __RECALL_URL__ && !frame.parent;
const tell = (m: ToPage) => home?.webContents.send("page", m);
function toFront(): void {
  if (welcome) return raise(welcome);
  // The app is the card. Everything else on Recall opens in the browser.
  if (!card) return void openDesk();
  putAway(false);
  card.show();
  card.focus();
}
/** The computer's sound may only be asked for right after a press, so this stands for one. */
const reconnect = () => void home?.webContents.executeJavaScript("0", true).then(() => tell({ press: "again" }));
function press(what: CardPress): void {
  if (what === "again") return reconnect();
  // Ending was asked about on the card. The page stays where it is: the remarks are not for a shared screen.
  if (what === "end") endPressed = true;
  tell(what === "end" ? { press: what, sure: true } : { press: what });
}

/** The same keys as on Recall's page. Taken from other apps only during a call, and only when the person wants them. */
const KEYS: Record<string, () => void> = {
  "Alt+S": () => press("shot"),
  "Alt+A": () => press("help"),
  "Alt+P": () => press("pause"),
  "Alt+W": () => (away ? putAway(false) : toCard({ press: "fold" })),
  "Alt+T": () => {
    if (!card) return;
    if (away) putAway(false);
    card.focus();
    toCard({ press: "type" });
  },
  // Showing it asks first, on the card. Hiding it again never needs a question.
  "Alt+V": () => {
    if (view?.hide) othersSee ? letOthers(false) : askOnCard("others");
  },
};
let keysWanted = false;
function keys(): void {
  const on = keysWanted && view !== null;
  for (const [key, job] of Object.entries(KEYS)) {
    if (!on) globalShortcut.unregister(key);
    else if (!globalShortcut.isRegistered(key) && !globalShortcut.register(key, job))
      console.warn(`[recall] another app already uses ${key}`);
  }
}

ipcMain.on("page", (e, message: unknown) => {
  if (!isRecall(e.senderFrame)) return;
  const read = FromPage.safeParse(message);
  if (!read.success) return;
  const m = read.data;
  if (e.sender === quick?.webContents) return "quick" in m ? fromQuick(m.quick) : undefined;
  if (e.sender !== home?.webContents) return;
  if ("show" in m) show(m.show);
  else if ("clear" in m) toCard({ clear: m.clear });
  else if ("heard" in m) toCard({ heard: m.heard });
  // The sound stopped, such as after a sleep or with other headphones. The page asks for it again by itself.
  else if ("listen" in m) reconnect();
  // Out of the way, so the call is what the person sees.
  else if ("front" in m) {
    if (home.isVisible()) home.minimize();
  } else if ("call" in m) stands(m.call);
  else if ("keys" in m) {
    keysWanted = m.keys;
    keys();
  }
});

/** Says what to switch on, and opens the place to do it. */
async function askFor(what: "Microphone" | "Camera" | "ScreenCapture"): Promise<void> {
  const name = what === "ScreenCapture" ? "Screen & System Audio Recording" : what;
  const { response } = await dialog.showMessageBox({
    type: "info",
    message:
      what === "ScreenCapture"
        ? "Recall needs to hear your call and see screenshots"
        : `Recall needs your ${what.toLowerCase()}`,
    detail: `Open your Mac's settings, turn on Dosinex Recall under ${name}, then open Recall again.`,
    buttons: ["Open settings", "Not now"],
    cancelId: 1,
  });
  if (response === 0)
    await shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?Privacy_${what}`);
}

function permissions(): void {
  const ses = session.defaultSession;
  // Recall's pages see that they are in the app, and leave out the website's menu: the app is for calls and practice.
  ses.setUserAgent(`${ses.getUserAgent()} ${APP_MARK}/${app.getVersion()}`);
  const allowed = new Set(["media", "display-capture", "clipboard-sanitized-write", "fullscreen"]);
  ses.setPermissionCheckHandler((_, permission, origin) => {
    try {
      return allowed.has(permission) && new URL(origin).origin === __RECALL_URL__;
    } catch {
      return false;
    }
  });
  ses.setPermissionRequestHandler((contents, permission, done, details) => {
    if (contents !== home?.webContents || !allowed.has(permission)) return done(false);
    if (new URL(details.requestingUrl).origin !== __RECALL_URL__) return done(false);
    const wants = permission === "media" && "mediaTypes" in details ? (details.mediaTypes ?? []) : [];
    if (!MAC || !wants.length) return done(true);
    void (async () => {
      // One after the other: the Mac shows one question at a time.
      for (const [type, name] of [
        ["audio", "Microphone"],
        ["video", "Camera"],
      ] as const) {
        if (!wants.includes(type)) continue;
        if (await systemPreferences.askForMediaAccess(type === "audio" ? "microphone" : "camera")) continue;
        done(false);
        return askFor(name);
      }
      done(true);
    })();
  });
  // The whole computer's sound, and the screen the person is working on for screenshots. Asked once, by the computer.
  ses.setDisplayMediaRequestHandler((request, done) => {
    // An empty answer is a refusal, which the page explains in its own words.
    const refuse = () => done(null as unknown as Electron.Streams);
    if (!isRecall(request.frame) || !request.userGesture) return refuse();
    const here = String(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id);
    desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } }).then(
      (all) => {
        const video = all.find((s) => s.display_id === here) ?? all[0];
        if (!video) return refuse();
        done({ video, audio: "loopback" });
      },
      () => {
        refuse();
        if (MAC) void askFor("ScreenCapture");
      },
    );
  });
}

/** What this computer lets Recall hear. Windows gives the sound of calls without asking, and has a switch for the microphone. */
let sentToSettings = false;
const allowed = (): Allowed => ({
  mac: MAC,
  mic: MAC
    ? systemPreferences.getMediaAccessStatus("microphone") === "granted"
    : systemPreferences.getMediaAccessStatus("microphone") !== "denied",
  sound: !MAC || systemPreferences.getMediaAccessStatus("screen") === "granted",
  asked: sentToSettings,
});
/*
 * The first window: the two permissions, then signing in through the browser when the person is not signed in. One
 * floating window without a frame, so moving from one step to the other never opens anything new.
 */
let welcome: BrowserWindow | null = null;
let welcomeStep: WelcomeView["step"] = "sound";
let signedOut = false;
/** Set while the first window shows the permissions. */
let setup: BrowserWindow | null = null;
/** Set while it shows signing in. */
let door: BrowserWindow | null = null;
let looking: NodeJS.Timeout | undefined;
const dark = () => (kept.theme ? kept.theme === "dark" : nativeTheme.shouldUseDarkColors);
const toDoor = (s: DoorState) => door?.webContents.send("door", s);
function drawWelcome(): void {
  if (!welcome) return;
  setup = welcomeStep === "sound" ? welcome : null;
  door = welcomeStep === "sign" ? welcome : null;
  welcome.setTitle(welcomeStep === "sound" ? "Set up Dosinex Recall" : "Sign in to Dosinex Recall");
  welcome.webContents.send("welcome", { step: welcomeStep, dark: dark(), signedOut } satisfies WelcomeView);
  // The computer does not say when a switch in its settings was pressed, so it is looked at while this is open.
  clearInterval(looking);
  if (welcomeStep === "sound") {
    const look = () => welcome?.webContents.send("setup", allowed());
    look();
    looking = setInterval(look, 1000);
  } else toDoor({ step: signingIn ? "waiting" : "start" });
}
/** In front of the app the person is in. Focus alone leaves the window behind it. */
function raise(win: BrowserWindow): void {
  if (win.isMinimized()) win.restore();
  win.show();
  win.moveTop();
  if (MAC) app.focus({ steal: true });
  win.focus();
}
function openWelcome(step: WelcomeView["step"]): void {
  welcomeStep = step;
  if (welcome) {
    drawWelcome();
    return raise(welcome);
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  // Room around the window for its shadow, which the page draws.
  const size = { width: 900, height: 510 };
  const win = new BrowserWindow({
    ...size,
    x: Math.round(area.x + (area.width - size.width) / 2),
    y: Math.round(area.y + (area.height - size.height) / 2),
    title: "Set up Dosinex Recall",
    icon: file("icon.png"),
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    webPreferences: { ...safe, preload: file("welcome.cjs") },
  });
  welcome = win;
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("did-finish-load", () => {
    drawWelcome();
    raise(win);
  });
  win.on("closed", () => {
    clearInterval(looking);
    if (welcome !== win) return;
    welcome = setup = door = null;
  });
  void win.loadFile(file("welcome.html"));
}
function closeWelcome(): void {
  clearInterval(looking);
  const was = welcome;
  welcome = setup = door = null;
  was?.destroy();
}
ipcMain.on("welcome", (e, m: unknown) => {
  if (!welcome || e.sender !== welcome.webContents || typeof m !== "object" || m === null) return;
  const w = m as { dark?: unknown; close?: unknown };
  if (typeof w.dark === "boolean") keep({ theme: w.dark ? "dark" : "light" });
  if (w.close === true) welcome.close();
});
const settingsFor = (what: string) =>
  shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?Privacy_${what}`);
ipcMain.on("setup", (e, what: SetupAsk) => {
  if (!setup || e.sender !== setup.webContents) return;
  if (what === "mic") {
    if (!MAC) return void shell.openExternal("ms-settings:privacy-microphone");
    // The computer asks once. After a no, only its settings can change it.
    if (systemPreferences.getMediaAccessStatus("microphone") === "denied") void settingsFor("Microphone");
    else void systemPreferences.askForMediaAccess("microphone");
  } else if (what === "sound") {
    sentToSettings = true;
    // Asking for the screen puts Recall on the list there.
    void desktopCapturer
      .getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } })
      .catch(() => [])
      .then(() => settingsFor("ScreenCapture"));
  } else if (what === "again") {
    app.relaunch();
    app.quit();
  } else if (what === "go") {
    keep({ ready: true });
    void afterSetup();
  }
});

/** Who is signed in, asked of Recall with this app's own cookie. Null: nobody. "away": Recall did not answer. */
async function whoIsIn(): Promise<{ name: string; email: string } | null | "away"> {
  try {
    const answer = await session.defaultSession.fetch(`${__RECALL_URL__}/api/desk/me`, {
      headers: { "X-Recall-Desktop": "1" },
      credentials: "include",
      signal: AbortSignal.timeout(20_000),
    });
    if (answer.status === 401) return null;
    if (!answer.ok) return "away";
    const me = (await answer.json()) as { name?: unknown; email?: unknown };
    return { name: String(me.name ?? ""), email: String(me.email ?? "") };
  } catch {
    return "away";
  }
}
/** The permissions are done: sign in only when nobody is, then straight to the card. */
async function afterSetup(): Promise<void> {
  const who = await whoIsIn();
  if (who === null) return openWelcome("sign");
  closeWelcome();
  void openDesk();
  if (who !== "away") startWithComputer();
}

// ── Signing in through the browser ─────────────────────────────────────────

/*
 * When nobody is signed in, the first window's second step signs in through the browser instead of the website's
 * sign-in page. The browser hands back a one-use code at dosinex-recall://. The code is only good together with the
 * secret this app made for that sign-in, which never leaves this computer.
 */
/** The sign-in this app is waiting for. Only in memory: a restart starts afresh. */
let signingIn: Asking | null = null;
function openDoor(): void {
  signedOut = true;
  openWelcome("sign");
}
/** A fresh secret each time, so an older link or code can never finish this one. */
function startAsking(): string {
  signingIn = newAsk();
  return signInAddress(__RECALL_URL__, signingIn);
}
ipcMain.on("door", (e, m: unknown) => {
  if (!door || e.sender !== door.webContents) return;
  const ask = m as DoorAsk;
  if (ask === "browser") {
    void shell.openExternal(startAsking());
    return toDoor({ step: "waiting" });
  }
  if (ask === "copy") {
    clipboard.writeText(startAsking());
    return toDoor({ step: "copied" });
  }
  if (ask === "cancel") {
    signingIn = null;
    return toDoor({ step: "start" });
  }
  const typed = typeof m === "object" && m !== null && "code" in m ? String((m as { code: unknown }).code) : "";
  const code = readDesktopCode(typed);
  if (!code)
    return toDoor({
      step: "failed",
      message: "That code is 8 letters and numbers, like K7QM-4XPA. Check it and try again.",
    });
  void redeem(code);
});
/** The browser opened dosinex-recall://. Anything that is not the code for the sign-in this app started is ignored. */
function fromBrowser(url: string): void {
  const back = readDesktopReturn(url);
  if (!back) return;
  openWelcome("sign");
  if (!signingIn || back.state !== signingIn.state)
    return toDoor({
      step: "failed",
      message: "That sign-in was started somewhere else. Press Sign in with your browser here, and try again.",
    });
  void redeem(back.code);
}
let redeeming = false;
/** The code and the secret go to Recall, which sets the session in this app's own cookies. */
async function redeem(code: string): Promise<void> {
  if (redeeming) return;
  if (!signingIn)
    return toDoor({ step: "failed", message: "Press Sign in with your browser first, then use the code it shows." });
  redeeming = true;
  toDoor({ step: "checking" });
  try {
    const answer = await session.defaultSession.fetch(`${__RECALL_URL__}/api/desktop/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Recall-Desktop": "1" },
      body: JSON.stringify({ code, verifier: signingIn.verifier }),
      credentials: "include",
      signal: AbortSignal.timeout(30_000),
    });
    if (answer.status !== 204) {
      const said = (await answer.json().catch(() => null)) as { message?: unknown } | null;
      return toDoor({
        step: "failed",
        message:
          typeof said?.message === "string"
            ? said.message
            : "Recall did not answer. Check your connection and try again.",
      });
    }
    signingIn = null;
    signedOut = false;
    const who = await whoIsIn();
    toDoor({ step: "done", name: who && who !== "away" ? who.email : "" });
    // A moment to read the message, then straight to work.
    setTimeout(() => {
      closeWelcome();
      void openDesk();
      startWithComputer();
    }, 1500);
  } catch {
    toDoor({ step: "failed", message: "Recall did not answer. Check your connection and try again." });
  } finally {
    redeeming = false;
  }
}

/** `shown`: false while a call starts from another app, so that app stays in front. */
function openHome(path: string, shown = true): void {
  if (!inApp(path)) {
    if (!["", "/", "/home"].includes(path)) void shell.openExternal(__RECALL_URL__ + path);
    path = START;
  }
  const win = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    title: "Dosinex Recall",
    icon: file("icon.png"),
    backgroundColor: ground(),
    show: shown,
    // It goes on listening while it is minimised.
    webPreferences: { ...safe, preload: file("page.cjs"), backgroundThrottling: false },
  });
  home = win;
  const { webContents: web } = win;
  const stay = (e: { preventDefault: () => void }, url: string) => {
    if (url === "recall:again") {
      e.preventDefault();
      return void win.loadURL(__RECALL_URL__ + START);
    }
    const to = whereTo(url, __RECALL_URL__);
    if (to === "here" && inApp(new URL(url).pathname)) return;
    e.preventDefault();
    // In the app, Recall's home is starting a call.
    if (to === "here" && ["/", "/home"].includes(new URL(url).pathname))
      return void win.loadURL(__RECALL_URL__ + START);
    // The dashboard and the rest of Recall live in the browser. The app is the card, starting a call and practice.
    if (to !== "nowhere") void shell.openExternal(url);
  };
  web.on("will-navigate", (e) => stay(e, e.url));
  // Recall's own links move within the page without loading a new one, so they are checked here too.
  web.on("did-navigate-in-page", (_, url, main) => {
    if (!main || !url.startsWith(`${__RECALL_URL__}/`)) return;
    const path = new URL(url).pathname;
    if (inApp(path)) return;
    if (["/", "/home"].includes(path)) return void win.loadURL(__RECALL_URL__ + START);
    // Such as how a call went, which is read on the website. The app goes back to starting a call.
    void shell.openExternal(url);
    void win.loadURL(__RECALL_URL__ + START);
  });
  web.on("will-redirect", (e) => stay(e, e.url));
  web.setWindowOpenHandler(({ url }) => {
    const to = whereTo(url, __RECALL_URL__);
    if (to !== "nowhere") void shell.openExternal(url);
    return { action: "deny" };
  });
  // The page that showed the card is gone, and its call with it.
  web.on("did-start-navigation", (e) => {
    if (e.isMainFrame && !e.isSameDocument) show(null);
  });
  // Until the next page takes over, the old one can still send its card once more.
  web.on("did-navigate", () => show(null));
  // Signed out: the app's own window signs in through the browser, so a password is never typed in here.
  web.on("did-navigate", (_, url) => {
    if (!url.startsWith(`${__RECALL_URL__}/`)) return;
    if (isDoor(new URL(url).pathname)) {
      hideHome();
      return openDoor();
    }
    // Signed in by now, so the sign-in window is done and the app's own window is back.
    if (door) closeWelcome();
  });
  // Recall asks before a call is lost. Without this the window would just refuse to close, and say nothing.
  web.on("will-prevent-unload", (e) => {
    if (leaving) return e.preventDefault();
    toFront();
    const leave = dialog.showMessageBoxSync(win, {
      type: "question",
      message: "Leave this page?",
      detail: "Something here is not finished, such as a call or a recording.",
      buttons: ["Stay", "Leave"],
      defaultId: 0,
      cancelId: 0,
    });
    if (leave === 1) e.preventDefault();
    else quitting = false;
  });
  win.on("close", (e) => {
    if (!view || leaving) return;
    e.preventDefault();
    void askToClose(false);
  });
  web.on("render-process-gone", () => show(null));
  web.on("did-fail-load", (_, code, __, ___, isMainFrame) => {
    // -3: another page was opened before this one arrived.
    if (isMainFrame && code !== -3) void win.loadFile(file("offline.html"));
  });
  win.on("closed", () => {
    home = null;
    show(null);
    void sayWaiting();
  });
  // The shape of the page at once, and the page itself as soon as it arrives. Going back never leads to the shape.
  web.on("did-navigate", (_, url) => {
    if (url.startsWith(`${__RECALL_URL__}/`) && web.navigationHistory.getEntryAtIndex(0)?.url.startsWith("file:"))
      web.navigationHistory.clear();
  });
  void win
    .loadFile(file("opening.html"))
    .catch(() => undefined)
    // Someone who is not signed in yet gets the sign-in page from there.
    .then(() => (home === win ? win.loadURL(__RECALL_URL__ + path) : undefined))
    .catch(() => undefined);
}

// The browser hands the sign-in code back at dosinex-recall://. From a build that is not installed, the computer needs
// to know how to start it.
if (process.defaultApp && process.argv[1])
  app.setAsDefaultProtocolClient(DESKTOP_SCHEME, process.execPath, [join(process.cwd(), process.argv[1])]);
else app.setAsDefaultProtocolClient(DESKTOP_SCHEME);
const linkIn = (argv: readonly string[]) => argv.find((a) => a.startsWith(`${DESKTOP_SCHEME}://`));
// A Mac says so with an event, even before the app is ready.
app.on("open-url", (e, url) => {
  e.preventDefault();
  if (app.isReady()) fromBrowser(url);
  else app.once("ready", () => fromBrowser(url));
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // Windows starts the app again with the address. The copy that is running takes it.
  app.on("second-instance", (_, argv) => {
    const link = linkIn(argv);
    if (link) return fromBrowser(link);
    toFront();
  });
  // It waits for its shortcut, with its icon at the top of the screen or near the clock.
  app.on("window-all-closed", () => undefined);
  app.on("before-quit", (e) => {
    if (view && !leaving) {
      e.preventDefault();
      return void askToClose(true);
    }
    quitting = true;
  });
  app.on("activate", toFront);
  app.on("will-quit", () => globalShortcut.unregisterAll());
  void app.whenReady().then(() => {
    recallKept();
    permissions();
    openTray();
    quickKey();
    watchForUpdates();
    const { behind } = kept;
    if (behind) keep({ behind: false });
    // Opened by the computer itself, or after an update nobody was looking at, it waits without a window.
    if (behind || process.argv.includes("--waiting") || app.getLoginItemSettings().wasOpenedAtLogin) {
      // Asked now, so the card is there at the first press.
      void refreshDesk();
      return;
    }
    const { mic, sound } = allowed();
    if (kept.ready || (MAC && mic && sound)) void afterSetup();
    else openWelcome("sound");
    // Opened by the browser with a sign-in code, when it was not running yet.
    const link = linkIn(process.argv);
    if (link) fromBrowser(link);
  });
}
