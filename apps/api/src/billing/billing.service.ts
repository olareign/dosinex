import {
  newReference,
  passSpans,
  planTag,
  PRODUCTS,
  ProductId,
  type Audience,
  type PaidPass,
  type PlanTag,
} from "@dosinex/shared/billing";
import { applyRewards, countReferral, iso, readSettings, spendableRewards } from "@dosinex/shared";
import type { Db } from "@dosinex/shared";
import { initializeTransaction, PaystackError, verifyTransaction, type PaystackDeps } from "./paystack.js";
import { paymentStore, type PaymentRecord } from "./payments.store.js";

/*
 * Buying a pass. An account is only ever extended after we asked Paystack ourselves and it said: success, in naira,
 * for exactly the amount we asked for. The return page and the webhook both settle; whichever arrives first wins and
 * the other finds it already settled (the claim is one statement in payments.store).
 */

export type CheckoutResult =
  | { ok: true; url: string }
  | { ok: false; reason: "OFF" | "DEMO" | "WRONG_PRODUCT" | "NO_ACCOUNT" | "PROVIDER"; message: string };

export type SettleResult =
  | { state: "paid"; until: string; product: ProductId; email: string }
  | { state: "already"; status: "paid" | "failed" | "review"; product: ProductId }
  | { state: "failed"; product: ProductId }
  | { state: "pending"; product: ProductId }
  | { state: "review"; product: ProductId }
  | { state: "unknown" };

/** Where each audience is sent back to after paying. Only these, so a caller can never send people elsewhere. */
export const RETURN_PATHS: Record<Audience, string> = { talent: "/dashboard/billing", recruiter: "/recruit/billing" };

export type Receipt = { payment: PaymentRecord; from: string; until: string };

const asPasses = (paid: PaymentRecord[]): PaidPass[] =>
  paid.map((p) => ({ reference: p.reference, product: p.product, settledAt: p.settledAt ?? p.createdAt }));

export type Buyer = { email: string; audience: Audience; isDemo: boolean };

export class BillingService {
  private readonly payments;
  constructor(
    private readonly db: Db,
    private readonly cfg: { secret?: string; webUrl: string },
    private readonly deps: PaystackDeps = {},
  ) {
    this.payments = paymentStore(() => db);
  }

  /** Who is buying, from the database: a professional's account or a recruiter's. Never from what the caller says. */
  async buyer(email: string): Promise<Buyer | null> {
    const [u] = await this.db.query<{ is_demo: boolean }>("select is_demo from users where email = $1", [email]);
    if (u) return { email, audience: "talent", isDemo: u.is_demo };
    const [r] = await this.db.query<{ is_demo: boolean }>("select is_demo from recruiters where email = $1", [email]);
    return r ? { email, audience: "recruiter", isDemo: r.is_demo } : null;
  }

  async checkout(email: string, product: unknown, now = new Date()): Promise<CheckoutResult> {
    const b = await this.buyer(email);
    if (!b) return { ok: false, reason: "NO_ACCOUNT", message: "Finish setting up your account first." };
    if (!this.cfg.secret) return { ok: false, reason: "OFF", message: "Payments are not switched on yet." };
    if (b.isDemo) return { ok: false, reason: "DEMO", message: "This is a demo account, so nothing can be bought." };
    const p = ProductId.safeParse(product);
    if (!p.success || PRODUCTS[p.data].audience !== b.audience)
      return { ok: false, reason: "WRONG_PRODUCT", message: "Choose one of the plans on this page." };

    const { settings } = await readSettings(this.db);
    if (!settings.features.payments) return { ok: false, reason: "OFF", message: "Payments are not switched on yet." };
    const price = settings.prices[p.data];
    if (!price.onSale)
      return { ok: false, reason: "WRONG_PRODUCT", message: "That plan is no longer on sale. Choose another." };

    const reference = newReference();
    // The amount is fixed here: a price changed while someone is paying does not change what they were asked for.
    const { payKobo, offKobo, used } = applyRewards(price.amountKobo, await spendableRewards(this.db, email));
    const record = await this.payments.create({
      reference,
      email,
      product: p.data,
      amountKobo: payKobo,
      discountKobo: offKobo,
      rewards: used,
      now,
    });
    const callback = new URL(RETURN_PATHS[b.audience], this.cfg.webUrl);
    callback.searchParams.set("reference", reference);
    try {
      const url = await initializeTransaction(
        this.cfg.secret,
        {
          email: record.email,
          amountKobo: record.amountKobo,
          reference,
          callbackUrl: callback.toString(),
          metadata: { product: record.product },
        },
        this.deps,
      );
      return { ok: true, url };
    } catch (err) {
      console.error("[billing] checkout could not start:", err instanceof Error ? err.message : err);
      // Unconfirmed leaves the row pending: if Paystack did take money, the webhook still settles it.
      if (err instanceof PaystackError && err.kind === "rejected")
        await this.payments.close(reference, "failed", new Date());
      return { ok: false, reason: "PROVIDER", message: "We couldn't open the payment page. Try again in a minute." };
    }
  }

  /** The caller's own payment, or null (someone else's reference looks the same as a missing one). */
  async own(email: string, reference: string): Promise<PaymentRecord | null> {
    const p = await this.payments.get(reference);
    return p && p.email === email ? p : null;
  }

  history(email: string, limit: number): Promise<PaymentRecord[]> {
    return this.payments.listFor(email, limit);
  }

  /** The tag for the plan the person is on now; null when they are not on one, or have no professional's account. */
  async plan(email: string, now = new Date()): Promise<PlanTag | null> {
    const [u] = await this.db.query<{ plan: "free" | "pro"; pro_until: unknown }>(
      "select plan, pro_until from users where email = $1",
      [email],
    );
    if (!u) return null;
    const account = { plan: u.plan, ...(u.pro_until ? { proUntil: iso(u.pro_until) } : {}) };
    return planTag(account, asPasses(await this.payments.paidFor(email)), now);
  }

  /** The caller's own payment as a receipt, with the days it covers. Only money that arrived has one. */
  async receipt(email: string, reference: string): Promise<Receipt | null> {
    const paid = await this.payments.paidFor(email);
    const payment = paid.find((p) => p.reference === reference);
    const span = passSpans(asPasses(paid)).find((s) => s.reference === reference);
    return payment && span ? { payment, from: span.from, until: span.until } : null;
  }

  /** Settles one checkout from Paystack's own answer. Safe to call any number of times, from anywhere, at once. */
  async settle(reference: string, now: () => Date = () => new Date()): Promise<SettleResult> {
    const payment = await this.payments.get(reference);
    if (!payment) return { state: "unknown" };
    if (payment.status !== "pending") return { state: "already", status: payment.status, product: payment.product };
    if (!this.cfg.secret) return { state: "pending", product: payment.product };

    let verified;
    try {
      verified = await verifyTransaction(this.cfg.secret, reference, this.deps);
    } catch (err) {
      // Not knowing is not a decline: leave it pending, the next call (or the webhook) asks again.
      console.error("[billing] verify failed:", err instanceof Error ? err.message : err);
      return { state: "pending", product: payment.product };
    }
    if (verified.status === "failed" || verified.status === "abandoned") {
      await this.payments.close(reference, "failed", now());
      return { state: "failed", product: payment.product };
    }
    if (verified.status !== "success") return { state: "pending", product: payment.product };
    if (
      verified.reference !== reference ||
      verified.currency !== payment.currency ||
      verified.amountKobo !== payment.amountKobo
    ) {
      await this.payments.close(reference, "review", now());
      console.error(`[billing] ${reference} paid a different amount or currency; needs review`);
      return { state: "review", product: payment.product };
    }
    const until = await this.payments.settle({ reference, providerId: verified.providerId, now: now() });
    if (!until) {
      const latest = await this.payments.get(reference);
      if (latest?.status === "pending" && latest.rewardCount > 0) {
        // Paid at a reduced price, but a newer checkout already used the reward: a person decides.
        await this.payments.close(reference, "review", now());
        console.error(`[billing] ${reference} paid with a reward used elsewhere; needs review`);
        return { state: "review", product: payment.product };
      }
      return latest && latest.status !== "pending"
        ? { state: "already", status: latest.status, product: payment.product }
        : { state: "pending", product: payment.product };
    }
    // The payment stands whatever happens here; a missed count is picked up when the referrals page is next opened.
    await countReferral(this.db, payment.email, now()).catch((err: unknown) =>
      console.error("[referrals] count failed:", err instanceof Error ? err.message : err),
    );
    return { state: "paid", until, product: payment.product, email: payment.email };
  }
}
