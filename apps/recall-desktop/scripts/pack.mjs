// Makes the app for this computer's own system, to try or hand to testers. It is not signed by a paid developer
// account, so a computer it was sent to warns before opening it. RECALL_URL and DOSINEX_URL choose the Recall it opens.
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const { version, devDependencies } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const picture = join(root, "../recall-web/public/icons/icon-512.png");
const mac = process.platform === "darwin";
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
  const [out] = await packager({
    dir,
    out: process.env.PACK_OUT || join(root, "release"),
    overwrite: true,
    quiet: true,
    prune: false,
    asar: true,
    electronVersion: devDependencies.electron,
    ...(icon && { icon }),
    appBundleId: "com.dosinex.recall",
    appCategoryType: "public.app-category.productivity",
    extendInfo: {
      NSMicrophoneUsageDescription: "Recall listens to you during a call, to help you answer.",
      NSAudioCaptureUsageDescription: "Recall listens to the other side of your call, in any app.",
      NSScreenCaptureUsageDescription: "Recall takes a picture of your screen when you press Screenshot.",
    },
  });
  // Lets it run on this Mac and keep the permissions it is given.
  if (mac) execFileSync("codesign", ["--force", "--deep", "--sign", "-", join(out, "Dosinex Recall.app")]);
  console.log(out);
} finally {
  rmSync(work, { recursive: true, force: true });
}
