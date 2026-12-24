import "reflect-metadata";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { SessionStart } from "@dosinex/recall";
import type { PersonStatus, RecallSettings } from "@dosinex/recall/admin";
import { signToken, verifyToken } from "@dosinex/recall/tokens";
import type { Request } from "express";
import { ENV, type Env } from "../config/config.js";
import { Database, iso, type Q } from "../database/database.js";
import { LettersService } from "../letters/letters.service.js";
import { ApiProblem } from "../problem.js";
import { readSettings } from "../settings.js";

/** `tester`: an admin let them in, so they use everything without a pass. */
export type Account = { id: string; email: string; name: string; isDemo: boolean; tester: boolean };
type WithAccount = Request & { account?: Account; sessionHash?: string };
export const SESSION_DAYS = 30;
export const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const bearer = (req: Request) => /^Bearer (\S{20,200})$/.exec(req.headers.authorization ?? "")?.[1];

/** The one rule for who may use Recall. Someone an admin removed stays out even when it is open to everyone. */
const mayEnter = (who: RecallSettings["who"], status: PersonStatus | null | undefined) =>
  status === "free" || (who === "anyone" && status !== "removed");

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(LettersService) private readonly letters: LettersService,
  ) {}

  /** The setup list gives Recall its first people. After that the admin dashboard decides, so a removal stays a removal. */
  async onApplicationBootstrap() {
    if (!this.env.RECALL_TESTERS.length) return;
    await this.db.system((q) =>
      q.query(
        `insert into people (email, status) select distinct unnest($1::text[]), 'free'
         on conflict (email) do update set status = 'free' where people.status in ('waiting', 'member')`,
        [this.env.RECALL_TESTERS],
      ),
    );
  }

  /** Dosinex vouches for a person with a one-use token; an invited person gets a Recall session. */
  async handoff(token: unknown, state: unknown): Promise<SessionStart> {
    const claims = verifyToken(token, { aud: "recall-handoff", secret: this.env.DOSINEX_SHARED_SECRET });
    // The state ties the hand-over to the browser that asked for it, so nobody can be signed in to someone else's account.
    if (!claims || !claims.state || claims.state !== state) throw new UnauthorizedException();
    const name = (claims.name ?? "").trim().slice(0, 120);
    const session = await this.db.system(async (q) => {
      const { who } = (await readSettings(q)).settings;
      const [person] = await q.query<{ status: PersonStatus }>("select status from people where email = $1", [
        claims.sub,
      ]);
      if (!mayEnter(who, person?.status)) throw this.notOpen(claims.sub, name, person?.status);
      const spent = await q.query("insert into used_handoffs (id) values ($1) on conflict do nothing returning id", [
        claims.jti,
      ]);
      if (!spent.length) throw new UnauthorizedException();
      await q.query("delete from used_handoffs where used_at < now() - interval '1 day'");
      const [account] = await q.query<{ id: string }>(
        `insert into accounts (email, name) values ($1, $2)
         on conflict (email) do update set name = case when excluded.name = '' then accounts.name else excluded.name end
         where not accounts.is_demo returning id`,
        [claims.sub, name],
      );
      if (!account) throw new UnauthorizedException();
      await q.query(
        `insert into people (email, name, status) values ($1, $2, 'member')
         on conflict (email) do update set name = case when excluded.name = '' then people.name else excluded.name end,
           status = case when people.status = 'waiting' then 'member' else people.status end`,
        [claims.sub, name],
      );
      await this.letters.write(q, account.id, "welcome");
      return this.open(q, account.id);
    });
    this.letters.sendSoon();
    return session;
  }

  private notOpen(email: string, name: string, status: PersonStatus | undefined): ApiProblem {
    if (status === "removed")
      return new ApiProblem(403, "NOT_OPEN", "Recall is not open for this account. What you saved is still kept.");
    if (status === "waiting")
      return new ApiProblem(403, "ASKED", "You have asked for access. Sign in again once we have let you in.");
    // Dosinex has just vouched for them, so they may ask without going round again.
    const ask = signToken({ aud: "recall-ask", sub: email, name, secret: this.env.RECALL_WEB_SECRET, ttlSeconds: 900 });
    return new ApiProblem(
      403,
      "NOT_OPEN",
      "Recall is in a private test. Ask for access and we will take a look.",
      undefined,
      ask,
    );
  }
  /** Puts someone on the waiting list. Asking twice changes nothing. */
  async ask(token: unknown): Promise<{ ok: true }> {
    const claims = verifyToken(token, { aud: "recall-ask", secret: this.env.RECALL_WEB_SECRET });
    if (!claims)
      throw new ApiProblem(401, "ASK_AGAIN", "That took a while. Sign in with Dosinex again, then ask for access.");
    await this.db.system((q) =>
      q.query(
        "insert into people (email, name, status, asked_at) values ($1, $2, 'waiting', now()) on conflict (email) do nothing",
        [claims.sub, claims.name ?? ""],
      ),
    );
    return { ok: true };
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
    return this.admit(
      "sessions s join accounts a on a.id = s.account_id",
      "s.token_hash = $1 and s.expires_at > now()",
      [hash(token)],
    );
  }
  /** The person an AI app's connection belongs to, checked on every call. The demo has no real connections. */
  async viaConnection(connectionId: string): Promise<Account | null> {
    const me = await this.admit(
      "connections c join accounts a on a.id = c.account_id",
      "c.id = $1 and c.expires_at > now()",
      [connectionId],
    );
    return me?.isDemo ? null : me;
  }
  async byId(accountId: string): Promise<Account | null> {
    const me = await this.admit("accounts a", "a.id = $1", [accountId]);
    return me?.isDemo ? null : me;
  }

  private admit(from: string, where: string, params: string[]): Promise<Account | null> {
    return this.db.system(async (q: Q) => {
      const [r] = await q.query<{
        id: string;
        email: string;
        name: string;
        is_demo: boolean;
        status: PersonStatus | null;
        stale: boolean;
      }>(
        `select a.id, a.email, a.name, a.is_demo, p.status,
                (a.last_seen_at is null or a.last_seen_at < now() - interval '10 minutes') as stale
         from ${from} left join people p on p.email = a.email where ${where}`,
        params,
      );
      if (!r) return null;
      // Checked every time, so removing someone, or closing Recall to a test again, works at once.
      if (!r.is_demo && !mayEnter((await readSettings(q)).settings.who, r.status)) return null;
      if (r.stale) await q.query("update accounts set last_seen_at = now() where id = $1", [r.id]);
      return { id: r.id, email: r.email, name: r.name, isDemo: r.is_demo, tester: r.status === "free" };
    });
  }

  /** The person behind a browser extension's token. Kept apart from sessions, so neither opens the other's doors. */
  async whoseExtension(token: string): Promise<Account | null> {
    return this.db.system(async (q) => {
      const [r] = await q.query<{
        id: string;
        email: string;
        name: string;
        is_demo: boolean;
        status: PersonStatus | null;
        link: string;
        stale: boolean;
      }>(
        `select a.id, a.email, a.name, a.is_demo, p.status, l.id as link,
                (l.last_used_at is null or l.last_used_at < now() - interval '10 minutes') as stale
         from extension_links l join accounts a on a.id = l.account_id left join people p on p.email = a.email
         where l.token_hash = $1 and l.expires_at > now()`,
        [hash(token)],
      );
      if (!r) return null;
      if (!r.is_demo && !mayEnter((await readSettings(q)).settings.who, r.status)) return null;
      if (r.stale) {
        await q.query("update extension_links set last_used_at = now() where id = $1", [r.link]);
        await q.query("update accounts set last_seen_at = now() where id = $1", [r.id]);
      }
      return { id: r.id, email: r.email, name: r.name, isDemo: r.is_demo, tester: r.status === "free" };
    });
  }

  async close(token: string) {
    await this.db.system((q) => q.query("delete from sessions where token_hash = $1", [hash(token)]));
  }
  /** Closes the account and everything in it. */
  async erase(accountId: string) {
    await this.db.system(async (q) => {
      // An invitation belongs to the admin who gave it, so it stays, without the name. Any other record goes.
      const mine = "email = (select email from accounts where id = $1 and not is_demo)";
      await q.query(`update people set name = '' where status = 'free' and ${mine}`, [accountId]);
      await q.query(`delete from people where status <> 'free' and ${mine}`, [accountId]);
      await q.query("delete from accounts where id = $1", [accountId]);
    });
  }
}

export const OPEN = "open-door";
/** For the endpoints used before anyone is signed in. They still need our web server's secret. */
export const BeforeSignIn = () => SetMetadata(OPEN, "web");
export const Public = () => SetMetadata(OPEN, "public");
/** For AI apps and the browsers they send here: no web secret. The sign-in library and the token decide. */
export const ForAiApps = () => SetMetadata(OPEN, "app");
/** For the Dosinex admin dashboard: no web secret and no session, only a token Dosinex signed a moment ago. */
export const AdminOnly = () => SetMetadata(OPEN, "admin");

/** For the browser extension: our web server's secret and an extension's own token. A session does not open these. */
export const ExtensionOnly = () => SetMetadata(OPEN, "extension");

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
    if (open === "public" || open === "app") return true;
    const req = ctx.switchToHttp().getRequest<WithAccount>();
    if (open === "admin") {
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1];
      if (!verifyToken(token, { aud: "dosinex-admin", secret: this.env.DOSINEX_SHARED_SECRET }))
        throw new UnauthorizedException();
      return true;
    }
    const given = createHash("sha256")
      .update(String(req.headers["x-recall-web"] ?? ""))
      .digest();
    const want = createHash("sha256").update(this.env.RECALL_WEB_SECRET).digest();
    if (!timingSafeEqual(given, want)) throw new UnauthorizedException();
    if (open === "web") return true;
    const token = bearer(req);
    const account = !token
      ? null
      : open === "extension"
        ? await this.auth.whoseExtension(token)
        : await this.auth.who(token);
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
    if (token) return hash(token);
    // Only our web server calls /v1, and it says whose browser is asking. Anyone else could write that header.
    if (req.path.startsWith("/v1/")) return `ip:${String(req.headers["x-client-ip"] ?? req.ip)}`;
    return `ip:${String(req.headers["cf-connecting-ip"] ?? req.ip)}`;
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
