import { defineConfig } from "@playwright/test";

/*
 * The whole product, front to back: a real API with its own throwaway database, the real web app, and a stand-in for
 * Dosinex (e2e/stack.mjs). Nothing leaves this computer.
 */
const LAST = ["switches.spec.ts", "connect.spec.ts"];
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 3,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3110",
    channel: "chrome",
    trace: "retain-on-failure",
    launchOptions: {
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        ...(process.env.SPEECH_CLIP ? [`--use-file-for-fake-audio-capture=${process.env.SPEECH_CLIP}%noloop`] : []),
      ],
    },
  },
  projects: [
    {
      name: "phone",
      testIgnore: LAST,
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    { name: "desktop", testIgnore: LAST, use: { viewport: { width: 1280, height: 820 } } },
    // Turns features off for everyone, so it waits for the others.
    {
      name: "switches",
      testMatch: "switches.spec.ts",
      dependencies: ["phone", "desktop"],
      use: { viewport: { width: 390, height: 844 } },
    },
    {
      name: "connect",
      testMatch: "connect.spec.ts",
      dependencies: ["switches"],
      use: { viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: "node e2e/stack.mjs",
    url: "http://localhost:3110/",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
