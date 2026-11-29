import { fork, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { clip, type RunRequest, type RunResult, type TestResult } from "@dosinex/shared/code-run";
import { judge } from "./js-runner.js";

/*
 * Python answers run in a child process (py-child.ts) with an empty environment and a memory cap, so even code that
 * escaped the WebAssembly sandbox would find no secrets. One run at a time; the process stays warm between runs and
 * is stopped after ten idle minutes. A test that runs too long gets the process killed; the next run starts a new one.
 */

// Built: dist/runner/py-child.js. Under the test runner: the .ts file, which Node runs with its types stripped.
const built = fileURLToPath(new URL("./py-child.js", import.meta.url));
const CHILD = existsSync(built) ? built : fileURLToPath(new URL("./py-child.ts", import.meta.url));
const START_MS = 30_000;
const IDLE_MS = 10 * 60_000;

type Msg =
  | { type: "ready" }
  | { type: "start"; i: number }
  | { type: "result"; i: number; got: string; error: string; logs: string[] }
  | { type: "done" };

let child: ChildProcess | null = null;
let ready: Promise<ChildProcess> | null = null;
let idle: NodeJS.Timeout | null = null;
let queue: Promise<unknown> = Promise.resolve();

function stop() {
  child?.kill("SIGKILL");
  child = null;
  ready = null;
}

function start(): Promise<ChildProcess> {
  if (ready) return ready;
  ready = new Promise<ChildProcess>((resolve, reject) => {
    const c = fork(CHILD, [], {
      env: {},
      execArgv: ["--max-old-space-size=256"],
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    });
    child = c;
    const timer = setTimeout(() => {
      stop();
      reject(new Error("Python took too long to start"));
    }, START_MS);
    c.once("message", (m: Msg) => {
      clearTimeout(timer);
      if (m.type === "ready") resolve(c);
      else reject(new Error("Python did not start"));
    });
    c.once("exit", () => {
      clearTimeout(timer);
      if (child === c) {
        child = null;
        ready = null;
      }
      reject(new Error("Python stopped"));
    });
  });
  ready.catch(() => undefined);
  return ready;
}

export function runPython(req: RunRequest): Promise<RunResult> {
  const job = queue.then(() => runOnce(req));
  queue = job.catch(() => undefined);
  return job;
}

async function runOnce(req: RunRequest): Promise<RunResult> {
  if (idle) clearTimeout(idle);
  let c: ChildProcess;
  try {
    c = await start();
  } catch (err) {
    return {
      results: [],
      logs: [],
      error: `Python runs are not available right now (${clip(err instanceof Error ? err.message : String(err), 120)}). Try again in a moment.`,
    };
  }
  const results: TestResult[] = [];
  const logs: string[] = [];
  await new Promise<void>((resolve) => {
    let timer: NodeJS.Timeout | null = null;
    let startedAt = Date.now();
    const finish = () => {
      if (timer) clearTimeout(timer);
      c.off("message", onMsg);
      c.off("exit", onExit);
      resolve();
    };
    const onExit = () => {
      // Killed for a timeout, or crashed (memory): everything not yet reported fails with a reason.
      const first = results.length;
      for (let k = first; k < req.tests.length; k++) {
        const t = req.tests[k]!;
        const reason =
          k === first
            ? `Took longer than ${req.timeoutMs} ms, or used too much memory`
            : "Not run: an earlier test did not finish";
        results.push(judge(t, "", reason, k === first ? Date.now() - startedAt : 0));
      }
      finish();
    };
    const onMsg = (m: Msg) => {
      if (m.type === "start") {
        startedAt = Date.now();
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => stop(), req.timeoutMs);
      } else if (m.type === "result") {
        if (timer) clearTimeout(timer);
        logs.push(...m.logs.slice(0, Math.max(0, 50 - logs.length)));
        results.push(judge(req.tests[m.i]!, m.got, m.error, Date.now() - startedAt));
      } else if (m.type === "done") finish();
    };
    c.on("message", onMsg);
    c.once("exit", onExit);
    c.send({ type: "run", code: req.code, fn: req.fn, tests: req.tests.map((t) => ({ args: t.args })) });
  });
  idle = setTimeout(stop, IDLE_MS);
  idle.unref();
  return { results, logs, error: "" };
}

/** For tests and shutdown. */
export const stopPython = stop;
