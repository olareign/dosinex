import type { Db } from "@dosinex/shared";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@dosinex/shared/password";

/** Demo accounts have no password and must never get one. The same domain as DEMO_EMAIL_DOMAIN in the web app. */
const DEMO_DOMAIN = "@demo.dosinex.invalid";

/**
 * Dosinex accounts for people who sign up or sign in on Recall's own pages: one account for both products. Recall never
 * keeps a password; it only learns whether this one was right. Someone may choose another password for Recall alone. It
 * opens nothing on Dosinex.
 */
export class RecallAccounts {
  constructor(private readonly db: Db) {}

  /** The person's name when the password is right, or null. Takes as long whether or not the account exists. */
  async check(email: string, password: string): Promise<{ name: string } | null> {
    const rows = await this.db.query<{ password_hash: string }>(
      `select password_hash from credentials where email = $1
       union all select password_hash from recall_passwords where email = $1`,
      [email],
    );
    // Always two looks, so the time says nothing about which passwords there are.
    const looks = await Promise.all(
      [0, 1].map((i) => (rows[i] ? verifyPassword(password, rows[i].password_hash) : verifyAgainstDummy(password))),
    );
    return looks.includes(true) ? { name: await this.nameOf(email) } : null;
  }

  /** Keeps a password for Recall alone, for someone who proved the email is theirs. The Dosinex one stays as it is. */
  async chooseForRecall(email: string, password: string): Promise<boolean> {
    if (!(await this.known(email))) return false;
    await this.db.query(
      `insert into recall_passwords (email, password_hash, updated_at) values ($1, $2, now())
       on conflict (email) do update set password_hash = excluded.password_hash, updated_at = excluded.updated_at`,
      [email, await hashPassword(password)],
    );
    return true;
  }

  /**
   * A new account with a password and no page yet; Dosinex offers to make the page on the first visit there. An email
   * that is already known is refused, never overwritten, and of two sign-ups at once only the first one counts.
   */
  async create(email: string, password: string): Promise<boolean> {
    if (email.endsWith(DEMO_DOMAIN)) return false;
    const hash = await hashPassword(password);
    const rows = await this.db.query(
      `insert into credentials (email, password_hash, updated_at)
         select $1::text, $2, now()
          where not exists (select 1 from users where email = $1::text)
            and not exists (select 1 from recruiters where email = $1::text)
       on conflict do nothing returning email`,
      [email, hash],
    );
    return rows.length > 0;
  }

  /** Whether this is a real person's account. Demo ones are never emailed. */
  async known(email: string): Promise<boolean> {
    if (email.endsWith(DEMO_DOMAIN)) return false;
    const rows = await this.db.query(
      `select 1 from credentials where email = $1 union all select 1 from users where email = $1
       union all select 1 from recruiters where email = $1 limit 1`,
      [email],
    );
    return rows.length > 0;
  }

  private async nameOf(email: string): Promise<string> {
    const [row] = await this.db.query<{ name: string }>(
      "select name from users where email = $1 union all select name from recruiters where email = $1 limit 1",
      [email],
    );
    return row?.name ?? "";
  }
}
