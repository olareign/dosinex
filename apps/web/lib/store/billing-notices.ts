import "server-only";
import { iso, type Db } from "@dosinex/shared";
import type { Audience, ProductId } from "@/content/billing";
import { DEMO_EMAIL_LIKE } from "../../content/demo-filter";

/*
 * Who is due an email about a plan. Finding and claiming is one statement, so two runs at once never both get the same
 * person. Demo accounts are never found.
 */

const DAY = 86_400_000;
/** The first reminder goes about three days before the end, the second on the last day. */
const SOON_DAYS = 3;
const LAST_DAYS = 1;
/** Older payments are left alone, so switching this on does not announce history. */
const PAID_DAYS = 2;

type Claim = { ref: string; to: string };
export type PlanEnding = Claim & {
  kind: "plan_ending";
  name: string;
  audience: Audience;
  trial: boolean;
  until: string;
};
export type PaidNotice = Claim & {
  kind: "paid";
  payer: string;
  product: ProductId;
  amountKobo: number;
  paidAt: string;
};

export function billingNoticeStore(db: () => Db) {
  return {
    async claimEnding(now: Date): Promise<PlanEnding[]> {
      const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
      const rows = await db().query<{
        ref: string;
        email: string;
        name: string;
        audience: Audience;
        trial: boolean;
        until: unknown;
      }>(
        `with plans as (
           select email, name, 'talent' as audience, false as trial, pro_until as until
             from users where not is_demo and plan <> 'pro' and pro_until is not null
           union all
           select email, name, 'recruiter', paid_until is null or paid_until < trial_until,
                  greatest(trial_until, coalesce(paid_until, trial_until))
             from recruiters where not is_demo and suspended_at is null
         ), due as (
           select *, audience || ':' || extract(epoch from until)::bigint
                     || case when until <= $3::timestamptz then ':last' else ':soon' end as ref
             from plans where until > $1::timestamptz and until <= $2::timestamptz
         ), claimed as (
           insert into billing_notices (kind, ref, email, claimed_at)
             select 'plan_ending', ref, email, $1::timestamptz from due
             on conflict do nothing returning ref, email
         )
         select due.* from due join claimed using (ref, email) order by due.until`,
        [now.toISOString(), at(SOON_DAYS), at(LAST_DAYS)],
      );
      return rows.map((r) => ({
        kind: "plan_ending",
        ref: r.ref,
        to: r.email,
        name: r.name,
        audience: r.audience,
        trial: r.trial,
        until: iso(r.until),
      }));
    },
    /** One for each payment and each active Owner. */
    async claimPaid(now: Date): Promise<PaidNotice[]> {
      const rows = await db().query<{
        ref: string;
        email: string;
        payer: string;
        product: ProductId;
        amount_kobo: number;
        settled_at: unknown;
      }>(
        `with claimed as (
           insert into billing_notices (kind, ref, email, claimed_at)
             select 'paid', p.reference, a.email, $1::timestamptz
               from payments p cross join admins a
              where p.status = 'paid' and p.settled_at > $2::timestamptz and p.email not like $3
                and a.role = 'owner' and a.status = 'active'
             on conflict do nothing returning ref, email
         )
         select c.ref, c.email, coalesce(u.name, r.name, 'Someone') as payer, p.product, p.amount_kobo, p.settled_at
           from claimed c join payments p on p.reference = c.ref
           left join users u on u.email = p.email left join recruiters r on r.email = p.email
          order by p.settled_at`,
        [now.toISOString(), new Date(now.getTime() - PAID_DAYS * DAY).toISOString(), DEMO_EMAIL_LIKE],
      );
      return rows.map((r) => ({
        kind: "paid",
        ref: r.ref,
        to: r.email,
        payer: r.payer,
        product: r.product,
        amountKobo: r.amount_kobo,
        paidAt: iso(r.settled_at),
      }));
    },
    /** The email service refused it, so nothing was sent: the next run may try again. */
    async release({ kind, ref, to }: Claim & { kind: "paid" | "plan_ending" }): Promise<void> {
      await db().query("delete from billing_notices where kind = $1 and ref = $2 and email = $3", [kind, ref, to]);
    },
  };
}
