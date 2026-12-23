import { shownPlans } from "@/lib/plans";
import Link from "next/link";
import { formatNaira } from "@/content/billing";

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
          Your page stays free. Professionals buy a pass when they are applying; hiring teams pay monthly after a free
          trial. In naira, through Paystack.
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
          <span>No auto-renewal on passes</span>
        </div>
      </div>
    </section>
  );
}

export async function PricingPlans() {
  const { products, recruiter, free, pro, lead, talent } = await shownPlans();
  return (
    <section style={{ padding: "24px 0 96px" }}>
      <div
        className="hm-wrap hm-stack-sm"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: "20px",
          alignItems: "stretch",
        }}
      >
        <article
          className="hm-card"
          style={{ padding: "32px", display: "grid", gridTemplateRows: "auto auto auto 1fr auto", gap: "16px" }}
        >
          <span style={{ color: "var(--muted)", fontSize: "14px", fontWeight: "600" }}>For everyone</span>
          <b style={{ fontSize: "22px" }}>Free</b>
          <div>
            <b style={{ fontSize: "48px", letterSpacing: "-.03em" }}>₦0</b>
            <div style={{ color: "var(--muted)", fontSize: "14px" }}>for good</div>
          </div>
          <div style={{ display: "grid", gap: "10px", alignContent: "start" }}>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Your page, CV downloads and enquiries</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>AI tailoring, {free.aiRunsPerDay} a day</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Keep {free.savedCvs} tailored CVs</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Choose whether hiring teams can find you</span>
            </div>
          </div>
          <Link href="/signup" className="hm-btn hm-btn-ghost">
            Create your page
          </Link>
        </article>
        <article
          className="hm-card"
          style={{
            padding: "32px",
            display: "grid",
            gridTemplateRows: "auto auto auto 1fr auto",
            gap: "16px",
            border: "2px solid var(--brand)",
            boxShadow: "var(--shadow)",
            position: "relative",
          }}
        >
          <span
            className="hm-chip"
            style={{
              position: "absolute",
              top: "-14px",
              left: "32px",
              background: "var(--brand)",
              color: "var(--on-brand)",
            }}
          >
            Most popular
          </span>
          <span style={{ color: "var(--muted)", fontSize: "14px", fontWeight: "600" }}>
            For professionals applying now
          </span>
          <b style={{ fontSize: "22px" }}>Pro pass</b>
          <div>
            <b style={{ fontSize: "48px", letterSpacing: "-.03em" }}>{formatNaira(lead.amountKobo)}</b>
            <div style={{ color: "var(--muted)", fontSize: "14px" }}>for {lead.days} days</div>
            <div style={{ display: "flex", gap: "6px", marginTop: "10px" }}>
              {talent.map((p) => (
                <span
                  key={p.id}
                  className="hm-chip"
                  style={p.id === lead.id ? undefined : { background: "var(--sunken)", color: "var(--muted)" }}
                >
                  {formatNaira(p.amountKobo)} · {p.days} days
                </span>
              ))}
            </div>
          </div>
          <div style={{ display: "grid", gap: "10px", alignContent: "start" }}>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Everything in Free</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Up to {pro.aiRunsPerDay} AI tailorings a day</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Keep {pro.savedCvs} tailored CVs, one per application</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Buying early adds the days on top</span>
            </div>
          </div>
          <Link href="/signup" className="hm-btn hm-btn-primary">
            Create your page
          </Link>
        </article>
        <article
          className="hm-card"
          id="hiring"
          style={{ padding: "32px", display: "grid", gridTemplateRows: "auto auto auto 1fr auto", gap: "16px" }}
        >
          <span style={{ color: "var(--muted)", fontSize: "14px", fontWeight: "600" }}>For hiring teams</span>
          <b style={{ fontSize: "22px" }}>Recruiter</b>
          <div>
            <b style={{ fontSize: "48px", letterSpacing: "-.03em" }}>{formatNaira(products.recruiter_30.amountKobo)}</b>
            <div style={{ color: "var(--muted)", fontSize: "14px" }}>
              a month after a {recruiter.trialDays}-day free trial
            </div>
          </div>
          <div style={{ display: "grid", gap: "10px", alignContent: "start" }}>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Search people who chose to be found</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Evidence and gaps for every match</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Shortlist, compare and keep notes</span>
            </div>
            <div className="hm-tick">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                aria-hidden="true"
              >
                <path d="m5 12 5 5L20 7" />
              </svg>
              <span>Message people directly</span>
            </div>
          </div>
          <Link href="/signup?as=recruiter" className="hm-btn hm-btn-ghost">
            Start hiring
          </Link>
        </article>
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
          Free and Pro, side by side
        </h2>
        <div className="hm-card" style={{ overflow: "hidden", padding: "0" }}>
          <div className="hm-table-scroll" role="region" aria-label="Free and Pro plan comparison" tabIndex={0}>
            <table>
              <thead>
                <tr style={{ background: "var(--sunken)" }}>
                  <th scope="col">What you get</th>
                  <th scope="col" className="hm-c">
                    Free
                  </th>
                  <th scope="col" className="hm-c">
                    Pro pass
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
            <b>Does Pro renew automatically?</b>
            <p style={{ margin: "8px 0 0", color: "var(--muted)" }}>
              No. You pay once for 7, 30 or 90 days. Nothing is charged again unless you buy again.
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
