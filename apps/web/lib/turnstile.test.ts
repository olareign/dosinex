import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./env", () => ({ env: () => ({ NODE_ENV: "test", TURNSTILE_SECRET_KEY: undefined }) }));
const { turnstileMessage, turnstileSecret, verifyTurnstile } = await import("./turnstile");

const answer = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe("Turnstile", () => {
  it("is off without a secret, so local and test runs are not blocked", async () => {
    expect(await verifyTurnstile("anything", "1.2.3.4")).toBe("off");
  });

  it("refuses Cloudflare's test secret in production (the check turns off and logs)", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(turnstileSecret({ secret: "1x0000000000000000000000000000000AA", nodeEnv: "production" })).toBeUndefined();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
    expect(turnstileSecret({ secret: "1x0000000000000000000000000000000AA", nodeEnv: "development" })).toBeDefined();
  });

  it("passes only when Cloudflare says success", async () => {
    const ok = answer({ success: true });
    expect(await verifyTurnstile("tok", "1.2.3.4", { secret: "real-secret-value", fetch: ok })).toBe("ok");
    const sent = (ok.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
    expect(sent.get("response")).toBe("tok");
    expect(sent.get("remoteip")).toBe("1.2.3.4");
    expect(
      await verifyTurnstile("tok", "1.2.3.4", { secret: "real-secret-value", fetch: answer({ success: false }) }),
    ).toBe("failed");
  });

  it("fails a missing or oversized token without calling Cloudflare", async () => {
    const f = answer({ success: true });
    expect(await verifyTurnstile("", "ip", { secret: "real-secret-value", fetch: f })).toBe("failed");
    expect(await verifyTurnstile(null, "ip", { secret: "real-secret-value", fetch: f })).toBe("failed");
    expect(await verifyTurnstile("x".repeat(3000), "ip", { secret: "real-secret-value", fetch: f })).toBe("failed");
    expect(f).not.toHaveBeenCalled();
  });

  it("reports unavailable when Cloudflare errors or times out, never ok", async () => {
    const down = vi.fn(async () => {
      throw new Error("timeout");
    });
    expect(await verifyTurnstile("tok", "ip", { secret: "real-secret-value", fetch: down })).toBe("unavailable");
    expect(await verifyTurnstile("tok", "ip", { secret: "real-secret-value", fetch: answer({}, false) })).toBe(
      "unavailable",
    );
    expect(turnstileMessage("unavailable")).toMatch(/try again/i);
    expect(turnstileMessage("ok")).toBeNull();
  });
});
