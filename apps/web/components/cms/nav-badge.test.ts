import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The number in a menu tag is centred by a grid. Resetting `display` when the narrow menu opens out drops it to the top. */
describe("menu count tags", () => {
  it.each(["cms-badge", "rs-due"])("%s keeps its grid in every menu state", (name) => {
    const css = ["cms.css", "shell.css"].map((f) => readFileSync(join(process.cwd(), "styles", f), "utf8")).join("\n");
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector]) =>
      new RegExp(`\\.${name}(?![\\w-])`).test(selector ?? ""),
    );
    const shown = rules.flatMap(([, , body]) => body?.match(/display:\s*([\w-]+)/)?.[1] ?? []);
    expect(shown.length).toBeGreaterThan(0);
    for (const display of shown) expect(["grid", "inline-grid", "none"]).toContain(display);
  });
});
