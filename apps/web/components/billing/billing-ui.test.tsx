import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PaymentRecord } from "@/lib/billing-api";
import { PaymentHistory } from "./PaymentHistory";
import { PlanBadge } from "./PlanBadge";

vi.mock("@/lib/billing-api", () => ({}));

const REF = "dsx_43f7000000000000000000000000beef";
const payment = (over: Partial<PaymentRecord>): PaymentRecord => ({
  reference: REF,
  email: "ada@example.com",
  product: "talent_7",
  amountKobo: 150000,
  currency: "NGN",
  status: "paid",
  createdAt: "2026-12-25T17:08:56.832Z",
  ...over,
});
const text = (html: string) => html.replace(/<[^>]+>/g, " ");

describe("the payments list", () => {
  it("opens the receipt of a paid one, and does not print its long reference", () => {
    const html = renderToStaticMarkup(<PaymentHistory payments={[payment({})]} base="/dashboard/billing" />);
    expect(html).toContain(`href="/dashboard/billing/${REF}"`);
    expect(text(html)).toContain("Pro Starter");
    expect(text(html)).not.toContain("dsx_");
  });
  it("gives the reference, and no receipt, while a payment is in doubt", () => {
    const html = renderToStaticMarkup(<PaymentHistory payments={[payment({ status: "review" })]} base="/x" />);
    expect(text(html)).toContain(REF);
    expect(html).not.toContain("href=");
  });
});

describe("the plan tag", () => {
  it("says the plan and the days left, and turns amber near the end", () => {
    const at = (daysLeft: number) =>
      renderToStaticMarkup(<PlanBadge tag={{ tier: "starter", name: "Starter", daysLeft, left: 0.5 }} />);
    expect(at(5)).toContain("Starter plan, 5 days left");
    expect(at(5)).not.toContain("plan-badge--soon");
    expect(at(1)).toContain("1 day left");
    expect(at(1)).toContain("plan-badge--soon");
  });
  it("has no countdown for someone moved to Pro by hand", () =>
    expect(text(renderToStaticMarkup(<PlanBadge tag={{ tier: "pro", name: "Pro", left: 1 }} />))).not.toContain(
      "left",
    ));
});
