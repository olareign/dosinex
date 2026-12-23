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
  currency: string;
  status: PaymentStatus;
  createdAt: string;
  settledAt?: string;
};

type Row = {
  reference: string;
  email: string;
  product: string;
  amount_kobo: number;
  currency: string;
  status: PaymentStatus;
  created_at: unknown;
  settled_at: unknown;
};

const COLUMNS = "reference, email, product, amount_kobo, currency, status, created_at, settled_at";

const toRecord = (r: Row): PaymentRecord => ({
  reference: r.reference,
  email: r.email,
  product: ProductId.parse(r.product),
  amountKobo: r.amount_kobo,
  currency: r.currency,
  status: r.status,
  createdAt: iso(r.created_at),
  ...(r.settled_at ? { settledAt: iso(r.settled_at) } : {}),
});

export interface PaymentStore {
  create(p: {
    reference: string;
    email: string;
    product: ProductId;
    amountKobo: number;
    now: Date;
  }): Promise<PaymentRecord>;
  get(reference: string): Promise<PaymentRecord | null>;
  listFor(email: string, limit?: number): Promise<PaymentRecord[]>;
  /** Pending -> paid, adding the product's days to the account. Returns the new paid-up date, or null if not pending. */
  settle(args: { reference: string; providerId: string; now: Date }): Promise<string | null>;
  /** Pending -> failed or review. False when it was no longer pending. */
  close(reference: string, status: "failed" | "review", now: Date): Promise<boolean>;
}

export function paymentStore(db: () => Db): PaymentStore {
  return {
    async create({ reference, email, product, amountKobo, now }) {
      const rows = await db().query<Row>(
        `insert into payments (reference, email, product, amount_kobo, currency, status, created_at)
         values ($1, $2, $3, $4, 'NGN', 'pending', $5) returning ${COLUMNS}`,
        [reference, email.toLowerCase(), product, amountKobo, now.toISOString()],
      );
      return toRecord(rows[0]!);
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
        `with claimed as (
           update payments set status = 'paid', settled_at = $2, provider_id = $3
           where reference = $1 and status = 'pending'
           returning email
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
