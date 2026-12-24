import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from "@nestjs/common";
import type { Problem } from "@dosinex/recall";
import type { Response } from "express";
import type { z } from "zod";

/** A failure in words the person can act on. */
export class ApiProblem extends HttpException {
  constructor(status: number, code: string, message: string, fields?: Record<string, string>, ask?: string) {
    super({ code, message, ...(fields && { fields }), ...(ask && { ask }) } satisfies Problem, status);
  }
}
export const notFound = (what = "That") =>
  new ApiProblem(404, "NOT_FOUND", `${what} is not here any more. Refresh the page.`);

/** Checks a request against its contract. The first message for each field goes back with it. */
export function read<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input ?? {});
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[String(i.path[0] ?? "form")] ??= i.message;
  throw new ApiProblem(400, "CHECK_FIELDS", Object.values(fields)[0] ?? "Check what you typed", fields);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** An id from an address. Anything that is not one reads as "not found", not as a server error. */
export function readId(id: string): string {
  if (!UUID.test(id)) throw notFound();
  return id;
}

const PLAIN: Record<number, [string, string]> = {
  401: ["SIGN_IN", "Sign in to carry on."],
  404: ["NOT_FOUND", "That is not here any more. Refresh the page."],
  413: ["TOO_BIG", "That is too big to send."],
  429: ["SLOW_DOWN", "That was a lot at once. Wait a minute, then try again."],
};

/** What any failure looks like to the person, and its status. Logs what the person cannot be blamed for. */
export function problemFrom(err: unknown): { status: number; body: Problem } {
  if (err instanceof ApiProblem) return { status: err.getStatus(), body: err.getResponse() as Problem };
  const status = err instanceof HttpException ? err.getStatus() : ((err as { status?: number } | null)?.status ?? 500);
  // The person's own words never reach the log: only what kind of failure it was, and where.
  if (status >= 500)
    console.error(
      "[api] failed:",
      err instanceof Error
        ? `${err.name} ${err.message.slice(0, 200)}\n${err.stack?.split("\n").slice(1, 5).join("\n")}`
        : "unknown",
    );
  const [code, message] =
    PLAIN[status] ??
    (status < 500
      ? ["REFUSED", "That could not be done. Check it and try again."]
      : ["FAILED", "Something went wrong on our side. Try again."]);
  return { status, body: { code, message } };
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  catch(err: unknown, host: ArgumentsHost) {
    const { status, body } = problemFrom(err);
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}
