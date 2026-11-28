import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS } from "./schemas";
import { FOOTER_COLUMNS, marketingImagePaths, NAV, USE_CASES } from "./marketing";

describe("marketing content", () => {
  it("only points at pictures that exist in /public", () => {
    const missing = marketingImagePaths().filter((p) => !existsSync(path.join(process.cwd(), "public", p)));
    expect(missing).toEqual([]);
  });

  it("keeps every page route out of the account address space", () => {
    for (const item of NAV) {
      const first = item.href.split("/")[1];
      if (first) expect(RESERVED_SLUGS.has(first)).toBe(true);
    }
    expect(RESERVED_SLUGS.has("privacy")).toBe(true);
  });

  it("describes groups of people, never an invented person, quote or result", () => {
    for (const u of USE_CASES) {
      expect(`${u.title} ${u.text}`).not.toMatch(/\d+ (enquiries|new clients|interview calls)/i);
      expect(u.puts.length).toBeGreaterThan(0);
    }
  });

  it("links to the pricing page now that plans are on sale", () => {
    const navHrefs: string[] = NAV.map((n) => n.href);
    expect(navHrefs).toContain("/pricing");
    expect(FOOTER_COLUMNS.length).toBeGreaterThan(0);
  });

  it("keeps the recruiter area and demo out of the account address space", () => {
    for (const s of ["recruit", "recruiters", "demo", "hiring"]) expect(RESERVED_SLUGS.has(s)).toBe(true);
  });

  it("sends every nav and footer link to a page that exists", () => {
    const hrefs = [...NAV.map((n) => n.href), ...FOOTER_COLUMNS.flatMap((c) => c.links.map((l) => l.href))];
    for (const href of hrefs) {
      const route = href.split(/[?#]/)[0] ?? "/";
      if (route === "/") continue;
      const found = ["(marketing)", "(auth)"].some((group) =>
        existsSync(path.join(process.cwd(), "app", group, route, "page.tsx")),
      );
      expect(found, href).toBe(true);
    }
  });

  it("gives every use case its own anchor, so a footer link opens at that group", () => {
    const slugs = USE_CASES.map((u) => u.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const linked = FOOTER_COLUMNS.flatMap((c) => c.links.map((l) => l.href)).filter((h) => h.startsWith("/use-cases#"));
    expect(linked.sort()).toEqual(slugs.map((s) => `/use-cases#${s}`).sort());
  });
});
