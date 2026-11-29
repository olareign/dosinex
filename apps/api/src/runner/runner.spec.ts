import { afterAll, describe, expect, it } from "vitest";
import type { RunRequest } from "@dosinex/shared/code-run";
import { runJs, toScript } from "./js-runner.js";
import { RunBody, RunLimiter } from "./runner.module.js";

const tests = [
  { name: "adds", args: "[2, 3]", expected: "5", hidden: false },
  { name: "negatives", args: "[-1, 1]", expected: "0", hidden: true },
];
const req = (code: string, over: Partial<RunRequest> = {}): RunRequest => ({
  lang: "javascript",
  code,
  fn: "add",
  tests,
  timeoutMs: 500,
  ...over,
});

describe("JavaScript and TypeScript runner", () => {
  it("passes a correct answer and fails a wrong one", async () => {
    const ok = await runJs(req("function add(a, b) { return a + b; }"));
    expect(ok.results.map((r) => r.pass)).toEqual([true, true]);
    const bad = await runJs(req("function add(a, b) { return a - b; }"));
    expect(bad.results.map((r) => r.pass)).toEqual([false, false]);
    expect(bad.results[0]!.got).toBe("-1");
  });
  it("strips TypeScript types and export keywords", async () => {
    const r = await runJs(
      req("export function add(a: number, b: number): number { return a + b; }", { lang: "typescript" }),
    );
    expect(r.error).toBe("");
    expect(r.results.every((x) => x.pass)).toBe(true);
    expect(toScript("typescript", "const x: number = 1;")).not.toContain(": number");
  });
  it("stops an endless loop at the deadline", async () => {
    const r = await runJs(req("function add() { while (true) {} }"));
    expect(r.results[0]!.pass).toBe(false);
    expect(r.results[0]!.error).toMatch(/longer than 500 ms/);
  });
  it("reports a missing function and a thrown error without crashing", async () => {
    const r = await runJs(req("function other() {}"));
    expect(r.results[0]!.error).toMatch(/no function named add/);
    const t = await runJs(req("function add() { throw new Error('boom'); }"));
    expect(t.results[0]!.error).toMatch(/boom/);
  });
  it("has no access to the server", async () => {
    const r = await runJs(
      req("function add() { return [typeof process, typeof require, typeof fetch, typeof setTimeout]; }", {
        tests: [{ name: "x", args: "[]", expected: "0", hidden: false }],
      }),
    );
    expect(r.results[0]!.got).toBe('["undefined","undefined","undefined","undefined"]');
  });
  it("collects console output", async () => {
    const r = await runJs(req("function add(a, b) { console.log('sum', a + b); return a + b; }"));
    expect(r.logs[0]).toBe("sum 5");
  });
  it("keeps tests apart: state from one test is gone in the next", async () => {
    const code = "var n = (globalThis.n || 0) + 1; globalThis.n = n; function add() { return n; }";
    const r = await runJs(
      req(code, {
        tests: [
          { name: "a", args: "[]", expected: "1", hidden: false },
          { name: "b", args: "[]", expected: "1", hidden: false },
        ],
      }),
    );
    expect(r.results.map((x) => x.pass)).toEqual([true, true]);
  });
});

describe("run request and limits", () => {
  it("refuses a function name that is not a plain name and arguments that are not a JSON list", () => {
    const base = { key: "k", lang: "javascript", code: "", fn: "add", tests, timeoutMs: 500 };
    expect(RunBody.safeParse(base).success).toBe(true);
    expect(RunBody.safeParse({ ...base, fn: "add);process.exit(" }).success).toBe(false);
    expect(RunBody.safeParse({ ...base, tests: [{ ...tests[0], args: "2, 3" }] }).success).toBe(false);
    expect(RunBody.safeParse({ ...base, tests: [{ ...tests[0], args: "{}" }] }).success).toBe(false);
  });
  it("limits runs per attempt in a rolling window", () => {
    const l = new RunLimiter(2, 1000);
    expect([l.take("a", 0), l.take("a", 10), l.take("a", 20), l.take("b", 20), l.take("a", 1500)]).toEqual([
      true,
      true,
      false,
      true,
      true,
    ]);
  });
});

afterAll(() => undefined);
