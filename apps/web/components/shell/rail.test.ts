import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");

describe("the tablet menu button", () => {
  it.each(["components/cms/Sidebar.tsx", "components/recruit/RecruitShell.tsx", "components/admin/AdminSidebar.tsx"])(
    "%s can be opened and collapsed",
    (file) => {
      expect(read(file)).toMatch(/<RailToggle\s/);
      expect(read(file)).toMatch(/<RailBackdrop\s/);
    },
  );

  it.each([
    "app/(admin)/dashboard/layout.tsx",
    "app/(recruit)/recruit/layout.tsx",
    "app/(platform)/admin/(console)/layout.tsx",
  ])("%s loads its styles", (file) => {
    expect(read(file)).toContain('import "@/styles/shell.css"');
  });

  it("follows the theme: a fixed pale icon cannot be seen on the light menu", () => {
    const rules = [...read("styles/shell.css").matchAll(/\.rail-toggle \{([^}]*)\}/g)].map((m) => m[1]!);
    const colours = rules.flatMap((r) => r.match(/(?<![\w-])color:[^;]+/g) ?? []);
    expect(colours.length).toBeGreaterThan(0);
    for (const c of colours) expect(c).toContain("var(--");
  });
});
