import { describe, expect, it } from "vitest";
import { loadEnv } from "./config.js";

const good = {
  NODE_ENV: "production",
  DATABASE_URL: "postgres://u:p@h/db",
  RECALL_WEB_SECRET: "w".repeat(32),
  DOSINEX_SHARED_SECRET: "d".repeat(32),
  DOSINEX_API_URL: "https://api.example.com",
};
describe("settings", () => {
  it("starts with everything it needs, AI or not", () => {
    expect(loadEnv(good).ANTHROPIC_API_KEY).toBeUndefined();
    expect(loadEnv({ ...good, RECALL_TESTERS: " A@b.co, c@d.co ," }).RECALL_TESTERS).toEqual(["a@b.co", "c@d.co"]);
  });
  it.each(["DATABASE_URL", "RECALL_WEB_SECRET", "DOSINEX_SHARED_SECRET", "DOSINEX_API_URL"])(
    "refuses to start without %s, and names it",
    (name) => {
      expect(() => loadEnv({ ...good, [name]: undefined })).toThrow(name);
    },
  );
  it("refuses development shortcuts in production, without printing values", () => {
    expect(() => loadEnv({ ...good, DATABASE_URL: "pglite:memory" })).toThrow(/production/);
    try {
      loadEnv({ ...good, RECALL_WEB_SECRET: "tiny-secret" });
      expect.unreachable();
    } catch (e) {
      expect(String(e)).not.toContain("tiny-secret");
    }
  });
});
