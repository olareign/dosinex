// Makes the app for this computer, to try. With --all it makes an installer for each kind of computer, for the download
// page. They are not signed by a paid developer account, so a computer warns before opening one it downloaded.
// RECALL_URL chooses the Recall it opens.
import { packager } from "@electron/packager";
import { Arch, build, Platform } from "electron-builder";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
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
  { platform: "darwin", arch: "arm64", file: "Dosinex-Recall-Mac-Apple.dmg" },
  { platform: "darwin", arch: "x64", file: "Dosinex-Recall-Mac-Intel.dmg" },
  { platform: "win32", arch: "x64", file: "Dosinex-Recall-Setup.exe" },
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
/** Puts a finished app in one file: a disk image to drag it out of on a Mac, a setup program on Windows. */
const installer = ({ app, file, platform, arch, projectDir, icon }) =>
  build({
    projectDir,
    prepackaged: app,
    targets:
      platform === "darwin"
        ? Platform.MAC.createTarget("dmg", Arch[arch])
        : Platform.WINDOWS.createTarget("nsis", Arch[arch]),
    publish: "never",
    config: {
      appId: "com.dosinex.recall",
      productName: "Dosinex Recall",
      electronVersion: devDependencies.electron,
      directories: { output: join(projectDir, "..", "made") },
      artifactName: file,
      // The app is sealed already, and signing again would change the seal its permissions belong to.
      mac: { identity: null },
      dmg: {
        title: "Dosinex Recall",
        icon,
        window: { width: 540, height: 380 },
        iconSize: 112,
        contents: [
          { x: 150, y: 180 },
          { x: 390, y: 180, type: "link", path: "/Applications" },
        ],
        writeUpdateInfo: false,
      },
      win: { icon },
      // The browser hands the sign-in code back to the app at this address (packages/recall/src/desktop.ts).
      protocols: [{ name: "Dosinex Recall", schemes: ["dosinex-recall"] }],
      // One press, for this person only, so Windows asks for no administrator password.
      nsis: { oneClick: true, perMachine: false, differentialPackage: false, uninstallDisplayName: "Dosinex Recall" },
    },
  });
const work = mkdtempSync(join(tmpdir(), "recall-pack-"));
try {
  // Everything is already in the build, so nothing else goes in.
  const dir = join(work, "app");
  cpSync(join(root, "dist"), dir, { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({
      name: "dosinex-recall",
      productName: "Dosinex Recall",
      description: "Dosinex Recall",
      author: "Dosinex",
      version,
      main: "main.cjs",
    }),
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
  for (const { platform, arch, file } of all ? EACH : [{ platform: process.platform, arch: process.arch }]) {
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
      // So a Mac opens Recall when the browser hands back the sign-in code. Windows learns it from the installer.
      protocols: [{ name: "Dosinex Recall", schemes: ["dosinex-recall"] }],
      win32metadata: { CompanyName: "Dosinex", FileDescription: "Dosinex Recall", ProductName: "Dosinex Recall" },
      extendInfo: {
        NSMicrophoneUsageDescription: "Recall listens to you during a call, to help you answer.",
        NSCameraUsageDescription: "Recall films you when you record a video of yourself.",
        NSAudioCaptureUsageDescription: "Recall listens to the other side of your call, in any app.",
        NSScreenCaptureUsageDescription: "Recall takes a picture of your screen when you press Screenshot.",
      },
    });
    // Without a seal an Apple chip refuses to open it at all, and a Mac forgets the permissions it was given.
    if (platform === "darwin")
      execFileSync("codesign", ["--force", "--deep", "--sign", "-", join(made, "Dosinex Recall.app")]);
    if (!file) {
      console.log(made);
      continue;
    }
    const [one] = await installer({
      app: platform === "darwin" ? join(made, "Dosinex Recall.app") : made,
      ...{ file, platform, arch, projectDir: dir, icon: platform === "darwin" ? icon : ico },
    });
    cpSync(one, join(out, file));
    console.log(join(out, file));
    // The website tells every Windows app which file is the right one. A build for another address is not for people.
    if (platform === "win32" && !process.env.RECALL_URL) {
      const at = join(root, "../../packages/recall/src/downloads.ts");
      const print = createHash("sha256").update(readFileSync(one)).digest("hex");
      const now = readFileSync(at, "utf8")
        .replace(/(DOWNLOADS_VERSION = )"[^"]*"/, `$1"${version}"`)
        .replace(/(WINDOWS_SHA256 = )"[^"]*"/, `$1"${print}"`);
      if (!now.includes(print)) throw new Error(`${at} has no place for the fingerprint`);
      writeFileSync(at, now);
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
