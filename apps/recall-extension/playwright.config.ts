import { defineConfig } from "@playwright/test";

/*
 * The built extension, loaded unpacked into the Chrome installed here, against Recall's own test stack (real API, real
 * web app, a stand-in for Dosinex). Nothing leaves this computer.
 */
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  timeout: 45_000,
  // The switch and the visitor are shared by every test.
  workers: 1,
  reporter: [["list"]],
  webServer: {
    command: "RECALL_URL=http://localhost:3110 OUT_DIR=.e2e-dist npx vite build && node ../recall-web/e2e/stack.mjs",
    url: "http://localhost:3110/",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
