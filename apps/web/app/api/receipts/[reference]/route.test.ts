import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ email: "ada@example.com" as string | null, mine: true }));
vi.mock("@/lib/auth", () => ({ auth: async () => (state.email ? { user: { email: state.email } } : null) }));
vi.mock("@/lib/accounts", () => ({ getUserRecord: async () => ({ name: "Ọlá Ṣadé" }) }));
vi.mock("@/lib/store", () => ({ recruiters: () => ({ get: async () => null }) }));
vi.mock("@/lib/billing-api", () => ({
  myReceipt: async (email: string, reference: string) =>
    state.mine
      ? {
          payment: {
            reference,
            email,
            product: "talent_7",
            amountKobo: 150000,
            discountKobo: 0,
            currency: "NGN",
            status: "paid",
            createdAt: "2026-12-25T17:08:56.832Z",
            settledAt: "2026-12-25T17:09:53.040Z",
            receiptNo: 1,
          },
          from: "2026-12-25T17:09:53.040Z",
          until: "2027-01-01T17:09:53.040Z",
        }
      : null,
}));

const { GET } = await import("./route");
const get = () => GET(new Request("https://dosinex.test/x"), { params: Promise.resolve({ reference: "dsx_1" }) });

beforeEach(() => {
  state.email = "ada@example.com";
  state.mine = true;
});

describe("GET /api/receipts/:reference", () => {
  it("is a private PDF named after the receipt, saying what was paid for", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("Dosinex-receipt-RCT-000001.pdf");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await getDocument({ data: new Uint8Array(await res.arrayBuffer()) }).promise;
    expect(pdf.numPages).toBe(1);
    const words = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" ");
    for (const said of ["RCT-000001", "Pro Starter, 7 days", "₦1,500", "Ọlá Ṣadé", "1 January 2027"])
      expect(words).toContain(said);
  }, 60_000);
  it("is refused to a signed-out visitor, and unknown to anyone else", async () => {
    state.email = null;
    expect((await get()).status).toBe(401);
    state.email = "someone@else.com";
    state.mine = false;
    expect((await get()).status).toBe(404);
  });
});
