import { defineConfig } from "vitest/config";

// Every test runs against a real Postgres in the process (PGlite) with Recall's own migrations applied.
export default defineConfig({
  test: { include: ["src/**/*.spec.ts"], environment: "node", testTimeout: 30_000, hookTimeout: 60_000 },
});
