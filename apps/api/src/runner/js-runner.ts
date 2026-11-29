import { clip, sameJson, type RunRequest, type RunResult, type TestResult } from "@dosinex/shared/code-run";
import { getQuickJS, shouldInterruptAfterDeadline, type QuickJSWASMModule } from "quickjs-emscripten";
import { transform } from "sucrase";

/*
 * JavaScript and TypeScript answers run inside QuickJS compiled to WebAssembly: a separate engine with no access to
 * this server (no files, network, environment or timers), a memory cap and a deadline per test. Each test gets a fresh
 * engine, so one test cannot leave anything behind for the next. TypeScript is stripped of its types first (sucrase);
 * the types are not checked, the same as running it with a bundler.
 */

let engine: Promise<QuickJSWASMModule> | null = null;
const quickjs = () => (engine ??= getQuickJS());

const MEMORY = 32 * 1024 * 1024;
const MAX_LOGS = 50;

/** Plain script from the answer: TypeScript types removed, `export` keywords dropped (there are no modules here). */
export function toScript(lang: RunRequest["lang"], code: string): string {
  const plain = code.replace(/^\s*export\s+(default\s+)?(?=(async\s+)?function|const|let|var|class)/gm, "");
  return lang === "typescript"
    ? transform(plain, { transforms: ["typescript"], disableESTransforms: true }).code
    : plain;
}

export async function runJs(req: RunRequest): Promise<RunResult> {
  let script: string;
  try {
    script = toScript(req.lang, req.code);
  } catch (err) {
    return {
      results: [],
      logs: [],
      error: `Your code could not be read: ${clip(err instanceof Error ? err.message : String(err), 400)}`,
    };
  }
  const QuickJS = await quickjs();
  const logs: string[] = [];
  const results: TestResult[] = [];
  for (const t of req.tests) {
    const runtime = QuickJS.newRuntime();
    runtime.setMemoryLimit(MEMORY);
    runtime.setMaxStackSize(1024 * 1024);
    const started = Date.now();
    runtime.setInterruptHandler(shouldInterruptAfterDeadline(started + req.timeoutMs));
    const vm = runtime.newContext();
    let got = "";
    let error = "";
    try {
      const log = vm.newFunction("log", (...args) => {
        if (logs.length < MAX_LOGS)
          logs.push(
            clip(
              args
                .map((a) => {
                  const v: unknown = vm.dump(a);
                  return typeof v === "string" ? v : JSON.stringify(v);
                })
                .join(" "),
              500,
            ),
          );
      });
      const consoleObj = vm.newObject();
      vm.setProp(consoleObj, "log", log);
      vm.setProp(consoleObj, "error", log);
      vm.setProp(vm.global, "console", consoleObj);
      consoleObj.dispose();
      log.dispose();
      const call = `\n;(() => { if (typeof ${req.fn} !== "function") throw new Error("There is no function named ${req.fn}"); const r = ${req.fn}(...${t.args}); return r === undefined ? "undefined" : JSON.stringify(r); })()`;
      const r = vm.evalCode(script + call, "solution.js");
      if (r.error) {
        const e = vm.dump(r.error) as { name?: string; message?: string } | string;
        r.error.dispose();
        const msg = typeof e === "string" ? e : `${e?.name ?? "Error"}: ${e?.message ?? ""}`;
        error = /interrupted/i.test(msg)
          ? `Took longer than ${req.timeoutMs} ms`
          : /out of memory/i.test(msg)
            ? "Used too much memory"
            : msg;
      } else {
        got = String(vm.dump(r.value));
        r.value.dispose();
      }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    } finally {
      vm.dispose();
      runtime.dispose();
    }
    results.push(judge(t, got, error, Date.now() - started));
  }
  return { results, logs, error: "" };
}

/** Compares the returned JSON text with the expected value. */
export function judge(t: RunRequest["tests"][number], got: string, error: string, ms: number): TestResult {
  let pass = false;
  if (!error) {
    try {
      pass = got !== "undefined" && sameJson(JSON.parse(got), JSON.parse(t.expected));
    } catch {
      pass = false;
    }
  }
  return { name: t.name, pass, got: clip(got, 1000), error: clip(error, 600), ms, hidden: t.hidden };
}
