import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");

/** The one place each area of the product draws the logo. */
const PLACES = [
  "components/marketing/MarketingHeader.tsx",
  "components/marketing/MarketingFooter.tsx",
  "components/AuthPanel.tsx",
  "components/cms/Sidebar.tsx",
  "components/cms/TopBar.tsx",
  "components/recruit/RecruitShell.tsx",
  "components/assess/TakeRunner.tsx",
  "components/public/templates/shared.tsx",
  "components/admin/AdminSidebar.tsx",
  "components/admin/AdminHeader.tsx",
  "app/(platform)/admin/(access)/layout.tsx",
];

describe("the logo", () => {
  it.each(PLACES)("%s draws it with the shared component", (file) => {
    expect(read(file)).toMatch(/<Logo(Mark)?\s/);
  });

  it.each(["app/opengraph-image.tsx", "app/(public)/[slug]/opengraph-image.tsx"])("is on the picture in %s", (file) => {
    expect(read(file)).toMatch(/OgLogo\(\{ height/);
  });

  it("stays on every shared link: a page that describes its own link must bring its own picture", () => {
    const pages = readdirSync("app", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx"));
    const own = pages.filter((f) => read(`app/${f}`).includes("openGraph:"));
    for (const f of own)
      expect(
        existsSync(`app/${f.replace("page.tsx", "opengraph-image.tsx")}`) || read(`app/${f}`).includes("images:"),
        f,
      ).toBe(true);
  });

  it("never loads late: every copy is fetched with the page", () => {
    const logo = read("components/brand/Logo.tsx");
    expect(logo.match(/loading="eager"/g)).toHaveLength(logo.match(/<Image\s/g)!.length);
  });

  it("has a light and a dark version, and the theme picks one", () => {
    const css = read("styles/sp.css");
    for (const part of ["logo", "mark"])
      for (const surface of ["onlight", "ondark"]) expect(css).toContain(`.brand-${part}-${surface}`);
    // The navy stroke would vanish on a dark surface.
    expect(read("public/brand/dosinex-mark.svg")).not.toEqual(read("public/brand/dosinex-mark-ondark.svg"));
  });
});
