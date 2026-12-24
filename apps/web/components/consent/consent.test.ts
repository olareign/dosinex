import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("consent", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("asks a new visitor, then remembers the answer", async () => {
    vi.stubGlobal("localStorage", fakeStorage());
    const { accept, hasConsent, subscribe } = await import("./consent");
    const listener = vi.fn();
    subscribe(listener);
    expect(hasConsent("1 May 2026")).toBe(false);
    accept("1 May 2026");
    expect(hasConsent("1 May 2026")).toBe(true);
    expect(listener).toHaveBeenCalledOnce();
  });

  it("asks again when the policy date changes", async () => {
    vi.stubGlobal("localStorage", fakeStorage());
    const { accept, hasConsent } = await import("./consent");
    accept("1 May 2026");
    expect(hasConsent("2 May 2026")).toBe(false);
  });

  it("keeps the answer for the visit when storage is refused", async () => {
    const refuse = () => {
      throw new Error("denied");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });
    const { accept, hasConsent } = await import("./consent");
    expect(hasConsent("1 May 2026")).toBe(false);
    accept("1 May 2026");
    expect(hasConsent("1 May 2026")).toBe(true);
  });
});
