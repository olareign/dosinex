import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every signed-in screen holds its shape while its data loads, and the motion can be switched off. */

const root = process.cwd();
const AREAS = ["app/(platform)/admin/(console)", "app/(admin)/dashboard", "app/(recruit)/recruit"];

describe("loading placeholders", () => {
  const pages = AREAS.flatMap((area) =>
    readdirSync(join(root, area), { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith("page.tsx"))
      .map((f) => join(area, dirname(f))),
  );

  it.each(pages)("%s has its own placeholder", (dir) => {
    const file = join(root, dir, "loading.tsx");
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8")).toMatch(/<PageSkeleton kind="\w+" \/>/);
  });

  it("only animates for people who have not asked for reduced motion, and has light and dark colours", () => {
    const css = readFileSync(join(root, "styles/motion.css"), "utf8");
    const still = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, "");
    expect(still).not.toMatch(/\banimation:/);
    expect(css.match(/--sk:/g)).toHaveLength(2);
  });
});
