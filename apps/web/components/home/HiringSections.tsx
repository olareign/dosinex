import { shownPlans } from "@/lib/plans";
import Link from "next/link";
import { formatNaira } from "@/content/billing";
import { Photo } from "./Photo";

export async function HiringHero() {
  const { products, recruiter } = await shownPlans();
  return (
    <section className="hm-dots" style={{ padding: "80px 0 96px", position: "relative", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: "-20% -10% auto 30%",
          height: "900px",
          background:
            "radial-gradient(50% 50% at 60% 40%, color-mix(in srgb, var(--brand) 16%, transparent), transparent 70%)",
          pointerEvents: "none",
        }}
      />
      <div
        className="hm-wrap hm-stack-sm"
        style={{
          position: "relative",
          display: "grid",
          gridTemplateColumns: "1fr 1.05fr",
          gap: "64px",
          alignItems: "center",
        }}
      >
        <div style={{ display: "grid", gap: "24px" }}>
          <span className="hm-eyebrow">
            <i />
            For hiring teams
          </span>
          <h1
            className="hm-hero-h1"
            style={{
              margin: "0",
              fontSize: "68px",
              lineHeight: "1.02",
              letterSpacing: "-.04em",
              fontWeight: "600",
              textWrap: "balance",
            }}
          >
            Hire from the work, not the keywords.
          </h1>
          <p className="hm-lead" style={{ fontSize: "19px" }}>
            Search professionals in every field by what they have done. Every match comes with its evidence, so your
            time goes on the right conversations.
          </p>
          <div className="hm-stack-sm" style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <Link href="/signup?as=recruiter" className="hm-btn hm-btn-primary" style={{ minHeight: "54px" }}>
              Start hiring
            </Link>
          </div>
          <span style={{ color: "var(--muted)", fontSize: "14.5px" }}>
            Free for {recruiter.trialDays} days, then {formatNaira(products.recruiter_30.amountKobo)} a month. No card
            to start, nothing renews by itself.
          </span>
        </div>
        <div style={{ position: "relative", padding: "0 0 60px 40px" }}>
          <div
            style={{
              borderRadius: "28px",
              overflow: "hidden",
              aspectRatio: "5 / 4",
              boxShadow: "var(--shadow)",
              position: "relative",
            }}
          >
            <Photo src="/stock/people/handshake.jpg" alt="Two people shaking hands across a desk after an interview" />
          </div>
          <div
            className="hm-card"
            style={{
              position: "absolute",
              left: "0",
              bottom: "0",
              width: "78%",
              padding: "18px",
              display: "grid",
              gap: "12px",
              boxShadow: "var(--shadow)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "10px 14px",
                border: "1px solid var(--rule)",
                borderRadius: "12px",
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="var(--brand)"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <span style={{ fontWeight: "500", fontSize: "14.5px" }}>Backend engineer in Lagos, payments</span>
            </div>
            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
              <span className="hm-chip">Node.js</span>
              <span className="hm-chip">Payments</span>
              <span className="hm-chip">Lagos</span>
              <span className="hm-chip hm-chip-plain">5+ years</span>
            </div>
            <span style={{ fontSize: "13px", color: "var(--muted)" }}>
              The assistant turned your request into these filters. Adjust them if it misread you.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HiringSteps() {
  return (
    <section className="hm-sec" style={{ background: "var(--sunken)" }}>
      <div className="hm-wrap" style={{ display: "grid", gap: "56px" }}>
        <div className="hm-center">
          <span className="hm-eyebrow">
            <i />
            How sourcing works
          </span>
          <h2 className="hm-h2">Three steps from a brief to a shortlist</h2>
        </div>
        <ol
          className="hm-stack-sm"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: "24px",
            margin: "0",
            padding: "0",
            listStyle: "none",
          }}
        >
          <li className="hm-card" style={{ padding: "28px", display: "grid", gap: "12px", alignContent: "start" }}>
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                background: "var(--brand)",
                color: "var(--on-brand)",
                fontWeight: "700",
              }}
            >
              1
            </span>
            <h3 style={{ margin: "0", fontSize: "21px", fontWeight: "600" }}>Describe who you need</h3>
            <p style={{ margin: "0", color: "var(--muted)" }}>
              In plain words, the way you would brief a colleague. Skills, place and years become filters you can
              adjust.
            </p>
          </li>
          <li className="hm-card" style={{ padding: "28px", display: "grid", gap: "12px", alignContent: "start" }}>
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                background: "var(--brand)",
                color: "var(--on-brand)",
                fontWeight: "700",
              }}
            >
              2
            </span>
            <h3 style={{ margin: "0", fontSize: "21px", fontWeight: "600" }}>Check the evidence</h3>
            <p style={{ margin: "0", color: "var(--muted)" }}>
              Each match shows where on the person&apos;s page the proof is, and what the page does not show.
            </p>
          </li>
          <li className="hm-card" style={{ padding: "28px", display: "grid", gap: "12px", alignContent: "start" }}>
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                background: "var(--brand)",
                color: "var(--on-brand)",
                fontWeight: "700",
              }}
            >
              3
            </span>
            <h3 style={{ margin: "0", fontSize: "21px", fontWeight: "600" }}>Shortlist and reach out</h3>
            <p style={{ margin: "0", color: "var(--muted)" }}>
              Save people with notes, compare them side by side, and send a message they can answer.
            </p>
          </li>
        </ol>
      </div>
    </section>
  );
}

export function HiringResults() {
  return (
    <section className="hm-sec">
      <div
        className="hm-wrap hm-stack-sm"
        style={{ display: "grid", gridTemplateColumns: "1fr 1.15fr", gap: "64px", alignItems: "start" }}
      >
        <div style={{ display: "grid", gap: "22px", position: "sticky", top: "24px" }}>
          <span className="hm-eyebrow">
            <i />
            Search results
          </span>
          <h2 className="hm-h2">Every match explains itself</h2>
          <p className="hm-lead">
            People are ordered by how much of your request their page shows, and each match lists the evidence and the
            gaps.
          </p>
          <div style={{ display: "grid", gap: "18px", marginTop: "8px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: "14px" }}>
              <span className="hm-ico">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </span>
              <div>
                <b>Only people who chose to be found</b>
                <p style={{ margin: "2px 0 0", color: "var(--muted)" }}>
                  Discovery is off until a professional switches it on.
                </p>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: "14px" }}>
              <span className="hm-ico">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </span>
              <div>
                <b>A first message, drafted for you</b>
                <p style={{ margin: "2px 0 0", color: "var(--muted)" }}>
                  Mentions their real work. You edit it and confirm before it is sent.
                </p>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "44px 1fr", gap: "14px" }}>
              <span className="hm-ico">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
                </svg>
              </span>
              <div>
                <b>Shortlist up to 200 people</b>
                <p style={{ margin: "2px 0 0", color: "var(--muted)" }}>Private notes and a side-by-side comparison.</p>
              </div>
            </div>
          </div>
        </div>
        <div style={{ display: "grid", gap: "16px" }}>
          <article className="hm-card" style={{ padding: "22px", display: "grid", gap: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  background: "var(--soft)",
                  color: "var(--soft-ink)",
                  fontWeight: "700",
                }}
              >
                TB
              </span>
              <div style={{ flex: "1" }}>
                <b style={{ fontSize: "17px" }}>Tolu B.</b>
                <div style={{ color: "var(--muted)", fontSize: "14px" }}>Backend engineer, payments. Lagos, 6 yrs.</div>
              </div>
              <span
                className="hm-chip"
                style={{ background: "color-mix(in srgb, var(--ok) 14%, transparent)", color: "var(--ok)" }}
              >
                Open to work
              </span>
            </div>
            <div style={{ display: "grid", gap: "7px" }}>
              <div className="hm-tick" style={{ fontSize: "14px" }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5L20 7" />
                </svg>
                <span>
                  <b>Node.js</b> listed as a key skill
                </span>
              </div>
              <div className="hm-tick" style={{ fontSize: "14px" }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5L20 7" />
                </svg>
                <span>
                  <b>Payments</b> in the work on Collections API
                </span>
              </div>
              <div className="hm-tick" style={{ fontSize: "14px" }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5L20 7" />
                </svg>
                <span>
                  <b>Lagos</b> based there
                </span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <span className="hm-btn hm-btn-ghost" style={{ minHeight: "42px", fontSize: "14px" }}>
                View page
              </span>
              <span className="hm-btn hm-btn-primary" style={{ minHeight: "42px", fontSize: "14px" }}>
                Save
              </span>
            </div>
          </article>
          <article className="hm-card" style={{ padding: "22px", display: "grid", gap: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  background: "var(--soft)",
                  color: "var(--soft-ink)",
                  fontWeight: "700",
                }}
              >
                AO
              </span>
              <div style={{ flex: "1" }}>
                <b style={{ fontSize: "17px" }}>Amaka O.</b>
                <div style={{ color: "var(--muted)", fontSize: "14px" }}>Product designer. Lagos, 4 yrs.</div>
              </div>
              <span
                className="hm-chip"
                style={{ background: "color-mix(in srgb, var(--ok) 14%, transparent)", color: "var(--ok)" }}
              >
                Open to remote
              </span>
            </div>
            <div style={{ display: "grid", gap: "7px" }}>
              <div className="hm-tick" style={{ fontSize: "14px" }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5L20 7" />
                </svg>
                <span>
                  <b>Lagos</b> based there
                </span>
              </div>
              <div className="hm-tick hm-miss" style={{ fontSize: "14px" }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                </svg>
                <span>
                  <b>Node.js</b> not shown on the page
                </span>
              </div>
              <div className="hm-tick hm-miss" style={{ fontSize: "14px" }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                </svg>
                <span>
                  <b>Payments</b> not shown on the page
                </span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <span className="hm-btn hm-btn-ghost" style={{ minHeight: "42px", fontSize: "14px" }}>
                View page
              </span>
              <span className="hm-btn hm-btn-ghost" style={{ minHeight: "42px", fontSize: "14px" }}>
                Save
              </span>
            </div>
          </article>
          <span style={{ textAlign: "center", color: "var(--muted)", fontSize: "13px" }}>
            Example people, made up for this site. Real pages are written by the professionals themselves.
          </span>
        </div>
      </div>
    </section>
  );
}

export async function HiringTrust() {
  const { products, recruiter } = await shownPlans();
  return (
    <section
      className="hm-sec"
      style={{ background: "linear-gradient(160deg, var(--deep1), var(--deep2))", color: "#fff" }}
    >
      <div
        className="hm-wrap hm-stack-sm"
        style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "56px", alignItems: "center" }}
      >
        <div style={{ display: "grid", gap: "18px" }}>
          <h2 className="hm-h2" style={{ color: "#fff" }}>
            What you can rely on, and what you cannot
          </h2>
          <p className="hm-lead" style={{ color: "rgba(255,255,255,.82)" }}>
            Pages are written by the professionals. Dosinex shows you where the evidence is; it does not certify it. Who
            you contact and hire is always your call.
          </p>
        </div>
        <div className="hm-card" style={{ padding: "32px", display: "grid", gap: "14px", color: "var(--ink)" }}>
          <span style={{ color: "var(--muted)", fontSize: "14px", fontWeight: "600" }}>Recruiter</span>
          <div>
            <b style={{ fontSize: "44px", letterSpacing: "-.03em" }}>{formatNaira(products.recruiter_30.amountKobo)}</b>{" "}
            <span style={{ color: "var(--muted)" }}>a month</span>
          </div>
          <span style={{ color: "var(--muted)", fontSize: "14.5px" }}>
            After a {recruiter.trialDays}-day free trial. Your shortlist is kept if you stop.
          </span>
          <Link href="/signup?as=recruiter" className="hm-btn hm-btn-primary">
            Start hiring
          </Link>
          <span style={{ color: "var(--muted)", fontSize: "13.5px", textAlign: "center" }}>
            Need several recruiters on one account? Email us for a team plan.
          </span>
        </div>
      </div>
    </section>
  );
}
