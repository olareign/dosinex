// The speech engine starts its own workers and loads its .wasm from beside itself, so it is served as plain files from
// /speech instead of going through the bundler. Copied from node_modules on install of each build; never committed.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const from = path.join(root, "node_modules/@moonshine-ai/moonshine-wasm/dist");
const to = path.join(root, "public/speech");
if (!existsSync(from)) throw new Error("The speech engine is not installed. Run pnpm install.");
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true, dereference: true, filter: (f) => !/\.(d\.ts|map)$/.test(f) });
