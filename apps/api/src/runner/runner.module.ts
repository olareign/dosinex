import { Body, Controller, HttpCode, HttpException, HttpStatus, Module, Post, UseGuards } from "@nestjs/common";
import type { RunRequest, RunResult } from "@dosinex/shared/code-run";
import { z } from "zod";
import { ServiceAuthGuard } from "../auth/service-auth.js";
import { runJs } from "./js-runner.js";
import { runPython } from "./py-runner.js";

/*
 * POST /v1/runner/run: runs a coding answer against tests (Phase B2). Only the web server can call it (service
 * token); it has already checked that the person may run this question. The runner trusts nothing in the request:
 * the function name must be a plain name and every argument list and expected value must be JSON.
 */

const isJson = (s: string) => {
  try {
    JSON.parse(s);
    return true;
  } catch {
    return false;
  }
};

export const RunBody = z.object({
  key: z.string().min(1).max(80),
  lang: z.enum(["javascript", "typescript", "python"]),
  code: z.string().max(20_000),
  fn: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,40}$/),
  tests: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        args: z
          .string()
          .max(4000)
          .refine((s) => isJson(s) && Array.isArray(JSON.parse(s))),
        expected: z.string().max(4000).refine(isJson),
        hidden: z.boolean(),
      }),
    )
    .min(1)
    .max(20),
  timeoutMs: z.number().int().min(100).max(5000),
});

/** Runs per key (one attempt) in a rolling window, so a stuck "Run tests" button cannot tie the runner up. */
export class RunLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(
    private readonly max = 40,
    private readonly windowMs = 10 * 60_000,
  ) {}
  take(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) for (const k of [...this.hits.keys()].slice(0, 1000)) this.hits.delete(k);
    return true;
  }
}

export async function run(req: RunRequest): Promise<RunResult> {
  return req.lang === "python" ? runPython(req) : runJs(req);
}

@Controller("v1/runner")
@UseGuards(ServiceAuthGuard)
export class RunnerController {
  private readonly limiter = new RunLimiter();

  @Post("run")
  @HttpCode(200)
  async run(@Body() body: unknown): Promise<RunResult> {
    const p = RunBody.safeParse(body);
    if (!p.success) throw new HttpException("That run request is not valid.", HttpStatus.BAD_REQUEST);
    if (!this.limiter.take(p.data.key))
      throw new HttpException("Too many runs; wait a minute.", HttpStatus.TOO_MANY_REQUESTS);
    const { key: _key, ...req } = p.data;
    return run(req);
  }
}

@Module({ controllers: [RunnerController] })
export class RunnerModule {}
