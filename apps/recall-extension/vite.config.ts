import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { manifest } from "./manifest";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

/** RECALL_URL: the Recall this build talks to. FOR_STORE=true leaves out the key that fixes the unpacked id. */
const recall = new URL(process.env.RECALL_URL || "https://recall.dosinex.com").origin;
if (!recall.startsWith("https://") && !recall.startsWith("http://localhost:"))
  throw new Error("RECALL_URL must start with https:// (or http://localhost: on your own computer)");

export default defineConfig({
  base: "./",
  define: { __RECALL_URL__: JSON.stringify(recall) },
  build: {
    outDir: process.env.OUT_DIR || "dist",
    target: "chrome116",
    modulePreload: false,
    // The browser loads files from disk, and a store reviewer can read them.
    minify: false,
    rollupOptions: {
      input: { panel: "panel.html", welcome: "welcome.html", background: "src/background.ts", card: "src/card.ts" },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
  plugins: [
    {
      name: "manifest",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "manifest.json",
          source: JSON.stringify(manifest(recall, version, process.env.FOR_STORE === "true"), null, 2),
        });
      },
    },
  ],
  test: { include: ["src/**/*.test.ts", "*.test.ts"] },
});
