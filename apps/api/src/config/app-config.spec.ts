import { describe, expect, it } from "vitest";
import { loadEnv } from "./app-config.js";

const base = { DATABASE_URL: "postgres://u:p@localhost:5432/db" };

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
  it("refuses resend mail without its key and sender", () => {
    expect(() => loadEnv({ ...base, EMAIL_TYPE: "resend" })).toThrow(/RESEND_API_KEY/);
  });
  it("refuses console mail in production", () => {
    expect(() => loadEnv({ ...base, NODE_ENV: "production", EMAIL_TYPE: "console" })).toThrow(/Console email/);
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
