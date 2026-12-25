import type { VisitorReport } from "@dosinex/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/api", () => ({ api: vi.fn(), ApiError: class extends Error {} }));
const { VisitorsView } = await import("./Visitors");

const none = { now: 0, before: 0 };
const empty: VisitorReport = {
  live: 0,
  today: "2026-12-25",
  visitors: none,
  views: none,
  signUps: none,
  payments: none,
  income: none,
  visitorsByDay: Array<number>(7).fill(0),
  viewsByDay: Array<number>(7).fill(0),
  pages: [],
  sources: [],
  countries: [],
  devices: [],
  searches: [],
  links: [],
  actions: [],
};
const show = (answer: Parameters<typeof VisitorsView>[0]["answer"]) =>
  renderToStaticMarkup(<VisitorsView answer={answer} site="recall" range={7} path="/admin/recall/visitors" />);

describe("the Visitors page", () => {
  it("shows the figures in plain words", () => {
    const html = show({
      state: "ok",
      report: {
        ...empty,
        visitors: { now: 1284, before: 990 },
        payments: { now: 1, before: 0 },
        income: { now: 4500, before: 0 },
        devices: [{ name: "mobile", n: 9 }],
        sources: [{ name: "(direct)", n: 3 }],
      },
    });
    for (const words of ["1,284", "₦4,500 paid", "Phone", "Typed the address"]) expect(html).toContain(words);
  });
  it("says so when nobody has come yet", () => {
    expect(show({ state: "ok", report: empty })).toContain("No visitors counted in this period.");
  });
  it("says why there are no figures, and offers another try only when it can help", () => {
    expect(show({ state: "not_set_up" })).toContain("is not connected");
    expect(show({ state: "not_set_up" })).not.toContain("Try again");
    expect(show({ state: "refused" })).toContain("refused the key");
    expect(show({ state: "away" })).toContain("/admin/recall/visitors?days=7");
  });
});
