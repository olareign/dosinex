import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { launchPictures } from "@dosinex/recall/install";
import manifest from "@/app/manifest";

describe("manifest and service worker", () => {
  it("lists icons that exist, including a maskable one", () => {
    const icons = manifest().icons ?? [];
    for (const icon of icons) expect(existsSync(`public${icon.src.split("?")[0]}`)).toBe(true);
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("has a picture for every iPhone, and every scene the app opens on", () => {
    for (const { url } of launchPictures()) expect(existsSync(`public${url}`)).toBe(true);
    for (const name of ["light", "dark", "sky-light", "sky-dark"])
      expect(existsSync(`public/opening/${name}.svg`)).toBe(true);
  });

  it("only answers page loads, from the network, and falls back to the offline screen", async () => {
    const handlers: Record<string, (event: unknown) => void> = {};
    const match = vi.fn(async () => "offline screen");
    const put = vi.fn();
    const fetch = vi.fn(async () => {
      throw new Error("no network");
    });
    runInNewContext(readFileSync("public/sw.js", "utf8"), {
      URL,
      self: { addEventListener: (name: string, fn: (event: unknown) => void) => (handlers[name] = fn) },
      caches: { match, put },
      fetch,
    });
    const respondWith = vi.fn();
    handlers.fetch!({ request: { mode: "cors", url: "https://dosinex.example/api/view" }, respondWith });
    expect(respondWith).not.toHaveBeenCalled();

    handlers.fetch!({ request: { mode: "navigate", url: "https://dosinex.example/login" }, respondWith });
    await expect(respondWith.mock.calls[0]![0]).resolves.toBe("offline screen");
    expect(match).toHaveBeenCalledWith("/offline.html");
    expect(put).not.toHaveBeenCalled();

    // The opening scene comes from the device, so it is there at once.
    handlers.fetch!({ request: { mode: "no-cors", url: "https://dosinex.example/opening/light.svg" }, respondWith });
    await respondWith.mock.calls[1]![0];
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
