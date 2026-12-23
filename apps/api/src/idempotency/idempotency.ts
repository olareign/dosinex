import { createHash } from "node:crypto";
import {
  BadRequestException,
  type CallHandler,
  ConflictException,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
  UnprocessableEntityException,
} from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import type { Request } from "express";
import { from, lastValueFrom, type Observable } from "rxjs";
import type { Caller } from "../auth/service-auth.js";
import { DB } from "../database/database.module.js";

const KEY = /^[A-Za-z0-9_-]{16,100}$/;
/** A request still "running" after this long died with its server, so the next one may take over. */
const STALE_MS = 2 * 60_000;
const KEEP_MS = 24 * 60 * 60_000;

type Row = { request: string; status: "running" | "done"; response: { body?: unknown } | null };
type Options = { waitMs?: number; pollMs?: number; now?: () => Date };

/**
 * Does `work` once per caller and key. The same request again gets the first answer; one that arrives while the first
 * is still running waits for it. A failure is not remembered, so it can be tried again with the same key.
 */
export async function once<T>(
  db: Db,
  id: { caller: string; key: string; request: string },
  work: () => Promise<T>,
  { waitMs = 15_000, pollMs = 200, now = () => new Date() }: Options = {},
): Promise<T> {
  const claim = async () => {
    const at = now();
    const rows = await db.query(
      `insert into api_requests (caller, key, request, created_at) values ($1, $2, $3, $4::timestamptz)
       on conflict (caller, key) do update set created_at = excluded.created_at
         where api_requests.status = 'running' and api_requests.request = excluded.request
           and api_requests.created_at < $5::timestamptz
       returning key`,
      [id.caller, id.key, id.request, at.toISOString(), new Date(at.getTime() - STALE_MS).toISOString()],
    );
    return rows.length > 0;
  };

  const deadline = Date.now() + waitMs;
  while (!(await claim())) {
    const [row] = await db.query<Row>(
      "select request, status, response from api_requests where caller = $1 and key = $2",
      [id.caller, id.key],
    );
    if (row && row.request !== id.request)
      throw new UnprocessableEntityException("This key was already used for a different request.");
    if (row?.status === "done") return row.response?.body as T;
    if (Date.now() >= deadline) throw new ConflictException("This request is already being handled.");
    await new Promise((r) => setTimeout(r, pollMs));
  }

  let body: T;
  try {
    body = await work();
  } catch (err) {
    await db.query("delete from api_requests where caller = $1 and key = $2", [id.caller, id.key]);
    throw err;
  }
  await db.batch([
    {
      text: "update api_requests set status = 'done', response = $3::jsonb where caller = $1 and key = $2",
      params: [id.caller, id.key, JSON.stringify({ body })],
    },
    {
      text: "delete from api_requests where created_at < $1::timestamptz",
      params: [new Date(now().getTime() - KEEP_MS).toISOString()],
    },
  ]);
  return body;
}

/** Applies `once` to every write made for a signed-in person that carries an `Idempotency-Key`. */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(@Inject(DB) private readonly db: Db) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request & { caller?: Caller }>();
    const key = req.headers["idempotency-key"];
    // Paystack's webhook and media uploads name no caller: a payment reference or upload ticket makes those once-only.
    if (req.method === "GET" || !req.caller || key === undefined) return next.handle();
    if (typeof key !== "string" || !KEY.test(key)) throw new BadRequestException("That Idempotency-Key is not valid.");
    const request = createHash("sha256")
      .update(`${req.method} ${req.path}\n${JSON.stringify(req.body ?? null)}`)
      .digest("hex");
    return from(
      once(this.db, { caller: req.caller.email, key, request }, () =>
        lastValueFrom(next.handle(), { defaultValue: undefined }),
      ),
    );
  }
}
