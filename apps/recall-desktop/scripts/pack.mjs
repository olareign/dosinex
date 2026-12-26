// Makes the app for this computer, to try. With --all it makes one for each kind of computer, zipped, for the download
// page. They are not signed by a paid developer account, so a computer warns before opening one it downloaded.
// RECALL_URL and DOSINEX_URL choose the Recall it opens.
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { version, devDependencies } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const picture = join(root, "../recall-web/public/icons/icon-512.png");
const mac = process.platform === "darwin";
const all = process.argv.includes("--all");
if (all && !mac) throw new Error("--all needs a Mac: only a Mac can seal a Mac app.");
const out = resolve(process.env.PACK_OUT || join(root, "release"));
/** The names on the download page (packages/recall/src/downloads.ts). */
const EACH = [
  { platform: "darwin", arch: "arm64", zip: "Dosinex-Recall-Mac-Apple.zip" },
  { platform: "darwin", arch: "x64", zip: "Dosinex-Recall-Mac-Intel.zip" },
  { platform: "win32", arch: "x64", zip: "Dosinex-Recall-Windows.zip" },
];
/** A Windows icon is a short header in front of one picture. */
const windowsIcon = (png) => {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
};
const work = mkdtempSync(join(tmpdir(), "recall-pack-"));
try {
  // Everything is already in the build, so nothing else goes in.
  const dir = join(work, "app");
  cpSync(join(root, "dist"), dir, { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "dosinex-recall", productName: "Dosinex Recall", version, main: "main.cjs" }),
  );
  let icon;
  if (mac) {
    const set = join(work, "icon.iconset");
    mkdirSync(set);
    for (const size of [16, 32, 128, 256])
      for (const [scale, name] of [
        [1, ""],
        [2, "@2x"],
      ])
        execFileSync("sips", [
          ...["-z", String(size * scale), String(size * scale), picture],
          ...["--out", join(set, `icon_${size}x${size}${name}.png`)],
        ]);
    icon = join(work, "icon.icns");
    execFileSync("iconutil", ["-c", "icns", set, "-o", icon]);
  }
  const ico = join(work, "icon.ico");
  if (mac) {
    const small = join(work, "256.png");
    execFileSync("sips", ["-z", "256", "256", picture, "--out", small]);
    writeFileSync(ico, windowsIcon(readFileSync(small)));
  }
  for (const { platform, arch, zip } of all ? EACH : [{ platform: process.platform, arch: process.arch }]) {
    const [made] = await packager({
      dir,
      out,
      platform,
      arch,
      overwrite: true,
      quiet: true,
      prune: false,
      asar: true,
      electronVersion: devDependencies.electron,
      ...(mac && { icon: platform === "darwin" ? icon : ico }),
      appBundleId: "com.dosinex.recall",
      appCategoryType: "public.app-category.productivity",
      win32metadata: { CompanyName: "Dosinex", FileDescription: "Dosinex Recall", ProductName: "Dosinex Recall" },
      extendInfo: {
        NSMicrophoneUsageDescription: "Recall listens to you during a call, to help you answer.",
        NSAudioCaptureUsageDescription: "Recall listens to the other side of your call, in any app.",
        NSScreenCaptureUsageDescription: "Recall takes a picture of your screen when you press Screenshot.",
      },
    });
    // Without a seal an Apple chip refuses to open it at all, and a Mac forgets the permissions it was given.
    if (platform === "darwin")
      execFileSync("codesign", ["--force", "--deep", "--sign", "-", join(made, "Dosinex Recall.app")]);
    if (zip) {
      rmSync(join(out, zip), { force: true });
      // ditto keeps a Mac app's seal. For Windows it would add hidden Mac files, so plain zip makes that one.
      if (platform === "darwin")
        execFileSync("ditto", ["-c", "-k", "--keepParent", join(made, "Dosinex Recall.app"), join(out, zip)]);
      else execFileSync("zip", ["-qrX", join(out, zip), basename(made)], { cwd: out });
    }
    console.log(zip ? join(out, zip) : made);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
