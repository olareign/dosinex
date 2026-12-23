import "server-only";
import { iso, type Db } from "@dosinex/shared";
import { DEMO_EMAIL_LIKE } from "../../content/demo-filter";
import type { SettingsActor } from "./settings";

export type MyReferrals = {
  code: string | null;
  codeFixed: boolean;
  people: { name: string; joinedAt: string; counted: boolean }[];
  joined: number;
  counted: number;
  cashOpenKobo: number;
  cashPaidKobo: number;
  creditKobo: number;
  discounts: number[];
  daysGiven: number;
};

export type ReferrerRow = {
  email: string;
  name: string;
  slug: string | null;
  code: string | null;
  joined: number;
  counted: number;
  owedKobo: number;
  paidKobo: number;
  /** Credits, discounts and free days given: nothing for an admin to send. */
  otherRewards: number;
};

const like = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

export function referralStore(db: () => Db) {
  return {
    async mine(email: string): Promise<MyReferrals> {
      const e = email.toLowerCase();
      const [codes, people, totals, rewards] = await Promise.all([
        db().query<{ code: string }>("select code from referral_codes where email = $1", [e]),
        db().query<{ name: string | null; created_at: unknown; counted: boolean }>(
          `select u.name, r.created_at, r.counted_at is not null as counted
           from referrals r left join users u on u.email = r.referred_email
           where r.referrer_email = $1 order by r.created_at desc limit 50`,
          [e],
        ),
        db().query<{ joined: number; counted: number }>(
          "select count(*)::int as joined, count(counted_at)::int as counted from referrals where referrer_email = $1",
          [e],
        ),
        db().query<{ kind: string; status: string; kobo: string; days: number; percents: number[] }>(
          `select kind, status, coalesce(sum(amount_kobo), 0) as kobo, coalesce(sum(days), 0)::int as days,
                  coalesce(array_agg(percent) filter (where percent is not null), '{}') as percents
           from referral_rewards where referrer_email = $1 group by kind, status`,
          [e],
        ),
      ]);
      const sum = (kind: string, status: string) =>
        Number(rewards.find((r) => r.kind === kind && r.status === status)?.kobo ?? 0);
      return {
        code: codes[0]?.code ?? null,
        codeFixed: totals[0]!.joined > 0,
        people: people.map((p) => ({
          name: p.name ?? "Deleted account",
          joinedAt: iso(p.created_at),
          counted: p.counted,
        })),
        joined: totals[0]!.joined,
        counted: totals[0]!.counted,
        cashOpenKobo: sum("cash", "open"),
        cashPaidKobo: sum("cash", "paid"),
        creditKobo: sum("credit", "open"),
        discounts: rewards.find((r) => r.kind === "discount" && r.status === "open")?.percents ?? [],
        daysGiven: rewards.find((r) => r.kind === "days")?.days ?? 0,
      };
    },

    /** Whether this person has said who referred them. */
    async hasReferrer(email: string): Promise<boolean> {
      return (await db().query("select 1 from referrals where referred_email = $1", [email.toLowerCase()])).length > 0;
    },

    async referrers(args: { q: string; owedOnly: boolean; page: number; pageSize: number }) {
      const rows = await db().query<
        Omit<ReferrerRow, "owedKobo" | "paidKobo"> & { owed: string; paid: string; total: number }
      >(
        `with people as (
           select r.referrer_email as email, count(*)::int as joined, count(r.counted_at)::int as counted
           from referrals r where r.referrer_email not like $6 group by 1
         ), money as (
           select referrer_email as email,
                  coalesce(sum(amount_kobo) filter (where kind = 'cash' and status = 'open'), 0) as owed,
                  coalesce(sum(amount_kobo) filter (where kind = 'cash' and status = 'paid'), 0) as paid,
                  (count(*) filter (where kind <> 'cash'))::int as other
           from referral_rewards group by 1
         )
         select p.email, coalesce(u.name, 'Deleted account') as name, u.slug, c.code, p.joined, p.counted,
                coalesce(m.owed, 0) as owed, coalesce(m.paid, 0) as paid, coalesce(m.other, 0) as "otherRewards",
                (count(*) over ())::int as total
         from people p left join users u on u.email = p.email left join referral_codes c on c.email = p.email
           left join money m on m.email = p.email
         where ($1 = '' or u.name ilike $2 or c.code ilike $2) and (not $3::boolean or coalesce(m.owed, 0) > 0)
         order by coalesce(m.owed, 0) desc, p.joined desc, p.email limit $4 offset $5`,
        [args.q, like(args.q), args.owedOnly, args.pageSize, (args.page - 1) * args.pageSize, DEMO_EMAIL_LIKE],
      );
      return {
        total: rows[0]?.total ?? 0,
        rows: rows.map((r): ReferrerRow => ({
          email: r.email,
          name: r.name,
          slug: r.slug,
          code: r.code,
          joined: r.joined,
          counted: r.counted,
          owedKobo: Number(r.owed),
          paidKobo: Number(r.paid),
          otherRewards: r.otherRewards,
        })),
      };
    },

    async totals() {
      const [r] = await db().query<{ joined: number; counted: number; owed: string; paid: string }>(
        `select (select count(*) from referrals where referrer_email not like $1)::int as joined,
           (select count(counted_at) from referrals where referrer_email not like $1)::int as counted,
           (select coalesce(sum(amount_kobo), 0) from referral_rewards where kind = 'cash' and status = 'open' and referrer_email not like $1) as owed,
           (select coalesce(sum(amount_kobo), 0) from referral_rewards where kind = 'cash' and status = 'paid' and referrer_email not like $1) as paid`,
        [DEMO_EMAIL_LIKE],
      );
      return { joined: r!.joined, counted: r!.counted, owedKobo: Number(r!.owed), paidKobo: Number(r!.paid) };
    },

    /**
     * Marks everything owed to one person as paid, only if it is still exactly what the admin saw. One statement with
     * its history, so pressing twice, or two admins at once, records one payment.
     */
    async markPaid(
      email: string,
      expectedKobo: number,
      actor: SettingsActor,
      detail: string,
      now: Date,
    ): Promise<boolean> {
      const rows = await db().query(
        `with due as (
           select id, amount_kobo from referral_rewards
           where referrer_email = $1 and kind = 'cash' and status = 'open' for update
         ), paid as (
           update referral_rewards set status = 'paid', settled_at = $3::timestamptz
           where id in (select id from due) and status = 'open' and (select sum(amount_kobo) from due) = $2::bigint
           returning id
         )
         insert into admin_history (at, admin_id, admin_name, admin_email, action, detail, target)
         select $3::timestamptz, $4::uuid, $5, $6, 'referral_paid', $7, $1 where exists (select 1 from paid)
         returning 1`,
        [email.toLowerCase(), expectedKobo, now.toISOString(), actor.id, actor.name, actor.email, detail],
      );
      return rows.length === 1;
    },
  };
}
