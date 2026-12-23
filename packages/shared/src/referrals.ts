import { z } from "zod";
import { isUniqueViolation, type Db } from "./db.js";
import { PRICE_MIN_KOBO, readSettings } from "./platform-settings.js";

/*
 * Referrals: who referred whom, when that counts, what it earns, and how a reward comes off a payment. The rules are
 * the Owner's (platform settings). Used by the web app and the API, so both always agree.
 */

export const ReferralCode = z
  .string()
  .trim()
  .toLowerCase()
  .min(4, "Use at least 4 characters.")
  .max(20, "Use at most 20 characters.")
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, "Use letters, numbers and hyphens only.");

export type SetCodeResult = "saved" | "taken" | "in_use";

/** Chooses or changes someone's own code. It is fixed once anybody has joined with it. */
export async function setReferralCode(db: Db, email: string, code: string, now: Date): Promise<SetCodeResult> {
  try {
    const rows = await db.query(
      `insert into referral_codes (email, code, created_at) values ($1, $2, $3)
       on conflict (email) do update set code = excluded.code
         where referral_codes.code = excluded.code
            or not exists (select 1 from referrals r where r.referrer_email = excluded.email)
       returning code`,
      [email.toLowerCase(), code, now.toISOString()],
    );
    return rows.length ? "saved" : "in_use";
  } catch (err) {
    if (isUniqueViolation(err, "referral_codes_code_key")) return "taken";
    throw err;
  }
}

/** The account behind a code someone else may use. Demo accounts and suspended pages cannot refer anyone. */
export async function findReferrer(db: Db, code: string): Promise<{ email: string; name: string } | null> {
  const [row] = await db.query<{ email: string; name: string }>(
    `select u.email, u.name from referral_codes c join users u on u.email = c.email
     join sites s on s.slug = u.slug
     where c.code = $1 and not u.is_demo and s.draft #>> '{settings,status}' is distinct from 'suspended'`,
    [code],
  );
  return row ?? null;
}

export type ClaimResult = "claimed" | "off" | "unknown_code" | "own_code" | "circular" | "already";

/** Records who referred this person. One referrer each, never themselves, and never someone they referred. */
export async function claimReferral(db: Db, email: string, code: string, now: Date): Promise<ClaimResult> {
  const me = email.toLowerCase();
  const { settings } = await readSettings(db);
  if (!settings.referrals.enabled) return "off";
  const referrer = await findReferrer(db, code);
  if (!referrer) return "unknown_code";
  if (referrer.email === me) return "own_code";
  const [back] = await db.query("select 1 from referrals where referrer_email = $1 and referred_email = $2", [
    me,
    referrer.email,
  ]);
  if (back) return "circular";
  const rows = await db.query(
    `insert into referrals (referrer_email, referred_email, code, counts_on, created_at)
     select $1, $2, $3, $4, $5::timestamptz where exists (select 1 from users where email = $2 and not is_demo)
     on conflict (referred_email) do nothing returning id`,
    [referrer.email, me, code, settings.referrals.countsOn, now.toISOString()],
  );
  if (!rows.length) return "already";
  await countReferral(db, me, now);
  return "claimed";
}

/**
 * Counts this person's referral if its moment has come, and gives the referrer their reward. Safe to call any number
 * of times, from anywhere, at once: the row is claimed and rewarded in one statement, one referrer at a time.
 */
export async function countReferral(db: Db, referredEmail: string, now: Date): Promise<void> {
  const { settings } = await readSettings(db);
  const r = settings.referrals;
  if (!r.enabled) return;
  const [ref] = await db.query<{ id: string; referrer_email: string; paid: number | null }>(
    `select r.id, r.referrer_email, p.amount_kobo as paid from referrals r
     left join lateral (
       select amount_kobo from payments
       where email = r.referred_email and status = 'paid' and created_at >= r.created_at order by settled_at limit 1
     ) p on true
     where r.referred_email = $1 and r.counted_at is null and (r.counts_on = 'signup' or p.amount_kobo is not null)`,
    [referredEmail.toLowerCase()],
  );
  if (!ref) return;

  // A share of a payment needs a payment. Someone counted at sign-up has made none, so it stays uncounted until then.
  if (r.reward === "percent" && ref.paid === null) return;
  const kind = r.reward === "discount" ? "discount" : r.reward === "free_days" ? "days" : r.payout;
  const amount =
    r.reward === "fixed" ? r.fixedKobo : r.reward === "percent" ? Math.floor((ref.paid! * r.percent) / 100) : null;

  await db.batch([
    { text: "select pg_advisory_xact_lock(hashtext($1))", params: [`referral:${ref.referrer_email}`] },
    {
      // For free days, only referrals that earned nothing yet count towards the next set.
      text: `with counted as (
          update referrals set counted_at = $2::timestamptz where id = $1::uuid and counted_at is null returning referrer_email
        ), waiting as (
          select count(*)::int + 1 as n from referrals r
          where r.referrer_email = $3 and r.counted_at is not null
            and not exists (select 1 from referral_rewards w where w.referral_id = r.id)
            and r.counted_at > coalesce(
              (select max(created_at) from referral_rewards where referrer_email = $3 and kind = 'days'), '-infinity')
        ), rewarded as (
          insert into referral_rewards (referral_id, referrer_email, kind, amount_kobo, percent, days, status, created_at, settled_at)
          select $1::uuid, c.referrer_email, $4::text,
                 $5::int, case when $4::text = 'discount' then $6::int end, case when $4::text = 'days' then $7::int end,
                 case when $4::text = 'days' then 'given' else 'open' end, $2::timestamptz,
                 case when $4::text = 'days' then $2::timestamptz end
          from counted c, waiting where $4::text <> 'days' or waiting.n >= $8::int
          returning referrer_email, days
        )
        update users u set pro_until = greatest(coalesce(u.pro_until, $2::timestamptz), $2::timestamptz) + (w.days * interval '1 day')
        from rewarded w where w.days is not null and u.email = w.referrer_email`,
      params: [
        ref.id,
        now.toISOString(),
        ref.referrer_email,
        kind,
        amount,
        r.discountPercent,
        r.freeDays,
        r.everyReferrals,
      ],
    },
  ]);
}

/** Catches up on referrals whose moment came but whose count was missed: a crash, or while referrals were off. */
export async function countDue(db: Db, now: Date, referrer?: string): Promise<void> {
  const rows = await db.query<{ email: string }>(
    `select r.referred_email as email from referrals r
     where r.counted_at is null and r.referred_email is not null and ($1::text is null or r.referrer_email = $1)
       and (r.counts_on = 'signup' or exists (
         select 1 from payments p where p.email = r.referred_email and p.status = 'paid' and p.created_at >= r.created_at))
     order by r.created_at limit 100`,
    [referrer?.toLowerCase() ?? null],
  );
  for (const { email } of rows) await countReferral(db, email, now);
}

export type OpenReward = { id: string; kind: "credit" | "discount"; amountKobo: number; percent: number };

/** Rewards that can still come off a payment, oldest first. */
export async function spendableRewards(db: Db, email: string): Promise<OpenReward[]> {
  const rows = await db.query<{
    id: string;
    kind: "credit" | "discount";
    amount_kobo: number | null;
    percent: number | null;
  }>(
    `select id, kind, amount_kobo, percent from referral_rewards
     where referrer_email = $1 and status = 'open' and kind in ('credit', 'discount') order by created_at, id`,
    [email.toLowerCase()],
  );
  return rows.map((r) => ({ id: r.id, kind: r.kind, amountKobo: r.amount_kobo ?? 0, percent: r.percent ?? 0 }));
}

/**
 * What someone pays after their rewards: the best single discount first, then whole credits while they fit. Paystack
 * needs something to charge, so at least the smallest price always remains; a credit that does not fit is kept.
 */
export function applyRewards(priceKobo: number, rewards: readonly OpenReward[]) {
  const used: string[] = [];
  let pay = priceKobo;
  const best = rewards.filter((r) => r.kind === "discount").sort((a, b) => b.percent - a.percent)[0];
  if (best) {
    const next = Math.max(PRICE_MIN_KOBO, pay - Math.floor((pay * best.percent) / 100));
    if (next < pay) {
      pay = next;
      used.push(best.id);
    }
  }
  for (const c of rewards)
    if (c.kind === "credit" && pay - c.amountKobo >= PRICE_MIN_KOBO) {
      pay -= c.amountKobo;
      used.push(c.id);
    }
  return { payKobo: pay, offKobo: priceKobo - pay, used };
}
