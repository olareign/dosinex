import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { installState } from "./install";

const base = { standalone: false, dismissed: false, hasPrompt: false, userAgent: "Android", maxTouchPoints: 5 };

describe("install card", () => {
  it("offers the browser's prompt when there is one, and steps on iPhone and iPad", () => {
    expect(installState({ ...base, hasPrompt: true })).toBe("prompt");
    expect(installState({ ...base, userAgent: "iPhone" })).toBe("ios");
    expect(installState({ ...base, userAgent: "Macintosh" })).toBe("ios");
    expect(installState({ ...base, userAgent: "Macintosh", maxTouchPoints: 0 })).toBe("hidden");
  });

  it("stays away when installed, dismissed or not installable", () => {
    expect(installState({ ...base, hasPrompt: true, standalone: true })).toBe("hidden");
    expect(installState({ ...base, hasPrompt: true, dismissed: true })).toBe("hidden");
    expect(installState(base)).toBe("hidden");
  });
});

describe("manifest and service worker", () => {
  it("lists icons that exist, including a maskable one", () => {
    const icons = manifest().icons ?? [];
    for (const icon of icons) expect(existsSync(`public${icon.src.split("?")[0]}`)).toBe(true);
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("only answers page loads, from the network, and falls back to the offline screen", async () => {
    const handlers: Record<string, (event: unknown) => void> = {};
    const match = vi.fn(async () => "offline screen");
    const put = vi.fn();
    const fetch = vi.fn(async () => {
      throw new Error("no network");
    });
    runInNewContext(readFileSync("public/sw.js", "utf8"), {
      self: { addEventListener: (name: string, fn: (event: unknown) => void) => (handlers[name] = fn) },
      caches: { match, put },
      fetch,
    });
    const respondWith = vi.fn();
    handlers.fetch!({ request: { mode: "cors" }, respondWith });
    expect(respondWith).not.toHaveBeenCalled();

    handlers.fetch!({ request: { mode: "navigate" }, respondWith });
    await expect(respondWith.mock.calls[0]![0]).resolves.toBe("offline screen");
    expect(match).toHaveBeenCalledWith("/offline.html");
    expect(put).not.toHaveBeenCalled();
  });
});
