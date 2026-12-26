import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import config from "../next.config";
import { listed, PUBLIC_PAGES } from "./site";

const app = join(import.meta.dirname, "../app");
const pages = readdirSync(app, { recursive: true, encoding: "utf8" }).filter((f) => /(^|\/)page\.tsx$/.test(f));
const path = (file: string) => `/${file.replace(/\/?page\.tsx$/, "").replace(/\([^)]*\)\/?/g, "")}`;

describe("search engines", () => {
  it("get the public pages, and only those", () => {
    expect(sitemap().map((p) => p.url)).toEqual([
      "https://recall.dosinex.com/",
      "https://recall.dosinex.com/pricing",
      "https://recall.dosinex.com/get",
    ]);
    expect(robots().sitemap).toBe("https://recall.dosinex.com/sitemap.xml");
    const open = pages.filter((f) => /\blisted\(/.test(readFileSync(join(app, f), "utf8"))).map(path);
    expect(open.sort()).toEqual([...PUBLIC_PAGES].sort());
    expect(readFileSync(join(app, "layout.tsx"), "utf8")).toContain("robots: { index: false, follow: false }");
  });
  it("are kept off every address but the live one", async () => {
    const rules = (await config.headers!()).filter((r) => r.headers.some((h) => h.key === "X-Robots-Tag"));
    expect(rules).toHaveLength(1);
    const host = new RegExp(`^${rules[0]!.missing![0]!.value}$`);
    expect(host.test("recall.dosinex.com")).toBe(true);
    expect(host.test("recall-git-staging.vercel.app")).toBe(false);
    expect(host.test("recallxdosinex.com")).toBe(false);
  });
  it("read a title and a description that fit their results", () => {
    for (const file of pages.filter((f) => PUBLIC_PAGES.includes(path(f) as "/"))) {
      const text = readFileSync(join(app, file), "utf8");
      const [, title, description] = /listed\(\s*"[^"]+",\s*"([^"]+)",\s*"([^"]+)"/.exec(text)!;
      expect(`${title} | Dosinex Recall`.length).toBeLessThanOrEqual(60);
      expect(description!.length).toBeGreaterThan(70);
      expect(description!.length).toBeLessThanOrEqual(160);
    }
    expect(listed("/pricing", "A", "B").alternates?.canonical).toBe("/pricing");
    expect(listed("/pricing", "A", "B").openGraph?.images).toHaveLength(1);
  });
});
