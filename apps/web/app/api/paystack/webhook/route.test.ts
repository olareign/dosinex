import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ recorded: [] as { email: string; product: string }[] }));
vi.mock("@/lib/env", () => ({ env: () => ({ API_URL: "https://api.dosinex.test" }) }));
vi.mock("@/lib/billing-api", () => ({
  recordPaid: async (email: string, product: string) => {
    state.recorded.push({ email, product });
  },
}));

vi.mock("@/lib/recall-paid", () => ({ settleRecallPass: async (r: string) => r === "rcl_known" }));

const { POST } = await import("./route");

const CHARGE = JSON.stringify({ event: "charge.success", data: { reference: "dsx_1" } });
const post = (body: string, signature = "abc") =>
  POST(
    new Request("https://dosinex.test/api/paystack/webhook", {
      method: "POST",
      body,
      headers: { "x-paystack-signature": signature },
    }),
  );

beforeEach(() => {
  state.recorded = [];
  vi.unstubAllGlobals();
});

describe("POST /api/paystack/webhook (forwards to the API)", () => {
  it("forwards the exact bytes and the signature, and records a payment the API settled", async () => {
    const f = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ state: "paid", email: "a@x.com", product: "talent_7" }));
    vi.stubGlobal("fetch", f);
    expect((await post(CHARGE, "sig123")).status).toBe(200);
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://api.dosinex.test/v1/billing/paystack-webhook");
    expect(Buffer.from(init!.body as ArrayBuffer).toString()).toBe(CHARGE);
    expect((init!.headers as Record<string, string>)["x-paystack-signature"]).toBe("sig123");
    expect(state.recorded).toEqual([{ email: "a@x.com", product: "talent_7" }]);
  });
  it("passes the API's refusal back (bad signature stays 401) and records nothing", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 })));
    expect((await post(CHARGE)).status).toBe(401);
    expect(state.recorded).toEqual([]);
  });
  it("asks Paystack to retry when the API cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")));
    expect((await post(CHARGE)).status).toBe(503);
  });
  it("refuses an oversized body without calling the API", async () => {
    const f = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", f);
    expect((await post("x".repeat(70 * 1024))).status).toBe(413);
    expect(f).not.toHaveBeenCalled();
  });
  it("hands a Recall payment to Recall, and asks Paystack to retry until it has an answer", async () => {
    const answer = (reference: string) =>
      vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json({ state: "recall", reference })));
    answer("rcl_known");
    expect((await post(CHARGE)).status).toBe(200);
    answer("rcl_waiting");
    expect((await post(CHARGE)).status).toBe(503);
    expect(state.recorded).toEqual([]);
  });
});
