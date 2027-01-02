import { defineConfig } from "@playwright/test";

/* The built app itself, against Recall's own test stack. Nothing leaves this computer, and nothing is said out loud. */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [["list"]],
  webServer: {
    command:
      "pnpm --filter @dosinex/recall-api build && pnpm --filter @dosinex/recall-web build && RECALL_URL=http://localhost:3110 OUT_DIR=.e2e-dist npx vite build && node ../recall-web/e2e/stack.mjs",
    url: "http://localhost:3110/",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
