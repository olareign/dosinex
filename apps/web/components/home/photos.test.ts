import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const FILES = [
  "components/home/HomeSections.tsx",
  "components/home/HiringSections.tsx",
  "components/home/PricingSections.tsx",
  "components/AuthPanel.tsx",
];

describe("site photos", () => {
  it("every /stock picture the redesigned pages point at is in public/", () => {
    const paths = new Set<string>();
    for (const file of FILES) {
      for (const m of readFileSync(join(ROOT, file), "utf8").matchAll(/\/stock\/[\w./-]+\.jpg/g)) paths.add(m[0]);
    }
    expect(paths.size).toBeGreaterThan(5);
    for (const p of paths) expect(existsSync(join(ROOT, "public", p)), p).toBe(true);
  });

  it("every photo is credited", () => {
    const credits = readFileSync(join(ROOT, "public/stock/CREDITS.md"), "utf8");
    for (const name of [
      "woman-desk",
      "engineer",
      "handshake",
      "freelancer",
      "road",
      "drain",
      "ledger",
      "charts",
      "health",
      "architect",
      "student",
      "researcher",
    ]) {
      expect(credits).toContain(`people/${name}.jpg`);
    }
  });
});
