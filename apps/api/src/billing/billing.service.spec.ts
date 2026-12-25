import { createHmac } from "node:crypto";
import { PRODUCTS } from "@dosinex/shared/billing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { testDb } from "../testing/pg.js";
import { BillingService } from "./billing.service.js";
import { isValidSignature } from "./paystack.js";

const EMAIL = "ada@example.com";
const NOW = new Date("2026-11-27T10:00:00.000Z");
const WEB = "https://dosinex.test";
let db: Awaited<ReturnType<typeof testDb>>;

beforeEach(async () => {
  db = await testDb();
});

const addUser = (isDemo = false) =>
  db.query(
    "insert into users (id, email, slug, role, name, created_at, is_demo) values ('u1', $1, 'ada', 'engineer', 'Ada', $2, $3)",
    [EMAIL, NOW.toISOString(), isDemo],
  );
const addRecruiter = () =>
  db.query("insert into recruiters (email, name, company, created_at, trial_until) values ($1, 'R', 'Acme', $2, $2)", [
    EMAIL,
    NOW.toISOString(),
  ]);
const proUntil = async () =>
  (await db.query<{ v: unknown }>("select pro_until as v from users where email = $1", [EMAIL]))[0]?.v;
const status = async (ref: string) =>
  (await db.query<{ status: string }>("select status from payments where reference = $1", [ref]))[0]?.status;
const pending = (product = "talent_30", reference = "dsx_1") =>
  db.query(
    "insert into payments (reference, email, product, amount_kobo, currency, status, created_at) values ($1, $2, $3, $4, 'NGN', 'pending', $5)",
    [reference, EMAIL, product, PRODUCTS[product as keyof typeof PRODUCTS].amountKobo, NOW.toISOString()],
  );

/** A fake Paystack: answers verify with the given transaction, initialize with a checkout page. */
function paystack(tx: { status: string; amount: number; currency?: string; reference?: string }) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).endsWith("/transaction/initialize")) {
      const body = JSON.parse(String(init?.body));
      return Response.json({
        status: true,
        data: { authorization_url: "https://checkout.paystack.com/x", reference: body.reference },
      });
    }
    const ref = String(url).split("/").pop()!;
    return Response.json({
      status: true,
      data: {
        status: tx.status,
        amount: tx.amount,
        currency: tx.currency ?? "NGN",
        reference: tx.reference ?? ref,
        id: 99,
      },
    });
  }) as unknown as typeof fetch;
}
const svc = (f?: typeof fetch, secret: string | undefined = "sk_test_abc") =>
  new BillingService(db, { secret, webUrl: WEB }, { fetch: f });
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : v);

describe("checkout", () => {
  it("creates a pending payment at the server's price and sends people back to their own billing page", async () => {
    await addUser();
    const f = paystack({ status: "success", amount: 0 });
    expect(await svc(f).checkout(EMAIL, "talent_30", NOW)).toEqual({
      ok: true,
      url: "https://checkout.paystack.com/x",
    });
    const [row] = await db.query<{ reference: string; amount_kobo: number }>(
      "select reference, amount_kobo from payments",
    );
    expect(row!.amount_kobo).toBe(PRODUCTS.talent_30.amountKobo);
    const sent = JSON.parse(String(vi.mocked(f).mock.calls[0]![1]!.body));
    expect(sent).toMatchObject({ amount: 300000, currency: "NGN", email: EMAIL });
    expect(sent.callback_url).toBe(`${WEB}/dashboard/billing?reference=${row!.reference}`);
  });
  it("finds the buyer in the database: no account, demo, wrong side and unknown products are refused", async () => {
    expect(await svc().checkout(EMAIL, "talent_7")).toMatchObject({ ok: false, reason: "NO_ACCOUNT" });
    await addRecruiter();
    expect(await svc().checkout(EMAIL, "talent_7")).toMatchObject({ ok: false, reason: "WRONG_PRODUCT" });
    expect(await svc().checkout(EMAIL, "free_money")).toMatchObject({ ok: false, reason: "WRONG_PRODUCT" });
    const off = new BillingService(db, { secret: undefined, webUrl: WEB });
    expect(await off.checkout(EMAIL, "recruiter_30")).toMatchObject({ ok: false, reason: "OFF" });
    await db.query("update recruiters set is_demo = true");
    expect(await svc().checkout(EMAIL, "recruiter_30")).toMatchObject({ ok: false, reason: "DEMO" });
    expect(await db.query("select 1 from payments")).toEqual([]);
  });
  it("charges the price the Owner set, and refuses what is off sale or while payments are off", async () => {
    await addUser();
    const fetch = paystack({ status: "success", amount: 450_000 });
    const billing = new BillingService(db, { secret: "sk_test_x", webUrl: WEB }, { fetch });
    const save = (value: unknown) =>
      db.query(
        `insert into platform_settings (id, value, updated_at) values (1, $1::jsonb, now())
         on conflict (id) do update set value = excluded.value`,
        [JSON.stringify(value)],
      );

    await save({
      prices: { talent_30: { amountKobo: 450_000, onSale: true }, talent_7: { amountKobo: 100_000, onSale: false } },
    });
    expect(await billing.checkout(EMAIL, "talent_30")).toMatchObject({ ok: true });
    const [row] = await db.query<{ amount_kobo: number }>("select amount_kobo from payments");
    expect(row!.amount_kobo).toBe(450_000);
    expect(await billing.checkout(EMAIL, "talent_7")).toMatchObject({ ok: false, reason: "WRONG_PRODUCT" });

    await save({ features: { payments: false } });
    expect(await billing.checkout(EMAIL, "talent_30")).toMatchObject({ ok: false, reason: "OFF" });
  });

  it("marks the payment failed when Paystack refuses, and keeps it pending when Paystack does not answer", async () => {
    await addUser();
    const refuse = vi.fn(async () =>
      Response.json({ status: false, message: "Invalid key" }, { status: 401 }),
    ) as unknown as typeof fetch;
    expect(await svc(refuse).checkout(EMAIL, "talent_7")).toMatchObject({ ok: false, reason: "PROVIDER" });
    const down = vi.fn(async () => {
      throw new TypeError("network");
    }) as unknown as typeof fetch;
    await svc(down).checkout(EMAIL, "talent_7");
    const rows = await db.query<{ status: string }>("select status from payments order by status");
    expect(rows.map((r) => r.status)).toEqual(["failed", "pending"]);
  });
});

describe("settle", () => {
  it("adds the days once, from now, when Paystack confirms the exact amount", async () => {
    await addUser();
    await pending();
    const s = svc(paystack({ status: "success", amount: 300000 }));
    expect(await s.settle("dsx_1", () => NOW)).toEqual({
      state: "paid",
      until: "2026-12-27T10:00:00.000Z",
      product: "talent_30",
      email: EMAIL,
    });
    expect(await s.settle("dsx_1")).toMatchObject({ state: "already", status: "paid" });
    expect(iso(await proUntil())).toBe("2026-12-27T10:00:00.000Z");
  });
  it("settles only once when two calls race", async () => {
    await addUser();
    await pending();
    const s = svc(paystack({ status: "success", amount: 300000 }));
    const results = await Promise.all([s.settle("dsx_1", () => NOW), s.settle("dsx_1", () => NOW)]);
    expect(results.filter((r) => r.state === "paid")).toHaveLength(1);
    expect(iso(await proUntil())).toBe("2026-12-27T10:00:00.000Z");
  });
  it("adds to time still left on an earlier pass", async () => {
    await addUser();
    await pending("talent_7", "dsx_a");
    await pending("talent_7", "dsx_b");
    const s = svc(paystack({ status: "success", amount: 150000 }));
    await s.settle("dsx_a", () => NOW);
    await s.settle("dsx_b", () => NOW);
    expect(iso(await proUntil())).toBe("2026-12-11T10:00:00.000Z");
  });
  it("never pays out on a wrong amount, currency or reference", async () => {
    await addUser();
    await pending("talent_30", "dsx_1");
    await pending("talent_30", "dsx_2");
    await pending("talent_30", "dsx_3");
    expect(await svc(paystack({ status: "success", amount: 100 })).settle("dsx_1")).toMatchObject({ state: "review" });
    expect(await svc(paystack({ status: "success", amount: 300000, currency: "USD" })).settle("dsx_2")).toMatchObject({
      state: "review",
    });
    expect(
      await svc(paystack({ status: "success", amount: 300000, reference: "someone_else" })).settle("dsx_3"),
    ).toMatchObject({ state: "review" });
    expect(await status("dsx_1")).toBe("review");
    expect(await proUntil()).toBeNull();
  });
  it("marks failed checkouts, leaves unclear ones pending", async () => {
    await addUser();
    await pending("talent_30", "dsx_f");
    await pending("talent_30", "dsx_o");
    expect(await svc(paystack({ status: "failed", amount: 300000 })).settle("dsx_f")).toMatchObject({
      state: "failed",
    });
    expect(await svc(paystack({ status: "ongoing", amount: 300000 })).settle("dsx_o")).toMatchObject({
      state: "pending",
    });
    const down = vi.fn(async () => {
      throw new TypeError("network");
    }) as unknown as typeof fetch;
    expect(await svc(down).settle("dsx_o")).toMatchObject({ state: "pending" });
    expect(await status("dsx_o")).toBe("pending");
  });
  it("extends a recruiter's paid month", async () => {
    await addRecruiter();
    await pending("recruiter_30");
    expect(await svc(paystack({ status: "success", amount: 2000000 })).settle("dsx_1", () => NOW)).toMatchObject({
      state: "paid",
    });
    const [r] = await db.query<{ v: unknown }>("select paid_until as v from recruiters");
    expect(iso(r!.v)).toBe("2026-12-27T10:00:00.000Z");
  });
  it("shows a payment only to its owner, and knows nothing of references it did not create", async () => {
    await addUser();
    await pending();
    expect(await svc().own(EMAIL, "dsx_1")).not.toBeNull();
    expect(await svc().own("other@x.com", "dsx_1")).toBeNull();
    expect(await svc().settle("nope")).toEqual({ state: "unknown" });
  });
});

describe("webhook signature", () => {
  const body = '{"event":"charge.success","data":{"reference":"dsx_1"}}';
  const sig = createHmac("sha512", "sk_test_abc").update(body).digest("hex");
  it("accepts Paystack's HMAC of the exact bytes and nothing else", () => {
    expect(isValidSignature("sk_test_abc", body, sig)).toBe(true);
    expect(isValidSignature("sk_test_abc", body + " ", sig)).toBe(false);
    expect(isValidSignature("sk_test_other", body, sig)).toBe(false);
    expect(isValidSignature("sk_test_abc", body, null)).toBe(false);
  });
});

describe("receipts and the plan tag", () => {
  const receiptNos = async () =>
    (await db.query<{ receipt_no: number | null }>("select receipt_no from payments order by reference")).map(
      (r) => r.receipt_no,
    );

  it("numbers paid payments in order with no gaps, however many calls race, and never an unpaid one", async () => {
    await addUser();
    for (const r of ["dsx_1", "dsx_2", "dsx_3", "dsx_4"]) await pending("talent_7", r);
    const good = svc(paystack({ status: "success", amount: 150000 }));
    await Promise.all([good.settle("dsx_1", () => NOW), good.settle("dsx_1", () => NOW)]);
    await svc(paystack({ status: "failed", amount: 150000 })).settle("dsx_2", () => NOW);
    await svc(paystack({ status: "success", amount: 1 })).settle("dsx_3", () => NOW);
    await good.settle("dsx_4", () => NOW);
    expect(await receiptNos()).toEqual([1, null, null, 2]);
  });
  it("still settles, and carries on the numbers, if the counter was ever lost", async () => {
    await addUser();
    await pending("talent_7", "dsx_1");
    await pending("talent_7", "dsx_2");
    const good = svc(paystack({ status: "success", amount: 150000 }));
    await good.settle("dsx_1", () => NOW);
    await db.query("delete from receipt_counter");
    expect(await good.settle("dsx_2", () => NOW)).toMatchObject({ state: "paid" });
    expect(await receiptNos()).toEqual([1, 2]);
  });
  it("shows a receipt to the person who paid and to nobody else, and only once it is paid", async () => {
    await addUser();
    await pending("talent_7", "dsx_1");
    const s = svc(paystack({ status: "success", amount: 150000 }));
    expect(await s.receipt(EMAIL, "dsx_1")).toBeNull();
    await s.settle("dsx_1", () => NOW);
    expect(await s.receipt(EMAIL, "dsx_1")).toMatchObject({
      payment: { reference: "dsx_1", amountKobo: 150000, receiptNo: 1 },
      from: NOW.toISOString(),
      until: "2026-12-04T10:00:00.000Z",
    });
    expect(await s.receipt("someone@else.com", "dsx_1")).toBeNull();
  });
  it("gives a tag as soon as the payment settles, and takes it away when the plan ends", async () => {
    await addUser();
    const s = svc(paystack({ status: "success", amount: 150000 }));
    expect(await s.plan(EMAIL, NOW)).toBeNull();
    await pending("talent_7", "dsx_1");
    await s.settle("dsx_1", () => NOW);
    expect(await s.plan(EMAIL, NOW)).toMatchObject({ tier: "starter", daysLeft: 7, left: 1 });
    expect(await s.plan(EMAIL, new Date("2026-12-04T10:00:00.000Z"))).toBeNull();
    expect(await s.plan("nobody@else.com", NOW)).toBeNull();
  });
});
