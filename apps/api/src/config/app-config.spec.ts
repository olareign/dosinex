import { describe, expect, it, vi } from "vitest";
import { loadEnv } from "./app-config.js";

const base = { DATABASE_URL: "postgres://u:p@localhost:5432/db", INTERNAL_API_SECRET: "x".repeat(40) };

describe("configuration", () => {
  it("starts with only a database", () => {
    const env = loadEnv(base);
    expect(env.PORT).toBe(3007);
    expect(env.EMAIL_TYPE).toBe("off");
    expect(env.JOBS_ENABLED).toBe(false);
  });
  it("refuses to start without a database, naming the setting", () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });
  it("refuses to start without the shared secret, or with a short one", () => {
    expect(() => loadEnv({ DATABASE_URL: base.DATABASE_URL })).toThrow(/INTERNAL_API_SECRET/);
    expect(() => loadEnv({ ...base, INTERNAL_API_SECRET: "short" })).toThrow(/INTERNAL_API_SECRET/);
  });
  it("refuses resend mail without its key and sender", () => {
    expect(() => loadEnv({ ...base, EMAIL_TYPE: "resend" })).toThrow(/RESEND_API_KEY/);
  });
  it("refuses console mail in production", () => {
    expect(() => loadEnv({ ...base, NODE_ENV: "production", EMAIL_TYPE: "console" })).toThrow(/Console email/);
  });
  it("refuses a Redis setting that is not just an address, without echoing it", () => {
    const bad = "redis-cli -u redis://default:secret-pass@host:6379";
    expect(() => loadEnv({ ...base, REDIS_URL: bad })).toThrow(/REDIS_URL must be a redis:\/\/ or rediss:\/\/ address/);
    try {
      loadEnv({ ...base, REDIS_URL: bad });
    } catch (err) {
      expect(String(err)).not.toContain("secret-pass");
    }
    expect(loadEnv({ ...base, REDIS_URL: "rediss://default:p@host:6380" }).REDIS_URL).toBe(
      "rediss://default:p@host:6380",
    );
  });
  it("refuses jobs without Redis", () => {
    expect(() => loadEnv({ ...base, JOBS_ENABLED: "true" })).toThrow(/REDIS_URL/);
  });
  it("never puts a value in the error", () => {
    try {
      loadEnv({ ...base, EMAIL_TYPE: "resend", RESEND_API_KEY: "re_secret_value" });
    } catch (err) {
      expect(String(err)).not.toContain("re_secret_value");
    }
  });
});

describe("Paystack key", () => {
  it("keeps a live key, and a test key outside production", async () => {
    const { usablePaystackKey } = await import("./app-config.js");
    expect(usablePaystackKey("production", "sk_live_abc123")).toBe("sk_live_abc123");
    expect(usablePaystackKey("development", "sk_test_abc123")).toBe("sk_test_abc123");
  });
  it("switches payments off, without failing, for a test key in production or a malformed key", async () => {
    const { usablePaystackKey } = await import("./app-config.js");
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(usablePaystackKey("production", "sk_test_abc123")).toBeUndefined();
    expect(usablePaystackKey("production", "pk_live_abc123")).toBeUndefined();
    expect(usablePaystackKey("production", "sk_live_abc 123")).toBeUndefined();
    expect(usablePaystackKey("production", undefined)).toBeUndefined();
    // Only an explicit opt-in lets a test key run in production (owner review before going live).
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(usablePaystackKey("production", "sk_test_abc123", true)).toBe("sk_test_abc123");
    expect(usablePaystackKey("production", "pk_test_abc123", true)).toBeUndefined();
    warn.mockRestore();
    spy.mockRestore();
  });
});
