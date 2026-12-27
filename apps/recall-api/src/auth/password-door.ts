import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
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
  code: { most: 3, minutes: 60 },
} as const;
const CODE_MINUTES = 30;
const CODE_TRIES = 5;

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
    const { name, email, password, code } = read(PasswordSignUp, body);
    // Typing the code is not a new account from this network, so it is not counted as one. It cannot open one either.
    const free = code
      ? await this.allow(key("address", ip), LIMITS.address)
      : await this.allow(key("sign-up", ip), LIMITS.signUp);
    if (!free) throw new ApiProblem(429, "SLOW_DOWN", "Too many new accounts from this network. Try again in an hour.");
    // A right password opens an account that exists, so this page counts tries at it like the sign-in page.
    if (!(await this.allow(key("account", email), LIMITS.account)))
      throw new ApiProblem(429, "SLOW_DOWN", "Too many tries. Wait 15 minutes, then try again.");
    const confirmed = !!code && (await this.codeIsRight(email, code));
    const state = randomBytes(24).toString("base64url");
    const pass = await this.ask(() =>
      code && !confirmed
        ? // The same press sent twice: the first one used the code up and saved the password.
          this.dosinex.signIn(email, { password, state })
        : this.dosinex.signUp(email, { name, password, state, confirmed }),
    );
    if (pass) {
      const session = await this.auth.handoff(pass, state);
      if (confirmed) await this.db.system((q) => q.query("delete from sign_up_codes where email = $1", [email]));
      return session;
    }
    const [here] = await this.db.system((q) => q.query("select 1 from accounts where email = $1", [email]));
    if (here) {
      const message = "You already have a Recall account. Sign in, or set a new password.";
      throw new ApiProblem(409, "HAS_ACCOUNT", message, { email: message });
    }
    if (code) {
      const message = "That code is wrong or too old. Check the newest email, or send a new code.";
      throw new ApiProblem(400, "WRONG_CODE", message, { code: message });
    }
    await this.sendCode(email);
    throw new ApiProblem(409, "CONFIRM_EMAIL", "That email has a Dosinex account. We sent a code to it.");
  }

  /** Only the owner of the email can read it, so nobody can choose a password for someone else's account. */
  private async sendCode(email: string): Promise<void> {
    if (!(await this.allow(key("code", email), LIMITS.code)))
      throw new ApiProblem(
        429,
        "SLOW_DOWN",
        "We sent enough codes to that email for now. Use the newest one, or sign in with your Dosinex password.",
      );
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    await this.db.system(async (q) => {
      await q.query("delete from sign_up_codes where expires_at < now()");
      await q.query(
        `insert into sign_up_codes (email, code_hash, expires_at) values ($1, $2, now() + make_interval(mins => $3))
         on conflict (email) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0`,
        [email, this.codeHash(email, code), CODE_MINUTES],
      );
    });
    // No name in it: whoever typed the name may not be the person who reads the email.
    const letter = { id: randomUUID(), kind: "code", name: "", code, minutes: CODE_MINUTES } as const;
    const said = await this.dosinex.letter(email, letter).catch((err: unknown) => {
      console.error("[auth] the code was not sent:", err instanceof Error ? err.message : "unknown");
      return "refused" as const;
    });
    if (said !== "sent")
      throw new ApiProblem(
        503,
        "NOT_SENT",
        "That email has a Dosinex account, and we could not send it a code. Sign in with your Dosinex password instead.",
      );
  }

  /** Every look counts as a try, in the same statement, so many at once cannot get more of them. */
  private async codeIsRight(email: string, code: string): Promise<boolean> {
    const [row] = await this.db.system((q) =>
      q.query<{ code_hash: string }>(
        `update sign_up_codes set tries = tries + 1 where email = $1 and tries < $2 and expires_at > now()
         returning code_hash`,
        [email, CODE_TRIES],
      ),
    );
    return !!row && timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(this.codeHash(email, code)));
  }
  private codeHash(email: string, code: string): string {
    return createHmac("sha256", this.env.DOSINEX_SHARED_SECRET).update(`sign-up:${email}:${code}`).digest("hex");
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
