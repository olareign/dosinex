// The speech engine starts its own workers and loads its .wasm from beside itself, so it is served as plain files from
// /speech instead of going through the bundler. Copied from node_modules on install of each build; never committed.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const from = path.join(root, "node_modules/@moonshine-ai/moonshine-wasm/dist");
const to = path.join(root, "public/speech");
if (!existsSync(from)) throw new Error("The speech engine is not installed. Run pnpm install.");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true, dereference: true, filter: (f) => !/\.(d\.ts|map)$/.test(f) });

// The engine that finds the person in a picture, for changing the background. The same way, for the same reason.
const finder = path.join(root, "node_modules/@mediapipe/selfie_segmentation");
const place = path.join(root, "public/backdrops/engine");
if (!existsSync(finder)) throw new Error("The background engine is not installed. Run pnpm install.");
rmSync(place, { recursive: true, force: true });
mkdirSync(place, { recursive: true });
for (const f of readdirSync(finder))
  if (/\.(js|wasm|data|binarypb|tflite)$/.test(f))
    writeFileSync(path.join(place, f), readFileSync(path.join(finder, f)));
