import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  secret: "sk_test_abc" as string | undefined,
  settled: [] as string[],
  result: { state: "paid" } as { state: string },
}));
vi.mock("@/lib/env", () => ({ env: () => ({ PAYSTACK_SECRET_KEY: state.secret }) }));
vi.mock("@/lib/billing", () => ({
  settlePayment: async (ref: string) => {
    state.settled.push(ref);
    return state.result;
  },
}));

const { POST } = await import("./route");

const sign = (body: string, key = "sk_test_abc") => createHmac("sha512", key).update(body).digest("hex");
const post = (body: string, signature?: string) =>
  POST(
    new Request("https://dosinex.test/api/paystack/webhook", {
      method: "POST",
      body,
      headers: signature ? { "x-paystack-signature": signature } : {},
    }),
  );

const CHARGE = JSON.stringify({ event: "charge.success", data: { reference: "dsx_1", amount: 1 } });

beforeEach(() => {
  state.secret = "sk_test_abc";
  state.settled = [];
  state.result = { state: "paid" };
});

describe("POST /api/paystack/webhook", () => {
  it("settles a signed charge.success by its reference", async () => {
    expect((await post(CHARGE, sign(CHARGE))).status).toBe(200);
    expect(state.settled).toEqual(["dsx_1"]);
  });

  it("refuses unsigned, wrongly signed and altered bodies without settling", async () => {
    expect((await post(CHARGE)).status).toBe(401);
    expect((await post(CHARGE, sign(CHARGE, "sk_test_other"))).status).toBe(401);
    expect((await post(CHARGE.replace("dsx_1", "dsx_2"), sign(CHARGE))).status).toBe(401);
    expect(state.settled).toEqual([]);
  });

  it("acknowledges other events and does nothing with them", async () => {
    const other = JSON.stringify({ event: "transfer.success", data: { reference: "x" } });
    expect((await post(other, sign(other))).status).toBe(200);
    expect(state.settled).toEqual([]);
  });

  it("asks Paystack to retry when the payment could not be confirmed yet", async () => {
    state.result = { state: "pending" };
    expect((await post(CHARGE, sign(CHARGE))).status).toBe(503);
  });

  it("is closed while payments are off", async () => {
    state.secret = undefined;
    expect((await post(CHARGE, sign(CHARGE))).status).toBe(503);
  });
});
