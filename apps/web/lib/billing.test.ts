import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { PRODUCTS } from "@/content/billing";
import { UserRecord } from "@/content/schemas";

const state = vi.hoisted(() => ({ secret: "sk_test_abc" as string | undefined }));
vi.mock("@/lib/env", () => ({
  env: () => ({ PAYSTACK_SECRET_KEY: state.secret }),
  publicSiteUrl: () => new URL("https://dosinex.test"),
}));
vi.mock("@/lib/activity", () => ({ recordActivity: async () => {} }));

const { startCheckout, settlePayment } = await import("./billing");
const { isValidSignature } = await import("./paystack");
const { payments, users, recruiters } = await import("./store");

const EMAIL = "ada@example.com";
const NOW = new Date("2026-11-27T10:00:00.000Z");

async function addUser(extra: Partial<UserRecord> = {}) {
  await users().create({
    email: EMAIL,
    record: UserRecord.parse({
      id: "u1",
      slug: "ada",
      role: "engineer",
      name: "Ada",
      createdAt: NOW.toISOString(),
      ...extra,
    }),
  });
}

/** A fake Paystack that answers verify with the given transaction. */
function paystack(tx: { status: string; amount: number; currency?: string; reference?: string }) {
  return vi.fn(async (url: string | URL | Request) => {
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

beforeEach(() => {
  state.secret = "sk_test_abc";
});

describe("startCheckout", () => {
  it("creates a pending payment and returns Paystack's page", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      return Response.json({
        status: true,
        data: { authorization_url: "https://checkout.paystack.com/x", reference: body.reference },
      });
    }) as unknown as typeof fetch;
    const result = await startCheckout(
      {
        email: EMAIL,
        audience: "talent",
        product: "talent_30",
        isDemo: false,
        returnPath: "/dashboard/billing",
        now: NOW,
      },
      { fetch: fetchMock },
    );
    expect(result).toEqual({ ok: true, url: "https://checkout.paystack.com/x" });
    const [row] = await payments().listFor(EMAIL);
    expect(row).toMatchObject({ status: "pending", amountKobo: PRODUCTS.talent_30.amountKobo, product: "talent_30" });
    const sent = JSON.parse(String(vi.mocked(fetchMock).mock.calls[0]![1]!.body));
    expect(sent).toMatchObject({ amount: 300000, currency: "NGN", email: EMAIL });
    expect(sent.callback_url).toBe(`https://dosinex.test/dashboard/billing?reference=${row!.reference}`);
  });

  it("is off without a key, refuses demo accounts and products for the other side", async () => {
    state.secret = undefined;
    expect(
      await startCheckout({ email: EMAIL, audience: "talent", product: "talent_7", isDemo: false, returnPath: "/" }),
    ).toMatchObject({ ok: false, reason: "OFF" });
    state.secret = "sk_test_abc";
    expect(
      await startCheckout({ email: EMAIL, audience: "talent", product: "talent_7", isDemo: true, returnPath: "/" }),
    ).toMatchObject({ ok: false, reason: "DEMO" });
    expect(
      await startCheckout({
        email: EMAIL,
        audience: "talent",
        product: "recruiter_30",
        isDemo: false,
        returnPath: "/",
      }),
    ).toMatchObject({ ok: false, reason: "WRONG_PRODUCT" });
    expect(
      await startCheckout({ email: EMAIL, audience: "talent", product: "free_money", isDemo: false, returnPath: "/" }),
    ).toMatchObject({ ok: false, reason: "WRONG_PRODUCT" });
    expect(await payments().listFor(EMAIL)).toEqual([]);
  });

  it("marks the payment failed when Paystack refuses, and keeps it pending when Paystack does not answer", async () => {
    const refuse = vi.fn(async () =>
      Response.json({ status: false, message: "Invalid key" }, { status: 401 }),
    ) as unknown as typeof fetch;
    expect(
      await startCheckout(
        { email: EMAIL, audience: "talent", product: "talent_7", isDemo: false, returnPath: "/" },
        { fetch: refuse },
      ),
    ).toMatchObject({ ok: false, reason: "PROVIDER" });
    const down = vi.fn(async () => {
      throw new TypeError("network");
    }) as unknown as typeof fetch;
    await startCheckout(
      { email: EMAIL, audience: "talent", product: "talent_7", isDemo: false, returnPath: "/" },
      { fetch: down },
    );
    const statuses = (await payments().listFor(EMAIL)).map((p) => p.status).sort();
    expect(statuses).toEqual(["failed", "pending"]);
  });
});

describe("settlePayment", () => {
  async function pending(product: "talent_7" | "talent_30" | "recruiter_30" = "talent_30", reference = "dsx_1") {
    return payments().create({ reference, email: EMAIL, product, now: NOW });
  }

  it("adds the days once, from now, when Paystack confirms the exact amount", async () => {
    await addUser();
    await pending();
    const result = await settlePayment("dsx_1", {
      fetch: paystack({ status: "success", amount: 300000 }),
      now: () => NOW,
    });
    expect(result).toEqual({ state: "paid", until: "2026-12-27T10:00:00.000Z", product: "talent_30" });
    expect((await users().get(EMAIL))?.proUntil).toBe("2026-12-27T10:00:00.000Z");
    // The webhook arriving after the return page changes nothing.
    expect(await settlePayment("dsx_1", { fetch: paystack({ status: "success", amount: 300000 }) })).toMatchObject({
      state: "already",
      status: "paid",
    });
    expect((await users().get(EMAIL))?.proUntil).toBe("2026-12-27T10:00:00.000Z");
  });

  it("settles only once when two calls race", async () => {
    await addUser();
    await pending();
    const f = paystack({ status: "success", amount: 300000 });
    const results = await Promise.all([
      settlePayment("dsx_1", { fetch: f, now: () => NOW }),
      settlePayment("dsx_1", { fetch: f, now: () => NOW }),
    ]);
    expect(results.filter((r) => r.state === "paid")).toHaveLength(1);
    expect((await users().get(EMAIL))?.proUntil).toBe("2026-12-27T10:00:00.000Z");
  });

  it("adds to time still left on an earlier pass", async () => {
    await addUser();
    await pending("talent_7", "dsx_a");
    await pending("talent_7", "dsx_b");
    await settlePayment("dsx_a", { fetch: paystack({ status: "success", amount: 150000 }), now: () => NOW });
    await settlePayment("dsx_b", { fetch: paystack({ status: "success", amount: 150000 }), now: () => NOW });
    expect((await users().get(EMAIL))?.proUntil).toBe("2026-12-11T10:00:00.000Z");
  });

  it("never pays out on a wrong amount, currency or reference", async () => {
    await addUser();
    await pending();
    expect(await settlePayment("dsx_1", { fetch: paystack({ status: "success", amount: 100 }) })).toMatchObject({
      state: "review",
    });
    expect((await payments().get("dsx_1"))?.status).toBe("review");
    await pending("talent_30", "dsx_2");
    expect(
      await settlePayment("dsx_2", { fetch: paystack({ status: "success", amount: 300000, currency: "USD" }) }),
    ).toMatchObject({ state: "review" });
    await pending("talent_30", "dsx_3");
    expect(
      await settlePayment("dsx_3", {
        fetch: paystack({ status: "success", amount: 300000, reference: "someone_else" }),
      }),
    ).toMatchObject({ state: "review" });
    expect((await users().get(EMAIL))?.proUntil).toBeUndefined();
  });

  it("marks failed and abandoned checkouts, leaves unclear ones pending", async () => {
    await addUser();
    await pending("talent_30", "dsx_f");
    expect(await settlePayment("dsx_f", { fetch: paystack({ status: "failed", amount: 300000 }) })).toMatchObject({
      state: "failed",
    });
    await pending("talent_30", "dsx_o");
    expect(await settlePayment("dsx_o", { fetch: paystack({ status: "ongoing", amount: 300000 }) })).toMatchObject({
      state: "pending",
    });
    const down = vi.fn(async () => {
      throw new TypeError("network");
    }) as unknown as typeof fetch;
    expect(await settlePayment("dsx_o", { fetch: down })).toMatchObject({ state: "pending" });
    const broken = vi.fn(async () =>
      Response.json({ status: true, data: { status: "success" } }),
    ) as unknown as typeof fetch;
    expect(await settlePayment("dsx_o", { fetch: broken })).toMatchObject({ state: "pending" });
    expect((await payments().get("dsx_o"))?.status).toBe("pending");
  });

  it("extends a recruiter's paid month, not a talent account", async () => {
    await recruiters().create({
      email: EMAIL,
      name: "R",
      company: "Acme",
      createdAt: NOW.toISOString(),
      trialUntil: NOW.toISOString(),
      isDemo: false,
    });
    await pending("recruiter_30");
    expect(
      await settlePayment("dsx_1", { fetch: paystack({ status: "success", amount: 2000000 }), now: () => NOW }),
    ).toMatchObject({ state: "paid" });
    expect((await recruiters().get(EMAIL))?.paidUntil).toBe("2026-12-27T10:00:00.000Z");
  });

  it("knows nothing about references it did not create", async () => {
    expect(await settlePayment("nope")).toEqual({ state: "unknown" });
  });
});

describe("isValidSignature", () => {
  const body = '{"event":"charge.success","data":{"reference":"dsx_1"}}';
  const sig = createHmac("sha512", "sk_test_abc").update(body).digest("hex");
  it("accepts Paystack's HMAC of the exact bytes and nothing else", () => {
    expect(isValidSignature("sk_test_abc", body, sig)).toBe(true);
    expect(isValidSignature("sk_test_abc", body + " ", sig)).toBe(false);
    expect(isValidSignature("sk_test_other", body, sig)).toBe(false);
    expect(isValidSignature("sk_test_abc", body, null)).toBe(false);
    expect(isValidSignature("sk_test_abc", body, "zz")).toBe(false);
  });
});
