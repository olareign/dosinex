import "reflect-metadata";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { SessionStart } from "@dosinex/recall";
import { verifyToken } from "@dosinex/recall/tokens";
import type { Request } from "express";
import { ENV, type Env } from "../config/config.js";
import { Database, iso } from "../database/database.js";
import { ApiProblem } from "../problem.js";

export type Account = { id: string; email: string; name: string; isDemo: boolean };
type WithAccount = Request & { account?: Account; sessionHash?: string };
export const SESSION_DAYS = 30;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const bearer = (req: Request) => /^Bearer (\S{20,200})$/.exec(req.headers.authorization ?? "")?.[1];

@Injectable()
export class AuthService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Dosinex vouches for a person with a one-use token; an invited person gets a Recall session. */
  async handoff(token: unknown, state: unknown): Promise<SessionStart> {
    const claims = verifyToken(token, { aud: "recall-handoff", secret: this.env.DOSINEX_SHARED_SECRET });
    // The state ties the hand-over to the browser that asked for it, so nobody can be signed in to someone else's account.
    if (!claims || !claims.state || claims.state !== state) throw new UnauthorizedException();
    if (!this.env.RECALL_TESTERS.includes(claims.sub))
      throw new ApiProblem(403, "NOT_OPEN", "Recall is in a private test. We will open it to more people soon.");
    return this.db.system(async (q) => {
      const spent = await q.query("insert into used_handoffs (id) values ($1) on conflict do nothing returning id", [
        claims.jti,
      ]);
      if (!spent.length) throw new UnauthorizedException();
      await q.query("delete from used_handoffs where used_at < now() - interval '1 day'");
      const [account] = await q.query<{ id: string }>(
        `insert into accounts (email, name) values ($1, $2)
         on conflict (email) do update set name = case when excluded.name = '' then accounts.name else excluded.name end
         where not accounts.is_demo returning id`,
        [claims.sub, (claims.name ?? "").trim().slice(0, 120)],
      );
      if (!account) throw new UnauthorizedException();
      return this.open(q, account.id);
    });
  }

  async open(q: { query: Database["engine"]["query"] }, accountId: string, days = SESSION_DAYS): Promise<SessionStart> {
    const token = randomBytes(32).toString("base64url");
    await q.query("delete from sessions where expires_at < now()");
    const [row] = await q.query(
      "insert into sessions (account_id, token_hash, expires_at) values ($1, $2, now() + make_interval(days => $3)) returning expires_at",
      [accountId, hash(token), days],
    );
    return { token, expiresAt: iso(row!.expires_at) };
  }

  /** The person behind a session, read on every request, so ending one works at once. */
  async who(token: string): Promise<Account | null> {
    const [r] = await this.db.system((q) =>
      q.query<{ id: string; email: string; name: string; is_demo: boolean }>(
        "select a.id, a.email, a.name, a.is_demo from sessions s join accounts a on a.id = s.account_id where s.token_hash = $1 and s.expires_at > now()",
        [hash(token)],
      ),
    );
    return r ? { id: r.id, email: r.email, name: r.name, isDemo: r.is_demo } : null;
  }

  async close(token: string) {
    await this.db.system((q) => q.query("delete from sessions where token_hash = $1", [hash(token)]));
  }
  /** Closes the account and everything in it. */
  async erase(accountId: string) {
    await this.db.system((q) => q.query("delete from accounts where id = $1", [accountId]));
  }
}

export const OPEN = "open-door";
/** For the endpoints used before anyone is signed in. They still need our web server's secret. */
export const BeforeSignIn = () => SetMetadata(OPEN, "web");
export const Public = () => SetMetadata(OPEN, "public");

/** Default deny: every endpoint needs our web server's secret and a live session, unless it says otherwise. */
@Injectable()
export class DoorGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(ENV) private readonly env: Env,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const open = this.reflector.getAllAndOverride<string | undefined>(OPEN, [ctx.getHandler(), ctx.getClass()]);
    if (open === "public") return true;
    const req = ctx.switchToHttp().getRequest<WithAccount>();
    const given = createHash("sha256")
      .update(String(req.headers["x-recall-web"] ?? ""))
      .digest();
    const want = createHash("sha256").update(this.env.RECALL_WEB_SECRET).digest();
    if (!timingSafeEqual(given, want)) throw new UnauthorizedException();
    if (open === "web") return true;
    const token = bearer(req);
    const account = token ? await this.auth.who(token) : null;
    if (!account) throw new UnauthorizedException();
    req.account = account;
    return true;
  }
}

/** Every request comes from one web server, so limits follow the session, or the visitor's address before sign-in. */
@Injectable()
export class RateGuard extends ThrottlerGuard {
  protected override async getTracker(req: WithAccount): Promise<string> {
    const token = bearer(req);
    return token ? hash(token) : `ip:${String(req.headers["x-client-ip"] ?? req.ip)}`;
  }
}

export const Me = createParamDecorator((_: unknown, ctx: ExecutionContext): Account => {
  const { account } = ctx.switchToHttp().getRequest<WithAccount>();
  if (!account) throw new UnauthorizedException();
  return account;
});
export const Token = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => bearer(ctx.switchToHttp().getRequest<Request>()) ?? "",
);
