import { shownPlans } from "@/lib/plans";
import { PlanCards } from "./PlanCards";

export function PricingHead() {
  return (
    <section className="hm-dots" style={{ padding: "96px 0 56px", textAlign: "center" }}>
      <div className="hm-wrap" style={{ display: "grid", justifyItems: "center", gap: "18px" }}>
        <span className="hm-eyebrow">
          <i />
          Pricing
        </span>
        <h1
          style={{
            margin: "0",
            maxWidth: "860px",
            fontSize: "60px",
            lineHeight: "1.04",
            letterSpacing: "-.035em",
            fontWeight: "600",
            textWrap: "balance",
          }}
        >
          Free pages, paid plans for tailoring and hiring
        </h1>
        <p style={{ margin: "0", maxWidth: "620px", color: "var(--muted)", fontSize: "19px" }}>
          Your page stays free. Professionals choose Starter, Plus or Elite when they are applying; hiring teams pay
          monthly after a free trial. In naira, through Paystack.
        </p>
        <div
          style={{
            display: "flex",
            gap: "18px",
            flexWrap: "wrap",
            justifyContent: "center",
            color: "var(--muted)",
            fontSize: "14px",
          }}
        >
          <span>Card</span>
          <span>Bank transfer</span>
          <span>USSD</span>
          <span>No auto-renewal</span>
        </div>
      </div>
    </section>
  );
}

export function PricingPlans() {
  return (
    <section style={{ padding: "24px 0 96px" }}>
      <div className="hm-wrap">
        <PlanCards />
      </div>
    </section>
  );
}

export async function PricingCompare() {
  const { free, pro } = await shownPlans();
  return (
    <section style={{ padding: "0 0 96px" }}>
      <div className="hm-wrap" style={{ display: "grid", gap: "28px" }}>
        <h2 style={{ margin: "0", fontSize: "34px", letterSpacing: "-.025em", fontWeight: "600" }}>
          Free and paid, side by side
        </h2>
        <div className="hm-card" style={{ overflow: "hidden", padding: "0" }}>
          <div className="hm-table-scroll" role="region" aria-label="Free and paid plan comparison" tabIndex={0}>
            <table>
              <thead>
                <tr style={{ background: "var(--sunken)" }}>
                  <th scope="col">What you get</th>
                  <th scope="col" className="hm-c">
                    Free
                  </th>
                  <th scope="col" className="hm-c">
                    Starter, Plus and Elite
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Published page with projects, photos and certificates</td>
                  <td className="hm-c">Yes</td>
                  <td className="hm-c">Yes</td>
                </tr>
                <tr>
                  <td>CV download in four layouts</td>
                  <td className="hm-c">Yes</td>
                  <td className="hm-c">Yes</td>
                </tr>
                <tr>
                  <td>Enquiries by email and WhatsApp</td>
                  <td className="hm-c">Yes</td>
                  <td className="hm-c">Yes</td>
                </tr>
                <tr>
                  <td>Found by hiring teams (your choice)</td>
                  <td className="hm-c">Yes</td>
                  <td className="hm-c">Yes</td>
                </tr>
                <tr>
                  <td>AI tailorings a day</td>
                  <td className="hm-c">{free.aiRunsPerDay}</td>
                  <td className="hm-c">
                    <b>{pro.aiRunsPerDay}</b>
                  </td>
                </tr>
                <tr>
                  <td>Tailored CVs you can keep</td>
                  <td className="hm-c">{free.savedCvs}</td>
                  <td className="hm-c">
                    <b>{pro.savedCvs}</b>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PricingFaq() {
  return (
    <section style={{ padding: "96px 0", background: "var(--sunken)" }}>
      <div className="hm-wrap" style={{ display: "grid", gap: "40px" }}>
        <h2 style={{ margin: "0", fontSize: "34px", letterSpacing: "-.025em", fontWeight: "600", textAlign: "center" }}>
          Before you choose
        </h2>
        <div className="hm-stack-sm" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <div className="hm-card" style={{ padding: "24px" }}>
            <b>Do plans renew automatically?</b>
            <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
              No. You pay once: Starter is 7 days, Plus 30 and Elite 90. Nothing is charged again unless you buy again.
            </p>
          </div>
          <div className="hm-card" style={{ padding: "24px" }}>
            <b>Can recruiters see my profile?</b>
            <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
              Only if you turn on &quot;Let recruiters find me&quot;. They never see your private details.
            </p>
          </div>
          <div className="hm-card" style={{ padding: "24px" }}>
            <b>How do I pay?</b>
            <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
              On Paystack&apos;s secure page, by card, bank transfer or USSD. Card details never touch Dosinex.
            </p>
          </div>
          <div className="hm-card" style={{ padding: "24px" }}>
            <b>What happens when a recruiter trial ends?</b>
            <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
              Search pauses until you choose a plan. Your shortlist and notes are kept.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
