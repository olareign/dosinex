import { PRODUCTS, ProductId } from "@dosinex/shared/billing";
import { iso, type Db } from "@dosinex/shared";

/*
 * Paystack checkouts. Settling is one statement: the payment row moves from pending to paid and the account's paid-up
 * date moves forward together, and only if the row was still pending. So a webhook and the return page arriving at
 * the same time, or Paystack sending the same event twice, can only ever add the days once.
 */

export type PaymentStatus = "pending" | "paid" | "failed" | "review";

export type PaymentRecord = {
  reference: string;
  email: string;
  product: ProductId;
  amountKobo: number;
  /** What referral rewards took off, and how many this checkout is holding. */
  discountKobo: number;
  rewardCount: number;
  currency: string;
  status: PaymentStatus;
  createdAt: string;
  settledAt?: string;
  /** Its place in the receipt series. Only paid ones have it. */
  receiptNo?: number;
};

type Row = {
  reference: string;
  email: string;
  product: string;
  amount_kobo: number;
  discount_kobo: number;
  reward_count: number;
  currency: string;
  status: PaymentStatus;
  created_at: unknown;
  settled_at: unknown;
  receipt_no: number | null;
};

const COLUMNS =
  "reference, email, product, amount_kobo, discount_kobo, reward_count, currency, status, created_at, settled_at, receipt_no";

const toRecord = (r: Row): PaymentRecord => ({
  reference: r.reference,
  email: r.email,
  product: ProductId.parse(r.product),
  amountKobo: r.amount_kobo,
  discountKobo: r.discount_kobo,
  rewardCount: r.reward_count,
  currency: r.currency,
  status: r.status,
  createdAt: iso(r.created_at),
  ...(r.settled_at ? { settledAt: iso(r.settled_at) } : {}),
  ...(r.receipt_no ? { receiptNo: r.receipt_no } : {}),
});

export interface PaymentStore {
  create(p: {
    reference: string;
    email: string;
    product: ProductId;
    amountKobo: number;
    discountKobo?: number;
    /** Rewards this checkout spends. A newer checkout may take them over; settling then refuses the older one. */
    rewards?: readonly string[];
    now: Date;
  }): Promise<PaymentRecord>;
  get(reference: string): Promise<PaymentRecord | null>;
  listFor(email: string, limit?: number): Promise<PaymentRecord[]>;
  /** Every payment that went through, oldest first: what the person's plan is worked out from. */
  paidFor(email: string): Promise<PaymentRecord[]>;
  /** Pending -> paid, adding the product's days to the account. Null if not pending, or if its rewards were spent elsewhere. */
  settle(args: { reference: string; providerId: string; now: Date }): Promise<string | null>;
  /** Pending -> failed or review. False when it was no longer pending. */
  close(reference: string, status: "failed" | "review", now: Date): Promise<boolean>;
}

export function paymentStore(db: () => Db): PaymentStore {
  return {
    async create({ reference, email, product, amountKobo, discountKobo = 0, rewards = [], now }) {
      await db().batch([
        {
          text: `insert into payments (reference, email, product, amount_kobo, discount_kobo, reward_count, currency, status, created_at)
                 values ($1, $2, $3, $4, $5, $6, 'NGN', 'pending', $7)`,
          params: [
            reference,
            email.toLowerCase(),
            product,
            amountKobo,
            discountKobo,
            rewards.length,
            now.toISOString(),
          ],
        },
        ...rewards.map((id) => ({
          text: "update referral_rewards set payment_ref = $1 where id = $2::uuid and referrer_email = $3 and status = 'open'",
          params: [reference, id, email.toLowerCase()],
        })),
      ]);
      return (await this.get(reference))!;
    },
    async get(reference) {
      const rows = await db().query<Row>(`select ${COLUMNS} from payments where reference = $1`, [reference]);
      return rows[0] ? toRecord(rows[0]) : null;
    },
    async listFor(email, limit = 20) {
      const rows = await db().query<Row>(
        `select ${COLUMNS} from payments where email = $1 order by created_at desc limit $2`,
        [email.toLowerCase(), limit],
      );
      return rows.map(toRecord);
    },
    async paidFor(email) {
      const rows = await db().query<Row>(
        `select ${COLUMNS} from payments where email = $1 and status = 'paid' order by settled_at, reference`,
        [email.toLowerCase()],
      );
      return rows.map(toRecord);
    },
    async settle({ reference, providerId, now }) {
      const existing = await this.get(reference);
      if (!existing || existing.status !== "pending") return null;
      const product = PRODUCTS[existing.product];
      // Days are added to time still left (greatest of now and the current end), in the same statement as the claim.
      const target =
        product.audience === "talent"
          ? { table: "users", column: "pro_until" }
          : { table: "recruiters", column: "paid_until" };
      const rows = await db().query<{ until: unknown }>(
        // `open` locks the row, so of two callers only one goes on, and only that one takes the next receipt number.
        `with open as (
           select reference from payments
           where reference = $1 and status = 'pending'
             and reward_count = (select count(*) from referral_rewards where payment_ref = $1 and status = 'open')
           for update
         ), numbered as (
           insert into receipt_counter as c (id, last_no)
             select 1, (select coalesce(max(receipt_no), 0) + 1 from payments) from open
             on conflict (id) do update set last_no = c.last_no + 1
           returning last_no
         ), claimed as (
           update payments set status = 'paid', settled_at = $2, provider_id = $3, receipt_no = numbered.last_no
           from numbered where reference = $1 and status = 'pending'
           returning email
         ), spent as (
           update referral_rewards set status = 'used', settled_at = $2
           where payment_ref = $1 and status = 'open' and exists (select 1 from claimed)
         )
         update ${target.table} t
           set ${target.column} = greatest(coalesce(t.${target.column}, $2::timestamptz), $2::timestamptz) + ($4 * interval '1 day')
           from claimed where t.email = claimed.email
           returning t.${target.column} as until`,
        [reference, now.toISOString(), providerId, product.days],
      );
      return rows[0] ? iso(rows[0].until) : null;
    },
    async close(reference, status, now) {
      const rows = await db().query(
        "update payments set status = $2, settled_at = $3 where reference = $1 and status = 'pending' returning reference",
        [reference, status, now.toISOString()],
      );
      return rows.length > 0;
    },
  };
}
