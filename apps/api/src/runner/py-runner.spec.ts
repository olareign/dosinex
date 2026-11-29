import { afterAll, describe, expect, it } from "vitest";
import type { RunRequest } from "@dosinex/shared/code-run";
import { runPython, stopPython } from "./py-runner.js";

const req = (code: string, over: Partial<RunRequest> = {}): RunRequest => ({
  lang: "python",
  code,
  fn: "add",
  tests: [
    { name: "adds", args: "[2, 3]", expected: "5", hidden: false },
    { name: "lists", args: "[[1], [2]]", expected: "[1, 2]", hidden: true },
  ],
  timeoutMs: 1500,
  ...over,
});

describe("Python runner", { timeout: 60_000 }, () => {
  afterAll(() => stopPython());

  it("passes a correct answer and captures print()", async () => {
    const r = await runPython(req("def add(a, b):\n    print('adding')\n    return a + b\n"));
    expect(r.error).toBe("");
    expect(r.results.map((x) => x.pass)).toEqual([true, true]);
    expect(r.logs.join("")).toContain("adding");
  });

  it("reports the error line of a traceback", async () => {
    const r = await runPython(req("def add(a, b):\n    return a / 0\n"));
    expect(r.results[0]!.pass).toBe(false);
    expect(r.results[0]!.error).toMatch(/ZeroDivisionError/);
  });

  it("kills an endless loop and still runs the next request", async () => {
    const r = await runPython(req("def add(a, b):\n    while True:\n        pass\n"));
    expect(r.results[0]!.error).toMatch(/longer than/);
    expect(r.results[1]!.error).toMatch(/Not run/);
    const again = await runPython(req("def add(a, b):\n    return a + b\n"));
    expect(again.results.every((x) => x.pass)).toBe(true);
  });

  it("has no secrets and no way out to JavaScript", async () => {
    const r = await runPython(
      req(
        "import os\ndef add(*a):\n    try:\n        import js\n        ok = 'js'\n    except Exception:\n        ok = 'blocked'\n    return [ok, len(os.environ.get('DATABASE_URL', ''))]\n",
        { tests: [{ name: "x", args: "[]", expected: '["blocked", 0]', hidden: false }] },
      ),
    );
    expect(r.results[0]!.got).toBe('["blocked", 0]');
  });
});
