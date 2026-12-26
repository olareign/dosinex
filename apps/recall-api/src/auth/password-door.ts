import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { ForgotPassword, PasswordSignIn, PasswordSignUp, type SessionStart } from "@dosinex/recall";
import { signToken } from "@dosinex/recall/tokens";
import { ENV, type Env } from "../config/config.js";
import { Database } from "../database/database.js";
import { DOSINEX, type DosinexPort } from "../dosinex/dosinex.port.js";
import { ApiProblem, read } from "../problem.js";
import { AuthService } from "./auth.js";

const key = (kind: string, value: string) => createHash("sha256").update(`${kind}:${value}`).digest("hex");
/** Enough for someone who forgot which password it was, or an office behind one address; not for guessing. */
const LIMITS = {
  account: { most: 8, minutes: 15 },
  address: { most: 30, minutes: 15 },
  signUp: { most: 10, minutes: 60 },
  forgot: { most: 10, minutes: 60 },
} as const;

/**
 * Recall's own sign-in and sign-up pages. Dosinex keeps the account and checks the password; Recall passes it on and
 * never stores or logs it. What comes back is a one-use pass, and `handoff` decides who may come in.
 */
@Injectable()
export class PasswordDoor {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(DOSINEX) private readonly dosinex: DosinexPort,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async signIn(body: unknown, ip = "unknown"): Promise<SessionStart> {
    const { email, password } = read(PasswordSignIn, body);
    const free =
      (await this.allow(key("address", ip), LIMITS.address)) &&
      (await this.allow(key("account", email), LIMITS.account));
    if (!free) throw new ApiProblem(429, "SLOW_DOWN", "Too many tries. Wait 15 minutes, or set a new password.");
    const state = randomBytes(24).toString("base64url");
    const pass = await this.ask(() => this.dosinex.signIn(email, { password, state }));
    if (!pass)
      throw new ApiProblem(
        400,
        "WRONG_PASSWORD",
        "That email and password do not go together. Check both and try again.",
      );
    return this.auth.handoff(pass, state);
  }

  async signUp(body: unknown, ip = "unknown"): Promise<SessionStart> {
    const { name, email, password } = read(PasswordSignUp, body);
    if (!(await this.allow(key("sign-up", ip), LIMITS.signUp)))
      throw new ApiProblem(429, "SLOW_DOWN", "Too many new accounts from this network. Try again in an hour.");
    const state = randomBytes(24).toString("base64url");
    const pass = await this.ask(() => this.dosinex.signUp(email, { name, password, state }));
    if (!pass) {
      const message = "That email already has a Dosinex account. Sign in with it instead.";
      throw new ApiProblem(409, "HAS_ACCOUNT", message, { email: message });
    }
    return this.auth.handoff(pass, state);
  }

  /**
   * A signed note for Dosinex's website, which keeps the links and sends the email. Our own web server carries it there;
   * the browser never sees it. It says nothing about whether the account exists.
   */
  async forgot(body: unknown, ip = "unknown"): Promise<{ note: string }> {
    const { email } = read(ForgotPassword, body);
    if (!(await this.allow(key("forgot", ip), LIMITS.forgot)))
      throw new ApiProblem(429, "SLOW_DOWN", "Too many tries. Wait an hour, then ask again.");
    return { note: signToken({ aud: "recall-forgot", sub: email, secret: this.env.DOSINEX_SHARED_SECRET }) };
  }

  private async ask(job: () => Promise<string | null>): Promise<string | null> {
    try {
      return await job();
    } catch (err) {
      console.error("[auth] Dosinex did not answer:", err instanceof Error ? err.message : "unknown");
      throw new ApiProblem(503, "DOSINEX_AWAY", "Your account could not be checked just now. Try again in a minute.");
    }
  }

  /** Counts this try and says whether it is still within the limit. Two at once are counted one after the other. */
  private allow(k: string, { most, minutes }: { most: number; minutes: number }): Promise<boolean> {
    return this.db.system(async (q) => {
      await q.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [k]);
      await q.query("delete from door_attempts where at < now() - interval '1 hour'");
      const rows = await q.query(
        `insert into door_attempts (key) select $1::text
          where (select count(*) from door_attempts where key = $1::text and at > now() - make_interval(mins => $2)) < $3
         returning key`,
        [k, minutes, most],
      );
      return rows.length > 0;
    });
  }
}
