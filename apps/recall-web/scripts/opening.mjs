/*
 * Draws what an installed app shows while it opens, for Recall and for Dosinex:
 *   public/opening/{light,dark}.svg    the moving scene, with its own motion inside, so a page only needs a background
 *   public/opening/sky-*.svg           the colours behind it, stretched over any window
 *   public/opening/ios-*.png           the still picture an iPhone shows first, one for each screen size
 * Run it after changing the logo or a scene: node scripts/opening.mjs (from apps/recall-web).
 * When a scene changes, raise the cache name in that app's public/sw.js, or installed apps keep the old one.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { LAUNCH_SIZES } from "@dosinex/recall/install";

const LOGO = {
  recall: {
    name: "Recall",
    box: [-3, -3, 196, 170],
    stroke: 5,
    ground: { light: "#ffffff", dark: "#0f1024" },
    paths: [
      "M0 164L114 0H146A48 48 0 0 1 146 96H83.27L36 164ZM130.54 28L102.73 68H146A20 20 0 0 0 146 28Z",
      "M0 0L36 0L67.68 45.58L49.68 71.47Z",
      "M89.56 108L132.56 108L171.49 164L128.49 164Z",
    ],
  },
  dosinex: {
    name: "Dosinex",
    box: [129, 90, 317, 274],
    stroke: 0,
    ground: { light: "#fafafd", dark: "#0c0e1d" },
    paths: [
      "M173.5 90H309A137 137 0 0 1 309 364H248.5Q241.5 364 245.3 358L284 301.5Q288 296 298 296H303.5A69.5 69.5 0 0 0 303.5 157H232Q217.5 157 207 144.3L169 96Q165 90 173.5 90Z",
      "M147.5 159.5H209C222 159.5 228 171 221 182L144.5 292.5Q138.5 298 138.5 289V168.5Q138.5 159.5 147.5 159.5Z",
      "M224 230H250C276 230 288 254 275.5 274L217.5 357Q213.5 363.5 206 363.5H134Q125.5 363.5 131 354.5L207.5 243.5Q214 230 224 230Z",
    ],
  },
};

let n = 0;
const id = () => `i${n++}`;
const rect = (x, y, w, h, fill, r = 0, more = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
/** A layer that moves by itself. `i` sets its turn, so neighbours are never in step. */
const layer = (kind, i, inner) => `<g class="${kind}" style="--i:${i}">${inner}</g>`;

/** Logo height and middle, in the scene's own units. The still pictures use the same numbers, so nothing jumps. */
const MARK = { width: 118, middle: 236 };
function mark(app, dark) {
  const { box, stroke, paths } = LOGO[app];
  const scale = MARK.width / box[2];
  const [a, b] = [id(), id()];
  const fills = [`url(#${a})`, `url(#${b})`, dark ? "#d3c8ff" : "#21128e"];
  const down = (key, from, to) =>
    `<linearGradient id="${key}" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>`;
  return (
    `<defs>${down(a, "#7249f4", "#4b20f0")}${down(b, "#a481f4", "#7244f4")}</defs>` +
    `<g transform="translate(${138 - MARK.width / 2} ${MARK.middle - (box[3] * scale) / 2}) scale(${scale}) translate(${-box[0]} ${-box[1]})">` +
    paths
      .map((d, i) => {
        const line = stroke ? ` stroke="${fills[i]}" stroke-width="${stroke}" stroke-linejoin="round"` : "";
        return `<path class="p${i + 1}" fill-rule="evenodd" d="${d}" fill="${fills[i]}"${line}/>`;
      })
      .join("") +
    "</g>"
  );
}

/** Dosinex: see-through CVs and folders rise around the logo. */
function files(dark) {
  const line = dark ? "#cfc5ff" : "#b9a8ff";
  const cv = (w, h) =>
    rect(0, 0, w, h, "#fff", 8, `fill-opacity="${dark ? 0.13 : 0.82}" stroke="${dark ? "#ffffff40" : "#cbbcff"}"`) +
    `<circle cx="${w * 0.24}" cy="${h * 0.2}" r="${w * 0.11}" fill="#7249f4" opacity=".8"/>` +
    `<path d="M${w * 0.44} ${h * 0.15}h${w * 0.4}M${w * 0.44} ${h * 0.25}h${w * 0.26}${[0.45, 0.58, 0.71, 0.84]
      .map((y, i) => `M${w * 0.14} ${h * y}h${w * (i % 2 ? 0.5 : 0.72)}`)
      .join("")}" stroke="${line}" stroke-width="${w * 0.055}" stroke-linecap="round"/>`;
  const folder = (w) => {
    const r = w * 0.08;
    return (
      `<path d="M0 ${w * 0.14}q0-${r} ${r}-${r}h${w * 0.28}l${w * 0.1} ${w * 0.12}h${w * 0.46}q${r} 0 ${r} ${r}v${w * 0.46}q0 ${r}-${r} ${r}H${r}q-${r} 0-${r}-${r}z" fill="#ffb877" fill-opacity="${dark ? 0.85 : 1}"/>` +
      rect(0, w * 0.28, w, w * 0.52, dark ? "#ffcf9e" : "#ffcb99", w * 0.07)
    );
  };
  return [
    [cv(74, 96), 14, 40, -10],
    [folder(70), 186, 58, 9],
    [cv(56, 72), 226, 168, 14],
    [cv(50, 64), -14, 196, 8],
    [cv(92, 118), -10, 392, 12],
    [folder(88), 176, 372, -9],
    [cv(66, 86), 108, 452, -6],
    [cv(60, 78), 214, 476, 11],
    [cv(44, 56), 112, 16, 5],
  ]
    .map(([art, x, y, turn], i) => layer("rise", i, `<g transform="translate(${x} ${y}) rotate(${turn})">${art}</g>`))
    .join("");
}

/** Four people, drawn and made up. */
const PEOPLE = [
  { skin: "#8d5a3b", hair: "#1c1333", top: "#ffb877", look: "long" },
  { skin: "#5d3a26", hair: "#120c22", top: "#7249f4", look: "beard" },
  { skin: "#a86f4a", hair: "#2a1a12", top: "#fff", look: "bun" },
  { skin: "#f0c2a0", hair: "#7a4a2b", top: "#4b20f0", look: "long" },
];
function person({ skin, hair, top, look }) {
  const over = {
    long: `<path d="M29 34a16 16 0 0 1 32 0q-10-2-15-9-5 8-17 9z" fill="${hair}"/>`,
    beard: `<path d="M29.500 32a15.500 15.500 0 0 1 31 0q-4-7-15.500-7t-15.500 7z" fill="${hair}"/><path d="M35 39q10 9 20 0v3q-3 7-10 7t-10-7z" fill="${hair}" opacity=".85"/>`,
    bun: `<path d="M29 34a16 16 0 0 1 32 0q-6-8-16-8t-16 8z" fill="${hair}"/><circle cx="45" cy="14" r="7" fill="${hair}"/>`,
  };
  const behind =
    look === "long" ? `<path d="M27 58V32a18 18 0 0 1 36 0v26q-6 3-9 0V36H36v22q-4 3-9 0z" fill="${hair}"/>` : "";
  return (
    `<path d="M12 80q2-26 33-27 31 1 33 27z" fill="${top}"/>${rect(38, 42, 14, 16, skin, 6)}${behind}` +
    `<circle cx="45" cy="33" r="15" fill="${skin}"/>${over[look]}` +
    `<circle cx="39.500" cy="34" r="1.700" fill="#120c22"/><circle cx="50.500" cy="34" r="1.700" fill="#120c22"/>` +
    `<path d="M40.500 40q4.500 3.500 9 0" stroke="${look === "beard" ? "#fff" : "#120c22"}" stroke-width="1.700" fill="none" stroke-linecap="round"/>`
  );
}
/** Recall: people on a call float in circles around the logo, one of them is talking, and an answer comes up. */
function call(dark) {
  const ink = dark ? "#fff" : "#4b20f0";
  const face = (x, y, r, fill, who, i, talking) => {
    const cut = id();
    const rings = [0, 1, 2]
      .map(
        (k) =>
          `<circle class="ring" style="--i:${k}" cx="${x}" cy="${y}" r="${r + 8}" fill="none" stroke="${dark ? "#d3c8ff" : "#4b20f0"}" stroke-width="2.500"/>`,
      )
      .join("");
    return layer(
      "rise",
      i,
      `<g>${talking ? rings : ""}<clipPath id="${cut}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>` +
        `<g clip-path="url(#${cut})">${rect(x - r, y - r, r * 2, r * 2, fill)}` +
        `<g transform="translate(${x - r * 1.184} ${y - r}) scale(${(r * 2) / 76})">${layer("nod", who, person(PEOPLE[who]))}</g></g>` +
        `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${talking ? "#7249f4" : dark ? "#ffffff38" : "#fff"}" stroke-width="${talking ? 4 : 3}"/></g>`,
    );
  };
  const paths = [124, 196, 268]
    .map(
      (r) =>
        `<circle cx="138" cy="250" r="${r}" fill="none" stroke="${ink}" stroke-opacity="${dark ? 0.13 : 0.16}" stroke-width="1.500"${r === 196 ? ' stroke-dasharray="3 9" stroke-linecap="round"' : ""}/>`,
    )
    .join("");
  const answer =
    rect(0, 0, 176, 64, "#fff", 16, 'stroke="#4b20f022"') +
    rect(13, 13, 24, 24, "#4b20f0", 8) +
    '<path d="M20 25l4 4 7-8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M48 20h110M48 32h68M14 50h146" stroke="#21128e" stroke-width="4.500" stroke-linecap="round" opacity=".72"/>';
  return (
    paths +
    face(52, 112, 36, dark ? "#4a3da8" : "#cbbcff", 0, 0) +
    face(214, 86, 42, dark ? "#7a4b57" : "#ffd9bd", 1, 1) +
    face(258, 214, 24, dark ? "#29563f" : "#c9efd9", 3, 2) +
    face(18, 250, 22, dark ? "#6b3f6e" : "#ffd3e4", 2, 3) +
    face(198, 420, 56, dark ? "#254a6b" : "#bfe0ff", 2, 1, true) +
    face(48, 392, 30, dark ? "#7a4b57" : "#ffe3b8", 0, 4) +
    `<g transform="translate(24 474)">${layer("pop", 0, answer)}</g>`
  );
}

/*
 * The logo starts whole, exactly as the phone's own still picture showed it, then its pieces part and slide back
 * together. Only opacity and position move. With motion switched off everything simply stands in its place.
 */
const MOTION = `
@media (prefers-reduced-motion:no-preference){
.scene{animation:in .45s ease-out backwards}
.p1,.p2,.p3{transform-box:fill-box;animation:.95s cubic-bezier(.2,.8,.2,1) backwards}
.p1{animation-name:a}.p2{animation-name:b;animation-delay:.08s}.p3{animation-name:c;animation-delay:.16s}
.name{animation:up .34s .95s cubic-bezier(.2,.7,.2,1) backwards}
.rise{animation:rise calc(2.6s + var(--i)*.3s) cubic-bezier(.2,.6,.3,1) backwards}
.rise>*{animation:bob calc(3s + var(--i)*.3s) ease-in-out infinite alternate}
.ring{transform-box:fill-box;transform-origin:50% 50%;animation:ring 2.4s calc(var(--i)*-.8s) ease-out infinite}
.nod{animation:nod 2.2s calc(var(--i)*-1.1s) ease-in-out infinite alternate}
.pop{transform-box:fill-box;transform-origin:50% 100%;animation:pop .45s 1.05s cubic-bezier(.2,1.3,.4,1) backwards}
}
@keyframes in{from{opacity:0}}
@keyframes a{0%{transform:none}28%{opacity:0;transform:translate(40%,-30%)}}
@keyframes b{0%{transform:none}28%{opacity:0;transform:translate(-45%,-14%)}}
@keyframes c{0%{transform:none}28%{opacity:0;transform:translate(-24%,48%)}}
@keyframes up{from{opacity:0;transform:translateY(10px)}}
@keyframes rise{from{opacity:0;transform:translateY(120px)}}
@keyframes bob{from{translate:0 -5px}to{translate:0 7px}}
@keyframes ring{from{opacity:.55;transform:scale(.5)}to{opacity:0;transform:scale(1.5)}}
@keyframes nod{to{transform:translateY(3px)}}
@keyframes pop{from{opacity:0;transform:scale(.5)}}`;

/** Twice as wide as a phone, so a computer's window shows the whole scene and a phone shows its middle. */
const svg = (app, dark, moving) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-142 0 560 570">` +
  (moving ? `<style>${MOTION}</style><g class="scene">${app === "recall" ? call(dark) : files(dark)}</g>` : "") +
  mark(app, dark) +
  (moving
    ? `<text class="name" x="138" y="322" text-anchor="middle" font-family="Figtree,'Schibsted Grotesk',system-ui,-apple-system,Roboto,sans-serif" font-weight="700" font-size="23" letter-spacing="-.2" fill="${dark ? "#f2f1fd" : "#17133a"}">${LOGO[app].name}</text>`
    : "") +
  "</svg>";
const SKY = {
  recall: {
    light: { down: ["#fbf7ff", "#e6dcff", "#c4b2ff"], pink: 0.5, blue: ["#7fd0ff", 0.55] },
    dark: { down: ["#0c0b28", "#1b1250", "#35209a"], pink: 0.34, blue: ["#3fb6ff", 0.3] },
  },
  dosinex: {
    light: { down: ["#ded4ff", "#f3eeff", "#c6d8ff"] },
    dark: { down: ["#12123a", "#1c1650", "#3b2494"] },
  },
};
function sky({ down, pink, blue }) {
  const glow = (key, cx, cy, color, strength) =>
    `<radialGradient id="${key}" cx="${cx}" cy="${cy}" r=".6"><stop stop-color="${color}" stop-opacity="${strength}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
  const all = '<rect width="100" height="100" fill="url(#';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><style>@media (prefers-reduced-motion:no-preference){g{animation:in .45s ease-out backwards}}@keyframes in{from{opacity:0}}</style>` +
    `<defs><linearGradient id="d" x1="0" y1="0" x2=".4" y2="1">${down.map((c, i) => `<stop offset="${i / 2}" stop-color="${c}"/>`).join("")}</linearGradient>` +
    (pink ? glow("p", 0.85, 0.1, "#ff9ec4", pink) + glow("b", 0.07, 0.88, ...blue) : "") +
    `</defs><g>${all}d)"/>${pink ? `${all}p)"/>${all}b)"/>` : ""}</g></svg>`
  );
}
const short = (s) =>
  s
    .replace(/(\d*\.\d+)/g, (d) => String(Number(Number(d).toFixed(2))))
    .replace(/\n/g, "")
    .replace(/ \/>/g, "/>");

const browser = await chromium.launch({ channel: "chrome" });
for (const [app, folder] of [
  ["recall", "public/opening"],
  ["dosinex", "../web/public/opening"],
]) {
  await mkdir(folder, { recursive: true });
  for (const theme of ["light", "dark"]) {
    n = 0;
    await writeFile(`${folder}/${theme}.svg`, `${short(svg(app, theme === "dark", true))}\n`);
    await writeFile(`${folder}/sky-${theme}.svg`, `${short(sky(SKY[app][theme]))}\n`);
    for (const { width, height, ratio } of LAUNCH_SIZES) {
      const page = await browser.newPage({
        viewport: { width: width / ratio, height: height / ratio },
        deviceScaleFactor: ratio,
      });
      await page.setContent(
        `<style>body{margin:0;background:${LOGO[app].ground[theme]}}svg{position:fixed;height:100%;left:50%;transform:translateX(-50%)}</style>${svg(app, theme === "dark", false)}`,
      );
      await page.screenshot({ path: `${folder}/ios-${width}x${height}-${theme}.png` });
      await page.close();
    }
  }
}
await browser.close();
