import { createHash } from "node:crypto";
import { type Adapter, type AdapterPayload, errors } from "oidc-provider";
import type { Database } from "../database/database.js";

const hash = (id: string) => createHash("sha256").update(id).digest("hex");
const DAY = 86_400;
/** An app that registered itself is forgotten when nobody has used it for this long. */
const APP_DAYS = 90;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Where the sign-in library keeps its codes and tokens. The library looks a token up by the token itself, so only a
 * hash of it is stored. Its "grant" is a row in `connections`: when that goes, everything given to the app goes too.
 */
export class RecordStore implements Adapter {
  constructor(
    private readonly db: Database,
    private readonly model: string,
  ) {}

  async upsert(id: string, payload: AdapterPayload, expiresIn?: number): Promise<void> {
    const seconds = expiresIn ?? APP_DAYS * DAY;
    // `jti` is the token. It must not reach the table.
    const { jti: _token, ...kept } = payload;
    const connection = this.model === "Grant" ? id : (payload.grantId ?? null);
    await this.db.system(async (q) => {
      if (connection && this.model !== "Grant") {
        // Locks the connection, so a renewal and a removal at the same moment cannot leave a live token behind.
        const [live] = await q.query(
          `update connections set expires_at = greatest(expires_at, now() + make_interval(secs => $2)) where id = $1 returning id`,
          [connection, seconds],
        );
        if (!live) throw new errors.InvalidGrant("connection removed");
      }
      await q.query(
        `insert into connection_records (model, id_hash, connection_id, payload, expires_at)
         values ($1, $2, $3, $4::jsonb, now() + make_interval(secs => $5))
         on conflict (model, id_hash) do update set payload = excluded.payload, expires_at = excluded.expires_at`,
        [this.model, hash(id), connection, JSON.stringify(kept), seconds],
      );
    });
  }

  async find(id: string): Promise<AdapterPayload | undefined> {
    const [row] = await this.db.system(async (q) => {
      if (this.model === "Client")
        await q.query(
          `update connection_records set expires_at = now() + make_interval(days => $2)
           where model = 'Client' and id_hash = $1 and expires_at between now() and now() + make_interval(days => $2 - 1)`,
          [hash(id), APP_DAYS],
        );
      return q.query<{ payload: AdapterPayload; consumed: number | null }>(
        `select payload, extract(epoch from consumed_at)::int as consumed from connection_records
         where model = $1 and id_hash = $2 and expires_at > now()`,
        [this.model, hash(id)],
      );
    });
    if (!row) return undefined;
    return {
      ...row.payload,
      ...(this.model !== "Client" && { jti: id }),
      ...(row.consumed !== null && { consumed: row.consumed }),
    };
  }

  /** Spends a code or a renewal token. Of two requests at the same moment, one is refused. */
  async consume(id: string): Promise<void> {
    const [spent] = await this.db.system((q) =>
      q.query(
        `update connection_records set consumed_at = now() where model = $1 and id_hash = $2 and consumed_at is null returning model`,
        [this.model, hash(id)],
      ),
    );
    if (!spent) throw new errors.InvalidGrant("already used");
  }

  async destroy(id: string): Promise<void> {
    if (this.model === "Grant") return this.revokeByGrantId(id);
    await this.db.system((q) =>
      q.query("delete from connection_records where model = $1 and id_hash = $2", [this.model, hash(id)]),
    );
  }
  async revokeByGrantId(grantId: string): Promise<void> {
    if (UUID.test(grantId)) await this.db.system((q) => q.query("delete from connections where id = $1", [grantId]));
  }

  // Used only by sign-in methods that are switched off here.
  async findByUid(): Promise<undefined> {
    return undefined;
  }
  async findByUserCode(): Promise<undefined> {
    return undefined;
  }
}

/** Clears what has run out. Called when someone starts to connect an app, so it needs no timer. */
export async function sweep(db: Database): Promise<void> {
  await db.system(async (q) => {
    await q.query("delete from connection_records where expires_at < now()");
    await q.query("delete from connections where expires_at < now()");
  });
}
