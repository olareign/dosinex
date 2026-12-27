import { readdirSync } from "node:fs";
import { expect, it } from "vitest";

/** `pnpm deploy` packs like npm, which leaves these folders out wherever they are, whatever their case. */
const DROPPED = ["cvs", ".git", ".svn", ".hg", "node_modules"];

it("has no folder that packing for the server leaves out", () => {
  const folders = readdirSync(new URL("..", import.meta.url), { recursive: true, withFileTypes: true })
    .filter((f) => f.isDirectory())
    .map((f) => f.name.toLowerCase());
  expect(folders).toContain("cv-list");
  expect(folders.filter((f) => DROPPED.includes(f))).toEqual([]);
});
