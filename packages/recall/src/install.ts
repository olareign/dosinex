import { z } from "zod";

/*
 * Recall and Dosinex as apps on a phone or computer: the moving picture while one opens, and when a person is invited to
 * get it. Both web apps use this file, so they behave the same. Nothing here touches the browser until it is called.
 */

// ── Opening ────────────────────────────────────────────────────────────────
/** An iPhone shows a still picture only when it matches its own screen exactly, so each size has one. */
export const LAUNCH_SIZES = [
  { width: 750, height: 1334, ratio: 2 }, // SE (2nd, 3rd gen), 8
  { width: 828, height: 1792, ratio: 2 }, // XR, 11
  { width: 1125, height: 2436, ratio: 3 }, // X, XS, 11 Pro, 12 mini, 13 mini
  { width: 1170, height: 2532, ratio: 3 }, // 12, 13, 14, 12 Pro, 13 Pro
  { width: 1179, height: 2556, ratio: 3 }, // 14 Pro, 15, 15 Pro, 16
  { width: 1206, height: 2622, ratio: 3 }, // 16 Pro
  { width: 1242, height: 2208, ratio: 3 }, // 6 Plus, 7 Plus, 8 Plus
  { width: 1242, height: 2688, ratio: 3 }, // XS Max, 11 Pro Max
  { width: 1284, height: 2778, ratio: 3 }, // 12, 13 Pro Max, 14 Plus
  { width: 1290, height: 2796, ratio: 3 }, // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { width: 1320, height: 2868, ratio: 3 }, // 16 Pro Max
] as const;
export const launchPictures = (): { url: string; media: string }[] =>
  LAUNCH_SIZES.flatMap(({ width, height, ratio }) =>
    (["light", "dark"] as const).map((theme) => ({
      url: `/opening/ios-${width}x${height}-${theme}.png`,
      media: `(prefers-color-scheme: ${theme}) and (device-width: ${width / ratio}px) and (device-height: ${height / ratio}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
    })),
  );

/** How long the scene stays, and how long it takes to fade. With motion switched off it is a short still. */
export const OPENING_MS = { stay: 2200, still: 700, fade: 300, most: 3200 };
/**
 * Runs in <head>, before anything is drawn. It marks <html> with data-opening, and the style sheet covers the page with
 * the scene. Only when the installed app is opened fresh: not in a browser tab, not on a reload, not on a link inside
 * the app, and never over the small window that starts a call, which must be ready at once. A tap or a key ends it, and it ends by itself whatever happens to the picture.
 */
export const OPENING_SCRIPT = `(function(){try{
var d=document.documentElement,s=sessionStorage;if(location.pathname==="/quick")return;
if(!(matchMedia("(display-mode: standalone)").matches||navigator.standalone===true||window.recallDesktop)||s.getItem("opened"))return;
s.setItem("opened","1");
var n=performance.getEntriesByType("navigation")[0];if(document.referrer||(n&&n.type!=="navigate"))return;
var still=matchMedia("(prefers-reduced-motion: reduce)").matches,over=false;
d.dataset.opening="on";
var end=function(){if(over)return;over=true;d.dataset.opening="off";removeEventListener("pointerdown",end,true);removeEventListener("keydown",end,true);setTimeout(function(){delete d.dataset.opening},still?0:${OPENING_MS.fade})};
addEventListener("pointerdown",end,true);addEventListener("keydown",end,true);setTimeout(end,${OPENING_MS.most});
var i=new Image();i.onload=i.onerror=function(){setTimeout(end,still?${OPENING_MS.still}:${OPENING_MS.stay})};
i.src="/opening/"+(d.dataset.theme==="dark"||d.dataset.theme==="blueprint"?"dark":"light")+".svg";
}catch(e){}})();`;

// ── The invitation ─────────────────────────────────────────────────────────
const DAY = 86_400_000;
/** "Not now" is quiet for two weeks. The second one is the last. */
export const QUIET_DAYS = 14;
export const LAST_NO = 2;

/** An Android browser says it can install only after a tap and about half a minute. Until then a phone shows the steps. */
export const STEPS_AFTER_MS = 4000;

/**
 * offer: the browser can install at one tap. iphone, android: the steps. menu: a computer, only when asked.
 * desktop: a computer, where the product has an app to download.
 */
export type InviteView = "hidden" | "offer" | "iphone" | "android" | "menu" | "desktop";
export type InviteFacts = {
  installed: boolean;
  /** An admin has the invitation switched on, and this page is a good place for it. */
  on: boolean;
  hasOffer: boolean;
  device: Device;
  /** Whether a computer has an app to download. Left out where there is none, and the browser installs instead. */
  desktop?: boolean;
  /** The app has been opened on this device before. Android's browser shares its memory with the app. */
  had: boolean;
  /** The browser has had its moment to offer the one-tap way. */
  waited: boolean;
  /** They pressed "Get the app" themselves. */
  asked: boolean;
  noes: number;
  lastNoAt: number;
  now: number;
};
export function inviteView(f: InviteFacts): InviteView {
  if (f.installed) return "hidden";
  const download = f.device === "computer" && f.desktop !== undefined;
  if (download && !f.desktop) return "hidden";
  const way = download ? "desktop" : f.hasOffer ? "offer" : f.device === "computer" ? "menu" : f.device;
  if (f.asked) return way;
  if (!f.on || way === "menu") return "hidden";
  if (way === "android" && (f.had || !f.waited)) return "hidden";
  if (f.noes >= LAST_NO || (f.noes > 0 && f.now - f.lastNoAt < QUIET_DAYS * DAY)) return "hidden";
  return way;
}

// ── Counting ───────────────────────────────────────────────────────────────
export const DEVICES = ["iphone", "android", "computer"] as const;
export type Device = (typeof DEVICES)[number];
export const DEVICE_LABEL: Record<Device, string> = {
  iphone: "iPhone or iPad",
  android: "Android",
  computer: "Computer",
};
/** Sent once, the first time the app is opened from its icon. The id is random and says nothing about the person. */
export const AppInstalled = z.object({ id: z.uuid(), device: z.enum(DEVICES) });
export type AppInstalled = z.infer<typeof AppInstalled>;
/** How many devices have the app, and how many of them are new in the last 7 days. */
export type InstallCount = Record<Device, number> & { week: number };
export const countInstalls = (rows: { device: Device; n: number; week: number }[]): InstallCount => ({
  iphone: 0,
  android: 0,
  computer: 0,
  ...Object.fromEntries(rows.map((r) => [r.device, r.n])),
  week: rows.reduce((sum, r) => sum + r.week, 0),
});
export const installsInWords = (c: InstallCount): string => {
  const parts = DEVICES.filter((d) => c[d]).map((d) => `${DEVICE_LABEL[d]} ${c[d].toLocaleString("en")}`);
  return parts.length ? `${parts.join(", ")}. ${c.week.toLocaleString("en")} in the last 7 days` : "Nobody has it yet";
};

/** iPadOS calls itself a Mac; a touch screen gives it away. */
export function deviceOf(userAgent: string, touchPoints: number): Device {
  if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && touchPoints > 1)) return "iphone";
  return /android/i.test(userAgent) ? "android" : "computer";
}

// ── In the browser ─────────────────────────────────────────────────────────
type Offer = Event & { prompt: () => Promise<{ outcome: string } | undefined> };
const NOES = "app-noes";
const TOLD = "app-told";

/**
 * One for each web app, made when its code loads: the browser may offer the install before any card is on screen.
 * `tell` sends the count. `inApp` knows a downloaded app, which a browser cannot tell apart from itself. Private windows
 * may refuse storage, and then everything lasts for this visit only.
 */
export function makeInstall(tell: (report: AppInstalled) => Promise<boolean>, inApp = () => false) {
  const memory = new Map<string, string>();
  const get = (k: string) => {
    try {
      return localStorage.getItem(k) ?? memory.get(k) ?? null;
    } catch {
      return memory.get(k) ?? null;
    }
  };
  const set = (k: string, v: string) => {
    memory.set(k, v);
    try {
      localStorage.setItem(k, v);
    } catch {
      // Kept in memory above.
    }
  };
  let offer: Offer | null = null;
  let asked = false;
  /** Set by a page where an invitation is welcome. Everywhere else it only comes when asked for. */
  let on = false;
  let desktop: boolean | undefined;
  let done = false;
  let waited = false;
  const listeners = new Set<() => void>();
  const say = () => listeners.forEach((f) => f());
  const standalone = () =>
    inApp() ||
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  const device = () => deviceOf(navigator.userAgent, navigator.maxTouchPoints);

  if (typeof window !== "undefined") {
    addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      offer = e as Offer;
      say();
    });
    addEventListener("appinstalled", () => {
      offer = null;
      done = true;
      say();
    });
    setTimeout(() => {
      waited = true;
      say();
    }, STEPS_AFTER_MS);
  }

  const no = () => set(NOES, `${Number((get(NOES) ?? "0").split(":")[0]) + 1}:${Date.now()}`);

  return {
    subscribe(f: () => void) {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    /** `download`: whether there is an app to download on a computer (see InviteFacts.desktop). */
    allow(to: boolean, download?: boolean) {
      if (on === to && desktop === download) return;
      on = to;
      desktop = download;
      say();
    },
    view(): InviteView {
      const [noes = 0, lastNoAt = 0] = (get(NOES) ?? "").split(":").map(Number);
      return inviteView({
        installed: done || standalone(),
        on,
        hasOffer: offer !== null,
        device: device(),
        desktop,
        had: get(TOLD) !== null,
        waited,
        asked,
        noes,
        lastNoAt,
        now: Date.now(),
      });
    },
    installed: () => done || standalone(),
    asked: () => asked,
    device,
    ask() {
      asked = true;
      say();
    },
    /** Closing a card they asked for is not a "no". */
    close() {
      if (asked) asked = false;
      else no();
      say();
    },
    async install() {
      const o = offer;
      if (!o) return;
      // The browser takes each offer once, whatever the answer.
      offer = null;
      const invited = !asked;
      asked = false;
      // Cancelling the browser's own box after our invitation is the same as "Not now".
      if ((await o.prompt())?.outcome === "dismissed" && invited) no();
      say();
    },
    /** The first time this device opens the app from its icon, says so once. It tries again next time if it failed. */
    async report() {
      if (!standalone() || get(TOLD) === "yes") return;
      const id = get(TOLD) ?? crypto.randomUUID();
      set(TOLD, id);
      if (await tell({ id, device: device() }).catch(() => false)) set(TOLD, "yes");
    },
  };
}
export type Install = ReturnType<typeof makeInstall>;
