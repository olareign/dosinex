/*
 * The Python runner's own process (started by py-runner.ts with an empty environment, so no secret of the API is in
 * it). Pyodide is Python compiled to WebAssembly. Each test runs in a fresh namespace; print() output is collected.
 * The parent kills this process when a test runs too long and starts a new one for the next run.
 */
import { loadPyodide } from "pyodide";

type RunMsg = { type: "run"; code: string; fn: string; tests: { args: string }[] };

const HARNESS = `
import json as __json
__ns = {"__name__": "__main__"}
exec(compile(__code, "solution.py", "exec"), __ns)
__f = __ns.get(__fn)
if not callable(__f):
    raise NameError("There is no function named " + __fn)
__r = __f(*__json.loads(__args))
__json.dumps(__r)
`;

const send = (m: unknown) => process.send?.(m);

const py = await loadPyodide({ jsglobals: {} as object });
// Nothing from the outside world: no network from Python code.
for (const k of ["fetch", "WebSocket", "XMLHttpRequest"]) Reflect.deleteProperty(globalThis, k);
py.runPython(`
import sys
for __m in ("js", "pyodide_js", "pyodide.http"):
    sys.modules[__m] = None
`);
let logs: string[] = [];
py.setStdout({ batched: (s) => void (logs.length < 50 && logs.push(s.slice(0, 500))) });
py.setStderr({ batched: (s) => void (logs.length < 50 && logs.push(s.slice(0, 500))) });
send({ type: "ready" });

process.on("message", (raw: RunMsg) => {
  if (raw?.type !== "run") return;
  logs = [];
  raw.tests.forEach((t, i) => {
    send({ type: "start", i });
    const ns = py.globals.get("dict")();
    let got = "";
    let error = "";
    try {
      ns.set("__code", raw.code);
      ns.set("__fn", raw.fn);
      ns.set("__args", t.args);
      got = String(py.runPython(HARNESS, { globals: ns }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // A Python traceback: the last line says what went wrong.
      error = msg.trim().split("\n").filter(Boolean).slice(-1)[0] ?? msg;
    } finally {
      ns.destroy();
    }
    send({ type: "result", i, got, error, logs: logs.splice(0) });
  });
  send({ type: "done" });
});
