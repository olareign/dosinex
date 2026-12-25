// Takes the picture shown when someone shares a link to Recall: the landing page itself.
// Run it after the landing page changes, once it is live: node scripts/share-picture.mjs
import { chromium } from "@playwright/test";

const site = process.argv[2] ?? "https://recall.dosinex.com";
const browser = await chromium.launch({ channel: "chrome" });
// Wide enough to show the product under the headline, then saved at the 1200 x 630 that link previews use.
const WIDTH = 1600;
const page = await browser.newPage({
  viewport: { width: WIDTH, height: (WIDTH * 630) / 1200 },
  deviceScaleFactor: 1200 / WIDTH,
  colorScheme: "light",
  reducedMotion: "reduce",
});
await page.goto(site, { waitUntil: "networkidle" });
// The privacy question, the invitation to install and the developer badge are not part of the page.
await page.addStyleTag({ content: ".consent, .getapp, nextjs-portal { display: none !important; }" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await page.screenshot({ path: process.argv[3] ?? "app/opengraph-image.png" });
await browser.close();
