import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AppInstalled,
  deviceOf,
  installsInWords,
  type InviteFacts,
  inviteView,
  LAUNCH_SIZES,
  makeInstall,
  launchPictures,
  QUIET_DAYS,
} from "./install.js";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const DAY = 86_400_000;
const ready: InviteFacts = {
  installed: false,
  on: true,
  hasOffer: true,
  device: "computer",
  had: false,
  waited: true,
  asked: false,
  noes: 0,
  lastNoAt: 0,
  now: NOW,
};

describe("the invitation to get the app", () => {
  it("comes on the first visit, and a phone without the one-tap way gets the steps", () => {
    expect(inviteView(ready)).toBe("offer");
    expect(inviteView({ ...ready, hasOffer: false, device: "iphone" })).toBe("iphone");
    expect(inviteView({ ...ready, hasOffer: false, device: "android" })).toBe("android");
  });
  it("gives an Android browser a moment to offer one tap, and does not nag someone who has the app", () => {
    const android = { ...ready, hasOffer: false, device: "android" as const };
    expect(inviteView({ ...android, waited: false })).toBe("hidden");
    expect(inviteView({ ...android, had: true })).toBe("hidden");
    expect(inviteView({ ...android, had: true, asked: true })).toBe("android");
    // The browser only offers when the app is not there, so it was removed.
    expect(inviteView({ ...android, had: true, hasOffer: true })).toBe("offer");
  });
  it("leaves a computer that cannot install alone", () => {
    expect(inviteView({ ...ready, hasOffer: false })).toBe("hidden");
  });
  it("offers a computer the app to download, where there is one, and never the browser's own way beside it", () => {
    expect(inviteView({ ...ready, desktop: true })).toBe("desktop");
    expect(inviteView({ ...ready, desktop: true, hasOffer: false })).toBe("desktop");
    expect(inviteView({ ...ready, desktop: true, noes: 2 })).toBe("hidden");
    expect(inviteView({ ...ready, desktop: false })).toBe("hidden");
    expect(inviteView({ ...ready, desktop: true, installed: true })).toBe("hidden");
    // A phone is not a computer: it keeps its home screen way.
    expect(inviteView({ ...ready, desktop: true, device: "android" })).toBe("offer");
  });
  it("keeps quiet for 14 days after one no, and for good after two", () => {
    const no = { ...ready, noes: 1, lastNoAt: NOW - QUIET_DAYS * DAY };
    expect(inviteView({ ...no, lastNoAt: no.lastNoAt + 1 })).toBe("hidden");
    expect(inviteView(no)).toBe("offer");
    expect(inviteView({ ...no, noes: 2, lastNoAt: 0 })).toBe("hidden");
  });
  it("obeys the admin's switch, but always answers someone who asks", () => {
    const off = { ...ready, on: false };
    expect(inviteView(off)).toBe("hidden");
    expect(inviteView({ ...off, noes: 2, asked: true })).toBe("offer");
    expect(inviteView({ ...off, hasOffer: false, asked: true })).toBe("menu");
  });
  it("never shows inside the app itself", () => {
    expect(inviteView({ ...ready, installed: true, asked: true })).toBe("hidden");
  });
});

describe("the browser's own box", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const open = (outcome: string) => {
    const heard: Record<string, (e: unknown) => void> = {};
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("addEventListener", (name: string, f: (e: unknown) => void) => (heard[name] = f));
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("navigator", { userAgent: "Android", maxTouchPoints: 5 });
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
    const app = makeInstall(async () => true);
    const offer = () => heard.beforeinstallprompt!({ preventDefault() {}, prompt: async () => ({ outcome }) });
    app.allow(true);
    offer();
    return { app, offer };
  };
  it("counts as a no when it is cancelled after our invitation", async () => {
    const { app, offer } = open("dismissed");
    expect(app.view()).toBe("offer");
    await app.install();
    offer();
    expect(app.view()).toBe("hidden");
  });
  it("does not when they asked for it themselves", async () => {
    const { app, offer } = open("dismissed");
    app.ask();
    await app.install();
    offer();
    expect(app.view()).toBe("offer");
  });
});

describe("counting installs", () => {
  it("knows an iPad that says it is a Mac", () => {
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5)).toBe("iphone");
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 0)).toBe("computer");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 15)", 5)).toBe("android");
  });
  it("takes only a random id and a kind of device", () => {
    expect(AppInstalled.safeParse({ id: "1", device: "android" }).success).toBe(false);
    expect(AppInstalled.safeParse({ id: crypto.randomUUID(), device: "fridge" }).success).toBe(false);
  });
  it("says the count in words", () => {
    expect(installsInWords({ iphone: 0, android: 0, computer: 0, week: 0 })).toBe("Nobody has it yet");
    expect(installsInWords({ iphone: 3, android: 1200, computer: 0, week: 4 })).toBe(
      "iPhone or iPad 3, Android 1,200. 4 in the last 7 days",
    );
  });
});

it("has a still picture for every iPhone size, light and dark", () => {
  expect(launchPictures()).toHaveLength(LAUNCH_SIZES.length * 2);
  expect(launchPictures()[1]!.media).toContain("(prefers-color-scheme: dark) and (device-width: 375px)");
});
