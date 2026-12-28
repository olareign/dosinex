import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import { attempt, inWords } from "./admin-outcome";

describe("how an admin action ended", () => {
  it("always has words, whatever the server sent back", () => {
    expect(inWords({ ok: true })).toEqual({ title: "Done", text: "Your change is saved." });
    expect(inWords({ ok: true, message: "Marked as paid." }).text).toBe("Marked as paid.");
    expect(inWords({ ok: false })).toEqual({ title: "That didn't work", text: "Nothing was changed. Try again." });
  });
  it("turns a lost connection into a failure that does not claim nothing was saved", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await attempt(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(r.ok).toBe(false);
    expect(r.error).toContain("may or may not have been saved");
    log.mockRestore();
  });
  it("lets the move to the sign-in page through", async () => {
    await expect(attempt(async () => redirect("/admin/login"))).rejects.toThrow("NEXT_REDIRECT");
  });
});

/** Signing in and out has pages of its own, outside the console. */
const APART = ["AccessForms.tsx", "AdminSidebar.tsx"];
describe("every admin action ends in the status pop-up", () => {
  const root = join(import.meta.dirname, "..");
  const files = ["components/admin", "app/(platform)/admin/(console)"].flatMap((dir) =>
    (readdirSync(join(root, dir), { recursive: true }) as string[])
      .filter((f) => f.endsWith(".tsx") && !f.includes(".test.") && !APART.includes(f))
      .map((f) => join(dir, f)),
  );
  const acting = files.filter((f) =>
    /import \{[^}]*Action\b[^}]*\} from "@\/app\/\(platform\)\/admin\//.test(readFileSync(join(root, f), "utf8")),
  );
  it("finds them", () => expect(acting.length).toBeGreaterThan(18));
  it.each(acting)("%s", (f) => {
    expect(readFileSync(join(root, f), "utf8")).toMatch(/<AdminDialog|<ActionButton|useStatus\(\)/);
  });
});
