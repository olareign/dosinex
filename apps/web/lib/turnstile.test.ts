import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./env", () => ({
  env: () => ({ NODE_ENV: "test", TURNSTILE_SECRET_KEY: undefined }),
  publicSiteUrl: () => new URL("https://dosinex.com"),
}));
const { turnstileMessage, turnstileSecret, verifyTurnstile } = await import("./turnstile");

const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

const PASSED = { success: true, action: "login", hostname: "dosinex.com" };

describe("Turnstile", () => {
  it("is off without a secret, so local and test runs are not blocked", async () => {
    expect(await verifyTurnstile("anything", "1.2.3.4", "login")).toBe("off");
  });

  it("refuses Cloudflare's test secret in production (the check turns off and logs)", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(turnstileSecret({ secret: "1x0000000000000000000000000000000AA", nodeEnv: "production" })).toBeUndefined();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
    expect(turnstileSecret({ secret: "1x0000000000000000000000000000000AA", nodeEnv: "development" })).toBeDefined();
  });

  it("passes only when Cloudflare says success", async () => {
    const ok = answer(PASSED);
    expect(await verifyTurnstile("tok", "1.2.3.4", "login", { secret: "real-secret-value", fetch: ok })).toBe("ok");
    const sent = (ok.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
    expect(sent.get("response")).toBe("tok");
    expect(sent.get("remoteip")).toBe("1.2.3.4");
    expect(
      await verifyTurnstile("tok", "1.2.3.4", "login", {
        secret: "real-secret-value",
        fetch: answer({ success: false }),
      }),
    ).toBe("failed");
  });

  it("fails a missing or oversized token without calling Cloudflare", async () => {
    const f = answer(PASSED);
    expect(await verifyTurnstile("", "ip", "login", { secret: "real-secret-value", fetch: f })).toBe("failed");
    expect(await verifyTurnstile(null, "ip", "login", { secret: "real-secret-value", fetch: f })).toBe("failed");
    expect(await verifyTurnstile("x".repeat(3000), "ip", "login", { secret: "real-secret-value", fetch: f })).toBe(
      "failed",
    );
    expect(f).not.toHaveBeenCalled();
  });

  it("reports unavailable when Cloudflare errors or times out, never ok", async () => {
    const down = vi.fn(async () => {
      throw new Error("timeout");
    });
    expect(await verifyTurnstile("tok", "ip", "login", { secret: "real-secret-value", fetch: down })).toBe(
      "unavailable",
    );
    expect(await verifyTurnstile("tok", "ip", "login", { secret: "real-secret-value", fetch: answer({}, false) })).toBe(
      "unavailable",
    );
    expect(turnstileMessage("unavailable")).toMatch(/try again/i);
    expect(turnstileMessage("ok")).toBeNull();
  });

  it("refuses a real token that was made for another form or another site", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const check = (over: object) =>
      verifyTurnstile("tok", "ip", "login", { secret: "real-secret-value", fetch: answer({ ...PASSED, ...over }) });
    expect(await check({})).toBe("ok");
    expect(await check({ hostname: "www.dosinex.com" })).toBe("ok");
    expect(await check({ action: "signup" })).toBe("failed");
    expect(await check({ action: undefined })).toBe("failed");
    expect(await check({ hostname: "dosinex.com.example.test" })).toBe("failed");
    expect(await check({ hostname: undefined })).toBe("failed");
  });

  it("accepts Cloudflare's test key locally, whose answer names no form or site", async () => {
    const deps = { secret: "1x0000000000000000000000000000000AA", nodeEnv: "development" };
    expect(await verifyTurnstile("tok", "ip", "login", { ...deps, fetch: answer({ success: true }) })).toBe("ok");
  });
});
