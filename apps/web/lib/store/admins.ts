import type { AdminRole } from "@dosinex/shared";
import { isUniqueViolation, iso, type Db } from "../db/types";

/*
 * Admin accounts in Postgres. The database is reached over HTTP, one statement at a time, so anything that must happen
 * together, or that two requests could race on, is written as ONE statement: it checks, changes and records at once.
 */

export type AdminStatus = "invited" | "active" | "disabled";

export type AdminRecord = {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  status: AdminStatus;
  hasPassword: boolean;
  twoStep: boolean;
  invitedBy: string;
  createdAt: string;
  activatedAt?: string;
  lastSignInAt?: string;
  /** For someone who has not finished setting up: when their newest unused invitation stops working. */
  inviteExpiresAt?: string;
};

/** What sign-in needs and nothing else ever sees. */
export type AdminSecrets = { passwordHash: string | null; totpSecret: string | null };

export type Actor = { id: string; name: string; email: string };
export type HistoryEntry = {
  id: number;
  at: string;
  adminName: string;
  adminEmail: string;
  action: string;
  detail: string;
  target: string;
};
export type NewHistory = { action: string; detail: string; target?: string };
export type HistoryQuery = { q?: string; page: number; pageSize: number };

export type Challenge = {
  admin: AdminRecord & AdminSecrets;
  purpose: "code" | "setup";
  /** The authenticator secret being set up (encrypted). */
  pendingSecret: string | null;
};

type AdminRow = {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  status: AdminStatus;
  password_hash: string | null;
  totp_secret: string | null;
  invited_by: string;
  created_at: unknown;
  activated_at: unknown;
  last_sign_in_at: unknown;
  invite_expires_at?: unknown;
};

const COLUMNS =
  "a.id, a.email, a.name, a.role, a.status, a.password_hash, a.totp_secret, a.invited_by, a.created_at, a.activated_at, a.last_sign_in_at";

const toRecord = (r: AdminRow): AdminRecord => ({
  id: r.id,
  email: r.email,
  name: r.name,
  role: r.role,
  status: r.status,
  hasPassword: r.password_hash !== null,
  twoStep: r.totp_secret !== null,
  invitedBy: r.invited_by,
  createdAt: iso(r.created_at),
  ...(r.activated_at ? { activatedAt: iso(r.activated_at) } : {}),
  ...(r.last_sign_in_at ? { lastSignInAt: iso(r.last_sign_in_at) } : {}),
  ...(r.invite_expires_at ? { inviteExpiresAt: iso(r.invite_expires_at) } : {}),
});
const withSecrets = (r: AdminRow): AdminRecord & AdminSecrets => ({
  ...toRecord(r),
  passwordHash: r.password_hash,
  totpSecret: r.totp_secret,
});

export const MAX_TRIES = 5;
export const PAUSE_MINUTES = 15;

const LOG = "insert into admin_history (at, admin_id, admin_name, admin_email, action, detail, target)";

export type ChangeResult = "ok" | "not_found" | "last_owner";

export function adminAccountStore(db: () => Db) {
  /**
   * Runs an update to one admin and its history entry as one statement. When the change would take the last active
   * Owner away it does nothing: every active Owner row is locked first, so two Owners cannot remove each other at once.
   */
  async function change(
    id: string,
    set: string,
    params: readonly unknown[],
    opts: { when?: string; losesOwner: string; endSessions: boolean; dropCodes?: boolean },
    actor: Actor,
    log: NewHistory,
    now: Date,
  ): Promise<ChangeResult> {
    const base = params.length;
    const p = (n: number) => `$${base + n}`;
    const rows = await db().query<{ changed: boolean; found: boolean }>(
      `with owners as materialized (
         select id from admins where role = 'owner' and status = 'active' order by id for update
       ), target as (
         select a.id from admins a where a.id = ${p(1)}::uuid ${opts.when ? `and (${opts.when})` : ""}
       ), changed as (
         update admins a set ${set} from target t
         where a.id = t.id
           and (not (${opts.losesOwner}) or not exists (select 1 from owners o where o.id = a.id)
                or (select count(*) from owners) > 1)
         returning a.id
       ), ended as (
         update admin_sessions s set ended_at = ${p(2)}::timestamptz from changed c
         where ${opts.endSessions} and s.admin_id = c.id and s.ended_at is null returning 1
       ), forgotten as (
         update admin_devices d set ended_at = ${p(2)}::timestamptz from changed c
         where ${opts.endSessions} and d.admin_id = c.id and d.ended_at is null returning 1
       ), dropped as (
         update admin_challenges h set used_at = ${p(2)}::timestamptz from changed c
         where ${opts.endSessions} and h.admin_id = c.id and h.used_at is null returning 1
       ), codes as (
         delete from admin_backup_codes b using changed c where ${opts.dropCodes ?? false} and b.admin_id = c.id returning 1
       ), logged as (
         ${LOG} select ${p(2)}::timestamptz, ${p(3)}::uuid, ${p(4)}, ${p(5)}, ${p(6)}, ${p(7)}, ${p(8)} from changed returning 1
       )
       select exists (select 1 from changed) as changed, exists (select 1 from target) as found`,
      [...params, id, now.toISOString(), actor.id, actor.name, actor.email, log.action, log.detail, log.target ?? ""],
    );
    if (rows[0]?.changed) return "ok";
    return rows[0]?.found ? "last_owner" : "not_found";
  }

  const store = {
    // ── People ────────────────────────────────────────────────────────────

    async byEmail(email: string): Promise<(AdminRecord & AdminSecrets) | null> {
      const rows = await db().query<AdminRow>(`select ${COLUMNS} from admins a where a.email = $1`, [
        email.trim().toLowerCase(),
      ]);
      return rows[0] ? withSecrets(rows[0]) : null;
    },
    async get(id: string): Promise<(AdminRecord & AdminSecrets) | null> {
      const rows = await db().query<AdminRow>(`select ${COLUMNS} from admins a where a.id = $1::uuid`, [id]);
      return rows[0] ? withSecrets(rows[0]) : null;
    },
    /** Everyone, Owners first and then oldest first. */
    async list(): Promise<AdminRecord[]> {
      const rows = await db().query<AdminRow>(
        `select ${COLUMNS},
                (select max(l.expires_at) from admin_links l
                  where l.admin_id = a.id and l.kind = 'invite' and l.used_at is null) as invite_expires_at
         from admins a
         order by (a.role = 'owner') desc, a.created_at, a.id`,
      );
      return rows.map(toRecord);
    },

    // ── Invitations and links ─────────────────────────────────────────────

    /** Adds someone with their invitation link and the history entry. False when the email already has an admin account. */
    async invite(
      a: { id: string; email: string; name: string; role: AdminRole },
      link: { tokenHash: string; expiresAt: Date },
      actor: Actor | null,
      now: Date,
    ): Promise<boolean> {
      const at = now.toISOString();
      const by = actor ?? { id: a.id, name: "Setup script", email: a.email };
      try {
        await db().batch([
          {
            text: "insert into admins (id, email, name, role, invited_by, created_at) values ($1, $2, $3, $4, $5, $6)",
            params: [a.id, a.email, a.name, a.role, by.name, at],
          },
          {
            text: "insert into admin_links (token_hash, admin_id, kind, created_at, expires_at) values ($1, $2, 'invite', $3, $4)",
            params: [link.tokenHash, a.id, at, link.expiresAt.toISOString()],
          },
          {
            text: `${LOG} values ($1, $2, $3, $4, 'invite', $5, $6)`,
            params: [at, by.id, by.name, by.email, `Invited ${a.name} as ${a.role}`, a.email],
          },
        ]);
        return true;
      } catch (err) {
        if (isUniqueViolation(err, "admins_email_key")) return false;
        throw err;
      }
    },
    /** A new link of one kind; earlier unused links of that kind stop working. */
    async addLink(
      adminId: string,
      kind: "invite" | "reset",
      link: { tokenHash: string; expiresAt: Date },
      now: Date,
      log?: { actor: Actor; entry: NewHistory },
    ): Promise<void> {
      const at = now.toISOString();
      await db().batch([
        {
          text: "update admin_links set used_at = $3 where admin_id = $1 and kind = $2 and used_at is null",
          params: [adminId, kind, at],
        },
        {
          text: "insert into admin_links (token_hash, admin_id, kind, created_at, expires_at) values ($1, $2, $3, $4, $5)",
          params: [link.tokenHash, adminId, kind, at, link.expiresAt.toISOString()],
        },
        ...(log
          ? [
              {
                text: `${LOG} values ($1, $2, $3, $4, $5, $6, $7)`,
                params: [
                  at,
                  log.actor.id,
                  log.actor.name,
                  log.actor.email,
                  log.entry.action,
                  log.entry.detail,
                  log.entry.target ?? "",
                ],
              },
            ]
          : []),
      ]);
    },
    /** Who a working link belongs to, without using it (opening the page must not spend it: mail scanners open links). */
    async peekLink(tokenHash: string, kind: "invite" | "reset", now: Date): Promise<AdminRecord | null> {
      const rows = await db().query<AdminRow>(
        `select ${COLUMNS} from admin_links l join admins a on a.id = l.admin_id
         where l.token_hash = $1 and l.kind = $2 and l.used_at is null and l.expires_at > $3::timestamptz
           and a.status <> 'disabled'`,
        [tokenHash, kind, now.toISOString()],
      );
      return rows[0] ? toRecord(rows[0]) : null;
    },
    /**
     * Uses a link to set a password. Every session, remembered browser, half-finished sign-in and other link of that admin ends with it.
     * Null when the link was already used, has expired, or the account is disabled.
     */
    async redeemLink(
      tokenHash: string,
      kind: "invite" | "reset",
      passwordHash: string,
      now: Date,
    ): Promise<AdminRecord | null> {
      const rows = await db().query<AdminRow>(
        `with used as (
           update admin_links l set used_at = $4::timestamptz
           where l.token_hash = $1 and l.kind = $2 and l.used_at is null and l.expires_at > $4::timestamptz
             and exists (select 1 from admins a where a.id = l.admin_id and a.status <> 'disabled')
           returning l.admin_id
         ), others as (
           update admin_links l set used_at = $4::timestamptz from used u
           where l.admin_id = u.admin_id and l.used_at is null and l.token_hash <> $1 returning 1
         ), ended as (
           update admin_sessions s set ended_at = $4::timestamptz from used u
           where s.admin_id = u.admin_id and s.ended_at is null returning 1
         ), forgotten as (
           update admin_devices d set ended_at = $4::timestamptz from used u
           where d.admin_id = u.admin_id and d.ended_at is null returning 1
         ), dropped as (
           update admin_challenges h set used_at = $4::timestamptz from used u
           where h.admin_id = u.admin_id and h.used_at is null returning 1
         ), changed as (
           update admins a set password_hash = $3 from used u where a.id = u.admin_id returning ${COLUMNS}
         ), logged as (
           ${LOG} select $4::timestamptz, c.id, c.name, c.email, 'password',
                  case when $2 = 'invite' then 'Accepted the invitation and chose a password' else 'Reset their password' end, ''
           from changed c returning 1
         )
         select * from changed`,
        [tokenHash, kind, passwordHash, now.toISOString()],
      );
      return rows[0] ? toRecord(rows[0]) : null;
    },

    // ── Tries ─────────────────────────────────────────────────────────────

    /**
     * Counts a try BEFORE it is checked, so many guesses sent at the same moment cannot slip past the limit.
     * Five are allowed; the fifth starts a 15-minute pause, which only a correct answer to that same try lifts.
     */
    async takeTry(email: string, now: Date): Promise<{ allowed: boolean; count: number; pausedUntil?: string }> {
      const rows = await db().query<{ failed: number; locked_until: unknown }>(
        `insert into admin_attempts as t (email, failed, last_at) values ($1, 1, $2::timestamptz)
         on conflict (email) do update set
           failed = case
             when t.locked_until > $2::timestamptz then t.failed + 1
             when t.locked_until is not null or t.last_at < $2::timestamptz - $3::interval then 1
             else t.failed + 1 end,
           locked_until = case
             when t.locked_until > $2::timestamptz then t.locked_until
             when t.locked_until is not null or t.last_at < $2::timestamptz - $3::interval then null
             when t.failed + 1 >= ${MAX_TRIES} then $2::timestamptz + $3::interval
             else null end,
           last_at = $2::timestamptz
         returning failed, locked_until`,
        [email.trim().toLowerCase(), now.toISOString(), `${PAUSE_MINUTES} minutes`],
      );
      const r = rows[0]!;
      return {
        allowed: r.failed <= MAX_TRIES,
        count: r.failed,
        ...(r.locked_until ? { pausedUntil: iso(r.locked_until) } : {}),
      };
    },
    /** Gives one try back: the password was right, but sign-in is not finished until the code is too. */
    async returnTry(email: string): Promise<void> {
      await db().query(
        `update admin_attempts set failed = greatest(failed - 1, 0),
           locked_until = case when failed - 1 < ${MAX_TRIES} then null else locked_until end
         where email = $1`,
        [email.trim().toLowerCase()],
      );
    },
    async clearTries(email: string): Promise<void> {
      await db().query("delete from admin_attempts where email = $1", [email.trim().toLowerCase()]);
    },

    // ── Signing in ────────────────────────────────────────────────────────

    async addChallenge(
      c: { tokenHash: string; adminId: string; purpose: "code" | "setup"; pendingSecret?: string; expiresAt: Date },
      now: Date,
    ): Promise<void> {
      await db().batch([
        // Old rows are only clutter once they stop working.
        {
          text: "delete from admin_challenges where expires_at < $1::timestamptz - interval '1 day'",
          params: [now.toISOString()],
        },
        {
          text: "delete from admin_sessions where expires_at < $1::timestamptz - interval '30 days'",
          params: [now.toISOString()],
        },
        {
          text: "delete from admin_devices where expires_at < $1::timestamptz",
          params: [now.toISOString()],
        },
        {
          text: "delete from admin_attempts where last_at < $1::timestamptz - interval '1 day'",
          params: [now.toISOString()],
        },
        {
          text: `insert into admin_challenges (token_hash, admin_id, purpose, totp_secret, created_at, expires_at)
                 values ($1, $2, $3, $4, $5, $6)`,
          params: [
            c.tokenHash,
            c.adminId,
            c.purpose,
            c.pendingSecret ?? null,
            now.toISOString(),
            c.expiresAt.toISOString(),
          ],
        },
      ]);
    },
    async challenge(tokenHash: string, now: Date): Promise<Challenge | null> {
      const rows = await db().query<AdminRow & { purpose: "code" | "setup"; pending: string | null }>(
        `select ${COLUMNS}, h.purpose, h.totp_secret as pending
         from admin_challenges h join admins a on a.id = h.admin_id
         where h.token_hash = $1 and h.used_at is null and h.expires_at > $2::timestamptz and a.status <> 'disabled'`,
        [tokenHash, now.toISOString()],
      );
      const r = rows[0];
      return r ? { admin: withSecrets(r), purpose: r.purpose, pendingSecret: r.pending } : null;
    },
    /**
     * The last step of signing in: spends the challenge and the code, opens the session and writes history, all or
     * nothing. False when the code (or this challenge) was already used, or the account was disabled meanwhile.
     * A remembered browser (`deviceHash`) stands in for the code, never for the password that made the challenge.
     * `remember` adds this browser to the remembered ones.
     */
    async finishSignIn(
      s: {
        challengeHash: string;
        sessionHash: string;
        expiresAt: Date;
        by: { step: number } | { backupHash: string } | { deviceHash: string };
        remember?: { deviceHash: string; expiresAt: Date };
      },
      now: Date,
    ): Promise<boolean> {
      const { by } = s;
      const withStep = "step" in by;
      const proof = withStep
        ? { sql: "", value: by.step, detail: "Signed in" }
        : "backupHash" in by
          ? {
              sql: `code as (update admin_backup_codes b set used_at = $4::timestamptz from h
                    where b.admin_id = h.admin_id and b.code_hash = $5 and b.used_at is null returning b.admin_id),`,
              value: by.backupHash,
              detail: "Signed in with a backup code",
            }
          : {
              sql: `code as (select d.admin_id from admin_devices d join h on h.admin_id = d.admin_id
                    where d.token_hash = $5 and d.ended_at is null and d.expires_at > $4::timestamptz),`,
              value: by.deviceHash,
              detail: "Signed in on a remembered browser",
            };
      const rows = await db().query(
        `with h as (
           select admin_id from admin_challenges
           where token_hash = $1 and purpose = 'code' and used_at is null and expires_at > $4::timestamptz for update
         ), ${proof.sql}
         a as (
           update admins a set last_sign_in_at = $4::timestamptz ${withStep ? ", totp_last_step = $5::bigint" : ""}
           from ${withStep ? "h" : "code h"}
           where a.id = h.admin_id and a.status = 'active' ${withStep ? "and a.totp_last_step < $5::bigint" : ""}
           returning a.id, a.name, a.email
         ), spent as (
           update admin_challenges set used_at = $4::timestamptz where token_hash = $1 and exists (select 1 from a) returning 1
         ), opened as (
           insert into admin_sessions (token_hash, admin_id, created_at, expires_at)
           select $2, a.id, $4::timestamptz, $3::timestamptz from a returning 1
         ), ${
           s.remember
             ? `remembered as (
           insert into admin_devices (token_hash, admin_id, created_at, expires_at)
           select $6, a.id, $4::timestamptz, $7::timestamptz from a returning 1
         ),`
             : ""
         } logged as (
           ${LOG} select $4::timestamptz, a.id, a.name, a.email, 'sign_in', '${proof.detail}', '' from a returning 1
         )
         select 1 from opened`,
        [
          s.challengeHash,
          s.sessionHash,
          s.expiresAt.toISOString(),
          now.toISOString(),
          proof.value,
          ...(s.remember ? [s.remember.deviceHash, s.remember.expiresAt.toISOString()] : []),
        ],
      );
      return rows.length > 0;
    },
    /** Turns two-step sign-in on with fresh backup codes, makes the account active and signs it in. All or nothing. */
    async finishSetup(
      s: { challengeHash: string; sessionHash: string; expiresAt: Date; step: number; backupHashes: string[] },
      now: Date,
    ): Promise<boolean> {
      const rows = await db().query(
        `with h as (
           select admin_id, totp_secret from admin_challenges
           where token_hash = $1 and purpose = 'setup' and used_at is null and expires_at > $4::timestamptz for update
         ), a as (
           update admins a set totp_secret = h.totp_secret, totp_last_step = $5::bigint, status = 'active',
                  activated_at = coalesce(a.activated_at, $4::timestamptz), last_sign_in_at = $4::timestamptz
           from h where a.id = h.admin_id and a.status <> 'disabled' and a.password_hash is not null and a.totp_secret is null
           returning a.id, a.name, a.email
         ), spent as (
           update admin_challenges c set used_at = $4::timestamptz from a where c.admin_id = a.id and c.used_at is null returning 1
         ), codes as (
           insert into admin_backup_codes (admin_id, code_hash)
           select a.id, x.code_hash from a, jsonb_array_elements_text($6::jsonb) as x(code_hash) returning 1
         ), opened as (
           insert into admin_sessions (token_hash, admin_id, created_at, expires_at)
           select $2, a.id, $4::timestamptz, $3::timestamptz from a returning 1
         ), logged as (
           ${LOG} select $4::timestamptz, a.id, a.name, a.email, 'two_step', 'Turned on two-step sign-in and signed in', '' from a returning 1
         )
         select 1 from opened`,
        [
          s.challengeHash,
          s.sessionHash,
          s.expiresAt.toISOString(),
          now.toISOString(),
          s.step,
          JSON.stringify(s.backupHashes),
        ],
      );
      return rows.length > 0;
    },
    /** Spends an app code for a risky action. False when that code, or a later one, was already used. */
    async spendStep(adminId: string, step: number): Promise<boolean> {
      const rows = await db().query(
        "update admins set totp_last_step = $2::bigint where id = $1::uuid and status = 'active' and totp_last_step < $2::bigint returning id",
        [adminId, step],
      );
      return rows.length > 0;
    },

    // ── Sessions ──────────────────────────────────────────────────────────

    /** The admin behind a session, read fresh on every request: a changed role or a disabled account counts at once. */
    async bySession(tokenHash: string, now: Date): Promise<AdminRecord | null> {
      const rows = await db().query<AdminRow>(
        `select ${COLUMNS} from admin_sessions s join admins a on a.id = s.admin_id
         where s.token_hash = $1 and s.ended_at is null and s.expires_at > $2::timestamptz and a.status = 'active'`,
        [tokenHash, now.toISOString()],
      );
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async endSession(tokenHash: string, now: Date): Promise<void> {
      await db().query(
        "update admin_sessions set ended_at = $2::timestamptz where token_hash = $1 and ended_at is null",
        [tokenHash, now.toISOString()],
      );
    },

    // ── Changes an Owner makes ────────────────────────────────────────────

    setRole: (id: string, role: AdminRole, actor: Actor, log: NewHistory, now: Date) =>
      change(
        id,
        "role = $1",
        [role],
        { when: "a.status <> 'disabled'", losesOwner: "$1 <> 'owner'", endSessions: false },
        actor,
        log,
        now,
      ),
    /** Ends every session at once. A half-finished invitation stops working too. */
    disable: (id: string, actor: Actor, log: NewHistory, now: Date) =>
      change(
        id,
        "status = 'disabled', disabled_at = $1::timestamptz",
        [now.toISOString()],
        { when: "a.status <> 'disabled'", losesOwner: "true", endSessions: true },
        actor,
        log,
        now,
      ),
    /** Back to where they were: active if they had finished setting up, otherwise waiting on a new invitation. */
    enable: (id: string, actor: Actor, log: NewHistory, now: Date) =>
      change(
        id,
        "status = case when a.activated_at is null then 'invited' else 'active' end, disabled_at = null",
        [],
        { when: "a.status = 'disabled'", losesOwner: "false", endSessions: false },
        actor,
        log,
        now,
      ),
    /** For a lost phone: the next sign-in asks them to set up a new one. Their old codes stop working now. */
    resetTwoStep: (id: string, actor: Actor, log: NewHistory, now: Date) =>
      change(
        id,
        "totp_secret = null",
        [],
        {
          when: "a.status = 'active' and a.totp_secret is not null",
          losesOwner: "false",
          endSessions: true,
          dropCodes: true,
        },
        actor,
        log,
        now,
      ),

    // ── History ───────────────────────────────────────────────────────────

    /**
     * Swaps the password hash only if it is still the one that was checked, ends every other session, forgets
     * every remembered browser, voids unused sign-in steps and email links, and writes history, all in one statement.
     */
    async changePassword(
      p: { id: string; from: string; to: string },
      keepSessionHash: string,
      now: Date,
    ): Promise<boolean> {
      const rows = await db().query<{ id: string }>(
        `with changed as (
           update admins a set password_hash = $3 where a.id = $1::uuid and a.password_hash = $2
           returning a.id, a.name, a.email
         ), ended as (
           update admin_sessions s set ended_at = $5::timestamptz from changed c
           where s.admin_id = c.id and s.token_hash <> $4 and s.ended_at is null returning 1
         ), forgotten as (
           update admin_devices d set ended_at = $5::timestamptz from changed c
           where d.admin_id = c.id and d.ended_at is null returning 1
         ), dropped as (
           update admin_challenges h set used_at = $5::timestamptz from changed c
           where h.admin_id = c.id and h.used_at is null returning 1
         ), links as (
           update admin_links l set used_at = $5::timestamptz from changed c
           where l.admin_id = c.id and l.used_at is null returning 1
         ), logged as (
           ${LOG} select $5::timestamptz, c.id, c.name, c.email, 'password', 'Changed their password', ''
           from changed c returning 1
         )
         select id from changed`,
        [p.id, p.from, p.to, keepSessionHash, now.toISOString()],
      );
      return rows.length === 1;
    },

    async record(actor: Actor, entry: NewHistory, now: Date): Promise<void> {
      await db().query(`${LOG} values ($1, $2, $3, $4, $5, $6, $7)`, [
        now.toISOString(),
        actor.id,
        actor.name,
        actor.email,
        entry.action,
        entry.detail,
        entry.target ?? "",
      ]);
    },
    async history({ q, page, pageSize }: HistoryQuery): Promise<{ rows: HistoryEntry[]; total: number }> {
      const where = q ? "where concat_ws(' ', admin_name, admin_email, detail, target) ilike $1" : "";
      const params = q ? [`%${q.replace(/[\\%_]/g, "\\$&")}%`] : [];
      const [rows, count] = await Promise.all([
        db().query<{
          id: unknown;
          at: unknown;
          admin_name: string;
          admin_email: string;
          action: string;
          detail: string;
          target: string;
        }>(
          `select id, at, admin_name, admin_email, action, detail, target from admin_history ${where}
           order by at desc, id desc limit $${params.length + 1} offset $${params.length + 2}`,
          [...params, pageSize, page * pageSize],
        ),
        db().query<{ n: number }>(`select count(*)::int as n from admin_history ${where}`, params),
      ]);
      return {
        rows: rows.map((r) => ({
          id: Number(r.id),
          at: iso(r.at),
          adminName: r.admin_name,
          adminEmail: r.admin_email,
          action: r.action,
          detail: r.detail,
          target: r.target,
        })),
        total: Number(count[0]?.n ?? 0),
      };
    },
  };
  return store;
}

export type AdminAccountStore = ReturnType<typeof adminAccountStore>;
