import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import {
  ConnectAnswer,
  type ConnectAsk,
  ConnectAskId,
  type ConnectGo,
  type Connection,
  type Connections,
  MAX_CONNECTIONS,
} from "@dosinex/recall";
import { signToken, verifyToken } from "@dosinex/recall/tokens";
import type { Request, Response } from "express";
import type Provider from "oidc-provider";
import { type Account, AuthService } from "../auth/auth.js";
import { ENV, type Env } from "../config/config.js";
import { Database, iso, type Row } from "../database/database.js";
import { ApiProblem, notFound, read, readId } from "../problem.js";
import { readSettings } from "../settings.js";
import { nameOf, onThisComputer } from "./apps.js";
import { makeProvider, SCOPE } from "./provider.js";
import { sweep } from "./record-store.js";

const tooOld = () =>
  new ApiProblem(404, "TOO_OLD", "That request is finished or too old. Start again from your AI app.");
const toConnection = (r: Row): Connection => ({
  id: r.id as string,
  name: r.name as string,
  createdAt: iso(r.created_at),
  lastUsedAt: r.last_used_at ? iso(r.last_used_at) : null,
  sent: r.sent_at
    ? {
        state: r.sent_status === "ready" || r.sent_status === "failed" ? r.sent_status : "sorting",
        items: Number(r.sent_items),
        at: iso(r.sent_at),
      }
    : null,
});
export type Caller = { me: Account; connectionId: string; name: string };

/** AI apps a person lets send career memory: asking, saying yes, listing and removing. */
@Injectable()
export class ConnectService {
  /** Missing until both public addresses are set. */
  readonly provider: Provider | undefined;
  readonly resource: string | undefined;
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {
    const { RECALL_API_PUBLIC_URL: issuer, RECALL_WEB_URL: web } = env;
    if (!issuer || !web) return;
    this.resource = `${issuer}/mcp`;
    this.provider = makeProvider({
      db,
      issuer,
      web,
      secret: env.RECALL_WEB_SECRET,
      mayEnter: async (id) => (await this.auth.byId(id)) !== null,
    });
  }

  /** Switched on by an admin, and set up. The demo shows it, but nothing can connect to the demo. */
  async isOpen(me?: Pick<Account, "isDemo">): Promise<boolean> {
    if (me?.isDemo) return true;
    return !!this.provider && (await this.db.system(readSettings)).settings.features.connect;
  }
  private async ready(): Promise<Provider> {
    if (!this.provider || !(await this.isOpen()))
      throw new ApiProblem(403, "PAUSED", "Connecting AI apps is not available yet. Copy the prompt instead.");
    return this.provider;
  }

  // ── For the person, in Recall ─────────────────────────────────────────────

  async list(me: Account): Promise<Connections> {
    const rows = await this.db.as(me.id, (q) =>
      q.query(
        `select c.*, i.status as sent_status, i.item_count as sent_items, i.created_at as sent_at
         from connections c left join lateral (
           select status, item_count, created_at from imports
           where account_id = c.account_id and kind = 'app' and label = c.name order by created_at desc limit 1
         ) i on true
         where c.account_id = $1 and c.expires_at > now() order by c.created_at desc`,
        [me.id],
      ),
    );
    const open = await this.isOpen(me);
    return {
      open,
      address: open && !me.isDemo ? (this.resource ?? null) : null,
      connections: rows.map(toConnection),
    };
  }
  /** Works even while connecting is switched off, so nobody is stuck with an app they want gone. */
  async remove(me: Account, id: string): Promise<void> {
    const gone = await this.db.as(me.id, (q) =>
      q.query("delete from connections where id = $1 and account_id = $2 returning id", [readId(id), me.id]),
    );
    if (!gone.length) throw notFound("That app");
  }

  async ask(id: string): Promise<ConnectAsk> {
    const { returnsTo, says } = await this.pending(id);
    return {
      name: nameOf(returnsTo, says),
      returnsTo: new URL(returnsTo).hostname,
      onThisComputer: onThisComputer(returnsTo),
    };
  }
  private async pending(id: string) {
    const provider = await this.ready();
    if (!ConnectAskId.safeParse(id).success) throw tooOld();
    const found = await provider.Interaction.find(id);
    const returnsTo = found?.params.redirect_uri;
    const clientId = found?.params.client_id;
    // `result`: somebody has already answered it.
    if (!found || found.result || typeof returnsTo !== "string" || typeof clientId !== "string") throw tooOld();
    const client = await provider.Client.find(clientId);
    if (!client) throw tooOld();
    return { returnsTo, clientId, says: client.clientName };
  }
  /**
   * The answer goes back through the person's own browser with a ticket. Only the browser the AI app opened can finish,
   * so an approval given on a link from somebody else connects nothing.
   */
  async answer(me: Account, id: string, body: unknown): Promise<ConnectGo> {
    const { allow } = read(ConnectAnswer, body);
    await this.pending(id);
    const done = `${this.env.RECALL_API_PUBLIC_URL}/oauth/ask/${id}/done`;
    if (!allow) return { go: done };
    if (me.isDemo)
      throw new ApiProblem(403, "DEMO", "The demo cannot be connected to an AI app. Sign in with your own account.");
    if ((await this.list(me)).connections.length >= MAX_CONNECTIONS)
      throw new ApiProblem(
        409,
        "TOO_MANY",
        `You have ${MAX_CONNECTIONS} connected apps, which is the most. Remove one in Account first.`,
      );
    const ticket = signToken({
      aud: "recall-connect",
      sub: me.id,
      state: id,
      secret: this.env.RECALL_WEB_SECRET,
      ttlSeconds: 120,
    });
    return { go: `${done}?ticket=${ticket}` };
  }

  // ── For the browser the AI app opened ─────────────────────────────────────

  askPage(id: string): string {
    return `${this.env.RECALL_WEB_URL}/connect?${ConnectAskId.safeParse(id).success ? `ask=${id}` : "problem=1"}`;
  }
  /** Finishes with the library, which reads its own cookie to know this is the browser that started. */
  async finish(id: string, ticket: unknown, req: Request, res: Response): Promise<void> {
    const provider = await this.ready();
    const problem = () => res.redirect(303, this.askPage(""));
    const found = await provider.interactionDetails(req, res).catch(() => null);
    if (!found || found.uid !== id) return problem();
    if (found.result) return res.redirect(303, found.returnTo);
    if (ticket === undefined)
      return provider.interactionFinished(
        req,
        res,
        { error: "access_denied", error_description: "The person said no" },
        { mergeWithLastSubmission: false },
      );
    const claims = verifyToken(ticket, { aud: "recall-connect", secret: this.env.RECALL_WEB_SECRET });
    const me = claims?.state === id ? await this.auth.byId(claims.sub) : null;
    if (!me) return problem();
    const { returnsTo, clientId, says } = await this.pending(id);
    await sweep(this.db);
    const grantId = randomUUID();
    await this.db.as(me.id, (q) =>
      // A few minutes for the app to swap its code. Each token it gets moves this forward.
      q.query(
        "insert into connections (id, account_id, name, expires_at) values ($1, $2, $3, now() + interval '5 minutes')",
        [grantId, me.id, nameOf(returnsTo, says)],
      ),
    );
    const grant = new provider.Grant({ accountId: me.id, clientId });
    // The library lets a record bring its own id. Ours is the connection's, so removing one removes the other.
    grant.jti = grantId;
    grant.addResourceScope(this.resource!, SCOPE);
    await grant.save();
    await provider.interactionFinished(req, res, {
      login: { accountId: me.id, remember: false },
      consent: { grantId },
    });
  }

  // ── For the AI app ────────────────────────────────────────────────────────

  /** Who a token speaks for, or null. Read on every call, so removing the app or the person works at once. */
  async caller(token: string): Promise<Caller | null> {
    const found = await this.provider?.AccessToken.find(token);
    if (!found?.grantId || found.aud !== this.resource || !found.scopes.has(SCOPE)) return null;
    const connectionId = found.grantId;
    const me = await this.auth.viaConnection(connectionId);
    if (!me || me.id !== found.accountId) return null;
    const [row] = await this.db.as(me.id, (q) =>
      q.query<{ name: string }>(
        "update connections set last_used_at = now() where id = $1 and account_id = $2 returning name",
        [connectionId, me.id],
      ),
    );
    return row ? { me, connectionId, name: row.name } : null;
  }
}
