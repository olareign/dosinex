import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeConsent, makeTracker } from "./track.js";

const storage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
const ID = "G-TEST";
let page: { hostname: string; pathname: string };
let scripts: { src: string }[];
const layer = () => ((globalThis as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ?? []).map((a) => Array.from(a));
const events = () => layer().filter((a) => a[0] === "event");
const off = () => (globalThis as Record<string, unknown>)[`ga-disable-${ID}`];

beforeEach(() => {
  page = { hostname: "dosinex.com", pathname: "/" };
  scripts = [];
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("dataLayer", undefined);
  vi.stubGlobal("location", page);
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
  vi.stubGlobal("document", {
    createElement: () => ({}),
    head: { append: (s: { src: string }) => scripts.push(s) },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as Record<string, unknown>)[`ga-disable-${ID}`];
});
const make = (answer?: "yes" | "no") => {
  const consent = makeConsent("c", "1 May 2026");
  if (answer) consent.set(answer);
  const tracker = makeTracker({
    id: ID,
    consent,
    live: (h) => h === "dosinex.com",
    secret: (p) => p.startsWith("/admin"),
  });
  return { consent, tracker };
};

describe("the answer", () => {
  it("is asked for, kept, and asked again when the policy changes", () => {
    const c = makeConsent("c", "1 May 2026");
    const told = vi.fn();
    c.subscribe(told);
    expect(c.answer()).toBe("none");
    c.set("no");
    expect(makeConsent("c", "1 May 2026").answer()).toBe("no");
    c.set("yes");
    expect(c.answer()).toBe("yes");
    expect(makeConsent("c", "2 May 2026").answer()).toBe("none");
    c.set(null);
    expect(c.answer()).toBe("none");
    expect(told).toHaveBeenCalledTimes(3);
  });
  it("lasts for the visit when the browser refuses to store it", () => {
    const refuse = () => {
      throw new Error("denied");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse, removeItem: refuse });
    const c = makeConsent("c", "1 May 2026");
    expect(c.answer()).toBe("none");
    c.set("yes");
    expect(c.answer()).toBe("yes");
  });
});

describe("Google's tag", () => {
  it.each([undefined, "no"] as const)("is not loaded when the answer is %s", (answer) => {
    const { tracker } = make(answer);
    expect(tracker.start()).toBe(false);
    tracker.purchase({ reference: "r1", amountKobo: 100, item: "x" });
    expect(scripts).toEqual([]);
    expect(layer()).toEqual([]);
  });
  it("is not loaded on staging or a preview", () => {
    page.hostname = "dosinex-git-staging.vercel.app";
    expect(make("yes").tracker.start()).toBe(false);
    expect(scripts).toEqual([]);
  });
  it("is loaded once after a yes, without advertising", () => {
    const { tracker } = make("yes");
    tracker.start();
    tracker.start();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.src).toContain(`id=${ID}`);
    expect(layer().find((a) => a[0] === "config")).toEqual([
      "config",
      ID,
      { allow_google_signals: false, allow_ad_personalization_signals: false },
    ]);
  });
  it("goes quiet on private pages and as soon as the answer becomes no", () => {
    const { tracker, consent } = make("yes");
    tracker.start();
    expect(off()).toBe(false);
    page.pathname = "/admin/users";
    expect(off()).toBe(true);
    page.pathname = "/pricing";
    expect(off()).toBe(false);
    consent.set("no");
    expect(off()).toBe(true);
  });
});

describe("sign-ups and payments", () => {
  const [inside, outside] = [/^\/dashboard/, /^\/login/];
  it("counts a sign-up once, when the person gets in", () => {
    const { tracker } = make("yes");
    tracker.arrived("/dashboard", inside, outside);
    tracker.signingUp("professional");
    tracker.arrived("/signup", inside, outside);
    expect(events()).toEqual([]);
    tracker.arrived("/dashboard/setup", inside, outside);
    tracker.arrived("/dashboard", inside, outside);
    expect(events()).toEqual([["event", "sign_up", { method: "professional" }]]);
  });
  it("does not count someone who gave up and signed in", () => {
    const { tracker } = make("yes");
    tracker.signingUp("professional");
    tracker.arrived("/login", inside, outside);
    tracker.arrived("/dashboard", inside, outside);
    expect(events()).toEqual([]);
  });
  it("counts a payment once, in naira", () => {
    const { tracker } = make("yes");
    const paid = { reference: "r1", amountKobo: 250_000, item: "talent_30" };
    tracker.purchase(paid);
    tracker.purchase(paid);
    expect(events()).toHaveLength(1);
    expect(events()[0]![2]).toMatchObject({ transaction_id: "r1", value: 2500, currency: "NGN" });
  });
});
