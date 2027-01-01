import type { Speed } from "@dosinex/recall";
import {
  CALL_PORT,
  CARD_PRESSES,
  type CardPress,
  type CardView,
  FromPage,
  type ToPage,
} from "@dosinex/recall/extension";
import { type CardPlace, getLocal, getSession, saveCard, setSession } from "./store";

/*
 * Lends Recall's page the sound of the tab the person opened Recall on, and shows its answers on a card there. Nothing
 * is heard until that page asks, which it does when the person presses Start listening. An open port keeps this awake.
 */

/** From the card, back to here. */
export type FromCard =
  | { card: CardPress }
  | { language: string }
  /** A question Recall did not catch, typed on the card. */
  | { typed: string }
  | { asking: boolean }
  | { place: CardPlace }
  | { others: boolean }
  /** Dragged to a size of its own, or back to fitting its answer. */
  | { size: { w: number; h: number } | null }
  | { small: boolean }
  | { theme: boolean }
  /** Desktop card only: the speed for the next answers. */
  | { speed: Speed }
  /** Desktop card only: the field of work for the next answers, from the list or typed. */
  | { field: string }
  /** Desktop card only: a page of Recall to open in the browser. */
  | { open: "plan" }
  | { workspace: import("@dosinex/recall/extension").WorkspaceRequest };
/** Whether people the screen is shared with see the card. `sure`: this computer is known to keep a window out of it. */
export type Others = { see: boolean; sure: boolean };
/** `app`: the card is in the desktop app, in a window of its own that the computer moves. */
export type ToCard =
  | {
      view: CardView;
      place: CardPlace | undefined;
      app?: true;
      others?: Others | undefined;
      sized?: boolean;
      dark?: boolean;
    }
  | { workspace: import("@dosinex/recall/extension").WorkspaceReply }
  | { clear: boolean }
  /** The app's shortcut for ending, or for letting others see the card, was pressed. */
  | { ask: "end" | "others" }
  | { gone: true };

let page: chrome.runtime.Port | undefined;
let view: CardView | null = null;
/** The tab that has the card. */
let shownOn = -1;

const tell = (m: ToPage) => page?.postMessage(m);
const toCard = (tabId: number, m: ToCard) => chrome.tabs.sendMessage(tabId, m).catch(() => undefined);

/** The toolbar button or the shortcut was pressed on this tab. During a call, the call stays where it is. */
export async function openedOn(tab: chrome.tabs.Tab): Promise<void> {
  if (view) return void (tab.id === (await getSession()).call?.id && (await place()));
  let host = "";
  try {
    const url = new URL(tab.url ?? "");
    if (/^https?:$/.test(url.protocol) && url.origin !== __RECALL_URL__) host = url.hostname;
  } catch {
    // One of the browser's own pages. Nothing can be heard there.
  }
  // On Recall's own page the last tab still counts: people press the button there too.
  if (!host && tab.url?.startsWith(__RECALL_URL__)) return;
  await setSession({ call: host && tab.id !== undefined ? { id: tab.id, host } : null });
  tell({ tab: host || null });
}

async function place(): Promise<void> {
  const { call } = await getSession();
  if (!call || !view) return;
  try {
    // Safe to repeat: the card is only made once on a page.
    await chrome.scripting.executeScript({ target: { tabId: call.id }, files: ["card.js"] });
    shownOn = call.id;
    if (view) await toCard(call.id, { view, place: (await getLocal()).card });
  } catch (err) {
    // The tab moved to another site, so it is no longer ours to touch. The answers still show on Recall's page.
    console.warn("[recall] no card:", err instanceof Error ? err.message : "unknown");
  }
}
async function takeAway(): Promise<void> {
  const was = shownOn;
  view = null;
  shownOn = -1;
  await setSession({ live: false });
  if (was !== -1) await toCard(was, { gone: true });
}
async function front(tabId: number | undefined): Promise<void> {
  if (tabId === undefined) return;
  const tab = await chrome.tabs.update(tabId, { active: true }).catch(() => undefined);
  if (tab) await chrome.windows.update(tab.windowId, { focused: true });
}

async function said(from: chrome.runtime.Port, message: unknown): Promise<void> {
  const read = FromPage.safeParse(message);
  if (!read.success || from !== page) return;
  const m = read.data;
  if ("show" in m) {
    if (!m.show) return takeAway();
    const first = !view;
    view = m.show;
    if (first) await setSession({ live: true });
    if (shownOn === -1) await place();
    else await toCard(shownOn, { view, place: undefined });
  } else if ("clear" in m) {
    if (shownOn !== -1) await toCard(shownOn, { clear: m.clear });
  } else if ("front" in m) await front((await getSession()).call?.id);
  else if ("listen" in m) {
    const { call } = await getSession();
    const consumer = from.sender?.tab?.id;
    const stream =
      call && consumer !== undefined
        ? await chrome.tabCapture
            .getMediaStreamId({ targetTabId: call.id, consumerTabId: consumer })
            .catch((err: unknown) => {
              console.warn("[recall] not heard:", err instanceof Error ? err.message : "unknown");
              return null;
            })
        : null;
    tell({ stream });
  }
}

export function startLive(): void {
  chrome.runtime.onConnectExternal.addListener((port) => {
    if (port.name !== CALL_PORT || port.sender?.origin !== __RECALL_URL__) return port.disconnect();
    // One call at a time: the page opened last has it.
    page?.disconnect();
    page = port;
    port.onMessage.addListener((m: unknown) => void said(port, m));
    port.onDisconnect.addListener(() => {
      if (page !== port) return;
      page = undefined;
      void takeAway();
    });
    void getSession().then(({ call }) => page === port && tell({ tab: call?.host ?? null }));
  });

  chrome.runtime.onMessage.addListener((m: unknown, sender) => {
    if (sender.id !== chrome.runtime.id) return false;
    // From the panel.
    if (m === "live") {
      if (view && page) void front(page.sender?.tab?.id);
      else void chrome.tabs.create({ url: `${__RECALL_URL__}/live` });
      return false;
    }
    if (typeof m !== "object" || m === null || sender.tab?.id !== shownOn) return false;
    const c = m as Partial<{ card: CardPress; place: CardPlace }>;
    if (c.place) void saveCard(c.place);
    if (c.card && CARD_PRESSES.includes(c.card)) {
      // Ending asks to be sure, and then shows the remarks: both on Recall's page.
      if (c.card === "end") void front(page?.sender?.tab?.id);
      tell({ press: c.card });
    }
    return false;
  });

  chrome.tabs.onUpdated.addListener((tabId, { status }) => {
    // A page that loads again has lost its card.
    if (status === "complete" && tabId === shownOn) void place();
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    void getSession().then(async ({ call }) => {
      if (call?.id !== tabId) return;
      shownOn = -1;
      await setSession({ call: null });
      tell({ tab: null });
    });
  });
}
