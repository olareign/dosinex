import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { inTheMiddle, newer, readRelease, saveChecked } from "./update";

const url = "https://github.com/olareign/dosinex/releases/download/recall-apps-0.2.0/Dosinex-Recall-Setup.exe";
const sha256 = "a".repeat(64);

describe("whether there is a new version", () => {
  it("goes forwards only", () => {
    expect(newer("0.1.6", "0.1.5")).toBe(true);
    expect(newer("0.1.10", "0.1.9")).toBe(true);
    expect(newer("1.0.0", "0.9.9")).toBe(true);
    for (const v of ["0.1.5", "0.1.4", "0.0.9", "", "0.1", "0.1.6-beta", "latest"])
      expect(newer(v, "0.1.5")).toBe(false);
  });
  it("takes a file only from our own releases, and only with its fingerprint", () => {
    const read = (windows: unknown) => readRelease({ version: "0.2.0", windows }, "0.1.5");
    expect(read({ url, sha256 })).toEqual({ version: "0.2.0", windows: { url, sha256 } });
    for (const w of [
      null,
      { url },
      { url, sha256: "short" },
      { url: "https://evil.example/Setup.exe", sha256 },
      { url: "https://github.com/someone/else/releases/download/x/Setup.exe", sha256 },
    ])
      expect(read(w)).toEqual({ version: "0.2.0", windows: null });
  });
  it("treats anything else as nothing new", () => {
    for (const found of [null, "", 3, [], {}, { version: 2 }, { version: "0.1.5", windows: { url, sha256 } }])
      expect(readRelease(found, "0.1.5")).toBeNull();
  });
});

it("never restarts in the middle of a call, a practice or a recording", () => {
  for (const p of ["/live/abc", "/live", "/practice/1", "/record"]) expect(inTheMiddle(p)).toBe(true);
  for (const p of ["/home", "/plan", "/memory", "/lively"]) expect(inTheMiddle(p)).toBe(false);
});

describe("saving the file", () => {
  let dir: string;
  beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "recall-update-"))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const body = () => new Response("a new version").body!;
  it("keeps the file that was promised", async () => {
    const right = createHash("sha256").update("a new version").digest("hex");
    await saveChecked(body(), right, join(dir, "Setup.exe"));
    expect(readFileSync(join(dir, "Setup.exe"), "utf8")).toBe("a new version");
    expect(readdirSync(dir)).toEqual(["Setup.exe"]);
  });
  it("leaves nothing behind when it is another file", async () => {
    await expect(saveChecked(body(), sha256, join(dir, "Setup.exe"))).rejects.toThrow("not the file");
    expect(readdirSync(dir)).toEqual([]);
  });
});
