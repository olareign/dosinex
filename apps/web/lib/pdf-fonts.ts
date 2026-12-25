import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import { Font } from "@react-pdf/renderer";

/* The fonts every PDF is drawn with. Importing this file registers them. */

// Embedded rather than the built-in Helvetica/Times: those cannot draw the Yoruba dot-below letters (Ọ, ẹ, ṣ) or
// the Naira sign, and print them as the wrong characters. Tinos and Arimo have the same metrics, so layouts match.
// The folder is traced into the serverless bundle by next.config.ts.
// The server runs from the app folder (apps/web) in dev, in tests and on Vercel; the repo-root candidate covers hosts
// that start from the monorepo root. A missing folder fails loudly rather than with a PDF full of wrong characters.
const found = [path.join(process.cwd(), "lib", "fonts"), path.join(process.cwd(), "apps", "web", "lib", "fonts")].find(
  (dir) => existsSync(path.join(dir, "Arimo-Regular.ttf")),
);
if (!found) throw new Error(`CV fonts not found; looked in ${process.cwd()}/lib/fonts. See lib/fonts/README.md.`);
export const FONT_DIR = found;
const fontFile = (name: string) => path.join(FONT_DIR, name);
for (const family of ["Arimo", "Tinos"]) {
  Font.register({
    family,
    fonts: [
      { src: fontFile(`${family}-Regular.ttf`) },
      { src: fontFile(`${family}-Bold.ttf`), fontWeight: "bold" },
      { src: fontFile(`${family}-Italic.ttf`), fontStyle: "italic" },
    ],
  });
}

// Never split words across lines. Automatic hyphenation breaks "backend" into "back-" and "end" in the
// PDF's text, so an ATS keyword search for it fails.
Font.registerHyphenationCallback((word) => [word]);
