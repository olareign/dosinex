import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

/** RECALL_URL: the Recall this build opens. */
const origin = (value: string | undefined, usual: string) => {
  const url = new URL(value || usual).origin;
  if (!url.startsWith("https://") && !url.startsWith("http://localhost:"))
    throw new Error(`${url} must start with https:// (or http://localhost: on your own computer)`);
  return url;
};
const here = (path: string) => new URL(path, import.meta.url);

export default defineConfig({
  define: {
    __RECALL_URL__: JSON.stringify(origin(process.env.RECALL_URL, "https://recall.dosinex.com")),
  },
  ssr: { noExternal: true },
  build: {
    outDir: process.env.OUT_DIR || "dist",
    emptyOutDir: true,
    ssr: true,
    target: "node24",
    minify: false,
    rollupOptions: {
      input: {
        main: "src/main.ts",
        page: "src/page.ts",
        overlay: "src/overlay.ts",
        welcome: "src/welcome-bridge.ts",
        "welcome-page": "src/welcome-page.ts",
        "toast-bridge": "src/toast-bridge.ts",
        "toast-page": "src/toast-page.ts",
        // The desktop app's own card. It speaks the same messages the extension's card did.
        card: "src/card-app.ts",
      },
      external: ["electron", /^node:/],
      output: { format: "cjs", entryFileNames: "[name].cjs", chunkFileNames: "[name].cjs" },
    },
  },
  plugins: [
    {
      name: "files",
      generateBundle() {
        const emit = (fileName: string, from: string) =>
          this.emitFile({ type: "asset", fileName, source: readFileSync(here(from)) });
        emit("card.html", "src/card.html");
        emit("tag.html", "src/tag.html");
        emit("toast.html", "src/toast.html");
        emit("quick.html", "src/quick.html");
        emit("offline.html", "src/offline.html");
        emit("opening.html", "src/opening.html");
        emit("welcome.html", "src/welcome.html");
        // Schibsted Grotesk, Recall's typeface (SIL Open Font License, assets/OFL-schibsted-grotesk.txt).
        emit("schibsted-grotesk.woff2", "assets/schibsted-grotesk.woff2");
        // Recall's DXR logo: the Dosinex D joined to the XR. The owner's choice (Dec 23, again on Dec 31).
        emit("logo.svg", "../recall-web/public/brand/recall.svg");
        emit("logo-dark.svg", "../recall-web/public/brand/recall-dark.svg");
        emit("icon.png", "../recall-extension/public/icons/128.png");
      },
    },
  ],
  test: { include: ["src/**/*.test.ts"] },
});
