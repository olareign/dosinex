// Runs a throwaway Recall on this computer with the browser extension switched on, and builds an extension that talks to
// it. All data is made up and lives in memory. Stop it with Ctrl+C.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { signToken } from "@dosinex/recall/tokens";

const here = fileURLToPath(new URL("..", import.meta.url));
execFileSync("npx", ["vite", "build", "--logLevel", "error"], {
  cwd: here,
  stdio: "inherit",
  env: { ...process.env, RECALL_URL: "http://localhost:3110", OUT_DIR: "dist-local" },
});
await import("../../recall-web/e2e/stack.mjs");

const settings = "http://localhost:3117/v1/admin/settings";
// The made-up secret of the test stack.
const headers = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: "owner@example.com", secret: "x".repeat(40) })}`,
});
const now = await (await fetch(settings, { headers: headers() })).json();
now.settings.features.extension = true;
const saved = await fetch(settings, { method: "PUT", headers: headers(), body: JSON.stringify(now) });
if (!saved.ok) throw new Error(`Could not switch the extension on (${saved.status})`);
console.log(`
Recall is running at http://localhost:3110 with the extension switched on.

  1. Load this folder in Chrome or Edge: ${here}dist-local
  2. Open http://localhost:3110/sign-in and choose Try the demo.
  3. Open the extension and choose Sign in.
`);
