import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, pricedProducts } from "@dosinex/shared";

const products = pricedProducts(DEFAULT_SETTINGS);
vi.mock("@/lib/plans", () => ({
  shownPlans: async () => ({
    ...DEFAULT_SETTINGS,
    products,
    talent: [products.talent_7, products.talent_30, products.talent_90],
    lead: products.talent_30,
  }),
}));
const { PlanCards } = await import("./PlanCards");

it("opens on professionals, with every plan and both sides' prices in the page", async () => {
  const html = renderToStaticMarkup(await PlanCards());
  const [professionals, recruiters] = html.split('data-side="recruiters"');
  expect(professionals).toContain('data-on="true"');
  expect(recruiters).toContain('data-on="false"');
  for (const said of ["Free", "Starter", "₦1,500", "Plus", "₦3,000", "Elite", "₦7,500"])
    expect(professionals).toContain(said);
  for (const said of ["Free trial", "Recruiter", "₦20,000", "/signup?as=recruiter"]) expect(recruiters).toContain(said);
  // Where the footer's "Recruiter plan" link lands.
  expect(html).toContain('id="hiring"');
});
