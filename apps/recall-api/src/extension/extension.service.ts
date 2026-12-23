import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  ApproveExtension,
  type ExtensionCues,
  type ExtensionLink,
  extensionReturn,
  type ExtensionToken,
  RedeemExtension,
} from "@dosinex/recall/extension";
import { type Account, hash, SESSION_DAYS } from "../auth/auth.js";
import { ENV, type Env } from "../config/config.js";
import { CuesService } from "../cues/cues.service.js";
import { Database, iso } from "../database/database.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { SettingsService } from "../settings.js";

const secret = () => randomBytes(32).toString("base64url");
/** More browsers than anyone uses. The oldest gives way to a new one. */
const MOST_LINKS = 10;

/**
 * Lets a browser extension read a person's cues. The person approves on a Recall page; the extension that asked gets a
 * one-use code, and swaps it for a token with a secret only it knows (OAuth's authorization code with PKCE).
 */
@Injectable()
export class ExtensionService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(CuesService) private readonly saved: CuesService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  /** Off means off for the demo too: nobody is shown it before the owner opens it. */
  private async needOpen(): Promise<void> {
    if (await this.settings.on("extension")) return;
    throw new ApiProblem(
      403,
      "PAUSED",
      "The browser extension is switched off for now. Your cues are still in Recall.",
    );
  }

  async approve(me: Account, body: unknown): Promise<{ goTo: string }> {
    const ask = read(ApproveExtension, body);
    await this.needOpen();
    if (!this.env.RECALL_EXTENSION_IDS.includes(ask.extension))
      throw new ApiProblem(
        400,
        "UNKNOWN_EXTENSION",
        "This is not the Dosinex Recall extension, so nothing was shared.",
      );
    const code = secret();
    await this.db.as(me.id, async (q) => {
      await q.query(
        `delete from extension_links where account_id = $1 and (expires_at < now()
           or (connected_at is null and code_expires_at < now())
           or id in (select id from extension_links where account_id = $1 and connected_at is not null
                     order by connected_at desc offset $2))`,
        [me.id, MOST_LINKS - 1],
      );
      await q.query(
        `insert into extension_links (account_id, browser, code_hash, challenge, code_expires_at, expires_at)
         values ($1, $2, $3, $4, now() + interval '2 minutes', now() + make_interval(days => $5))`,
        [me.id, ask.browser, hash(code), ask.challenge, me.isDemo ? 1 : SESSION_DAYS],
      );
    });
    return { goTo: extensionReturn(ask, { code }) };
  }

  /** One statement, so a code sent twice at the same moment still works once. */
  async redeem(body: unknown): Promise<ExtensionToken> {
    const { code, verifier } = read(RedeemExtension, body);
    await this.needOpen();
    const token = secret();
    const [row] = await this.db.system((q) =>
      q.query(
        `update extension_links
         set token_hash = $3, connected_at = now(), code_hash = null, challenge = null, code_expires_at = null
         where code_hash = $1 and challenge = $2 and code_expires_at > now() returning expires_at`,
        [hash(code), createHash("sha256").update(verifier).digest("base64url"), hash(token)],
      ),
    );
    if (!row)
      throw new ApiProblem(401, "ASK_AGAIN", "That sign-in took too long or was already used. Sign in again.");
    return { token, expiresAt: iso(row.expires_at) };
  }

  async links(me: Account): Promise<ExtensionLink[]> {
    const rows = await this.db.as(me.id, (q) =>
      q.query(
        `select id, browser, connected_at, last_used_at, expires_at from extension_links
         where account_id = $1 and connected_at is not null and expires_at > now() order by connected_at desc, id`,
        [me.id],
      ),
    );
    return rows.map((r) => ({
      id: r.id as string,
      browser: r.browser as string,
      connectedAt: iso(r.connected_at),
      lastUsedAt: r.last_used_at ? iso(r.last_used_at) : null,
      expiresAt: iso(r.expires_at),
    }));
  }
  async end(me: Account, id: string): Promise<void> {
    const rows = await this.db.as(me.id, (q) =>
      q.query("delete from extension_links where id = $1 and account_id = $2 returning id", [id, me.id]),
    );
    if (!rows.length) throw notFound("That connection");
  }
  async signOut(token: string): Promise<void> {
    await this.db.system((q) => q.query("delete from extension_links where token_hash = $1", [hash(token)]));
  }

  async cues(me: Account): Promise<ExtensionCues> {
    await this.needOpen();
    const cues = await this.saved.list(me);
    return {
      isDemo: me.isDemo,
      cues: cues.map(({ id, title, question, basis, cards, story }) => ({ id, title, question, basis, cards, story })),
    };
  }
}
