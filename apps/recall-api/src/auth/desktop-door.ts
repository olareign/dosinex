import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { SessionStart } from "@dosinex/recall";
import {
  CODE_LETTERS,
  DESKTOP_ASK_MINUTES,
  DESKTOP_CODE_MINUTES,
  DESKTOP_TRIES,
  DesktopAsk,
  type DesktopApproved,
  DesktopAskId,
  type DesktopAskMade,
  RedeemDesktop,
} from "@dosinex/recall/desktop";
import { Database, iso } from "../database/database.js";
import { ApiProblem, read } from "../problem.js";
import { type Account, AuthService, hash } from "./auth.js";

const sha256 = (v: string) => createHash("sha256").update(v).digest();
/** PKCE's S256: the challenge is the base64url SHA-256 of the secret. Compared in constant time. */
function matches(verifier: string, challenge: string): boolean {
  const want = Buffer.from(challenge, "base64url");
  const got = sha256(verifier);
  return want.length === got.length && timingSafeEqual(want, got);
}
const newCode = () => {
  let c = "";
  for (let i = 0; i < 8; i++) c += CODE_LETTERS[randomInt(CODE_LETTERS.length)];
  return `${c.slice(0, 4)}-${c.slice(4)}`;
};
const GONE = () =>
  new ApiProblem(
    400,
    "OLD_CODE",
    "That code didn't work. It may have expired or been used already. Press Sign in with your browser to get a new one.",
  );

/**
 * The desktop app signs in through the browser. Three steps, each its own check: the app's ask (made before sign-in),
 * the person's press of Open Recall (signed in), and the app's redeem with its secret (signed out, one use).
 */
@Injectable()
export class DesktopDoor {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  /** Keeps the app's challenge and state, before anyone signs in. Anyone may make one; it opens nothing by itself. */
  async ask(body: unknown): Promise<DesktopAskMade> {
    const { challenge, state } = read(DesktopAsk, body);
    const id = randomBytes(16).toString("base64url");
    await this.db.system(async (q) => {
      await q.query("delete from desktop_asks where expires_at < now()");
      await q.query(
        `insert into desktop_asks (id, challenge, state, expires_at)
         values ($1, $2, $3, now() + make_interval(mins => $4))`,
        [id, challenge, state, DESKTOP_ASK_MINUTES],
      );
    });
    return { id };
  }

  /** The person pressed Open Recall on the website. A new code each press; only its hash is kept. */
  async approve(me: Account, askId: string): Promise<DesktopApproved> {
    if (me.isDemo) throw new ApiProblem(403, "DEMO", "The demo can't sign in the desktop app. Sign in with your own account.");
    const id = DesktopAskId.safeParse(askId).data;
    if (!id) throw GONE();
    const code = newCode();
    const row = await this.db.system(async (q) => {
      const [r] = await q.query<{ state: string; expires_at: Date }>(
        `update desktop_asks set account_id = $2, code_hash = $3, approved_at = now(), tries = 0,
                expires_at = now() + make_interval(mins => $4)
          where id = $1 and used_at is null and expires_at > now() and (account_id is null or account_id = $2)
          returning state, expires_at`,
        [id, me.id, hash(code), DESKTOP_CODE_MINUTES],
      );
      return r;
    });
    if (!row) throw GONE();
    return { code, state: row.state, expiresAt: iso(row.expires_at) };
  }

  /** The app sends the code and its secret. Both must fit, once, in time; then it gets a session of its own. */
  async redeem(body: unknown): Promise<SessionStart> {
    const { code, verifier } = read(RedeemDesktop, body);
    if (!code) throw GONE();
    const session = await this.db.system(async (q): Promise<SessionStart | null> => {
      const [ask] = await q.query<{ id: string; challenge: string; account_id: string }>(
        `select id, challenge, account_id from desktop_asks
          where code_hash = $1 and used_at is null and approved_at is not null and expires_at > now()
          for update`,
        [hash(code)],
      );
      if (!ask) return null;
      if (!matches(verifier, ask.challenge)) {
        // Someone has the code but not the app's secret. A few tries, then the code is gone for good. Kept, not thrown,
        // so the count is saved.
        await q.query(
          `update desktop_asks set tries = tries + 1,
                  expires_at = case when tries + 1 >= $2 then now() else expires_at end
            where id = $1`,
          [ask.id, DESKTOP_TRIES],
        );
        return null;
      }
      await q.query("update desktop_asks set used_at = now() where id = $1", [ask.id]);
      // Still allowed in? Removing someone works at once, here too. The demo never gets here: it cannot approve.
      const [who] = await q.query<{ is_demo: boolean; status: string | null }>(
        "select a.is_demo, p.status from accounts a left join people p on p.email = a.email where a.id = $1",
        [ask.account_id],
      );
      if (!who || who.is_demo || who.status === "removed") return null;
      return this.auth.open(q, ask.account_id);
    });
    if (!session) throw GONE();
    return session;
  }
}
