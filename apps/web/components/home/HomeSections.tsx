import Link from "next/link";
import { formatNaira, PRODUCTS } from "@/content/billing";
import { Photo } from "./Photo";

export function HomeHero() {
  return (
    <section className="hm-dots" style={{ padding: "72px 0 0", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: "-10% -10% auto -10%",
          height: "900px",
          background:
            "radial-gradient(60% 50% at 50% 35%, color-mix(in srgb, var(--brand) 18%, transparent), transparent 70%)",
          pointerEvents: "none",
        }}
      />
      <div className="hm-wrap hm-center" style={{ position: "relative", gap: "24px" }}>
        <span className="hm-pill">
          <b>New</b> Get found by hiring teams
        </span>
        <h1
          className="hm-hero-h1"
          style={{
            margin: "0",
            maxWidth: "980px",
            fontSize: "84px",
            lineHeight: "1",
            letterSpacing: "-.045em",
            fontWeight: "600",
            textWrap: "balance",
          }}
        >
          Show your work. <span style={{ color: "var(--brand)" }}>Get found for it.</span>
        </h1>
        <p className="hm-lead" style={{ maxWidth: "640px", fontSize: "20px" }}>
          One page for your projects, experience and certificates, and a CV you can tailor to any job. Hiring teams find
          you by what you have actually done.
        </p>
        <div
          className="hm-stack-sm"
          style={{ display: "flex", gap: "12px", flexWrap: "wrap", justifyContent: "center", width: "100%" }}
        >
          <Link href="/signup" className="hm-btn hm-btn-primary" style={{ minHeight: "54px", fontSize: "16px" }}>
            Create your page, free{" "}
            <span className="hm-arrow">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path d="M7 17 17 7M8 7h9v9" />
              </svg>
            </span>
          </Link>
          <Link
            href="/signup?as=recruiter"
            className="hm-btn hm-btn-ghost"
            style={{ minHeight: "54px", fontSize: "16px" }}
          >
            I&apos;m hiring
          </Link>
        </div>
        <ul
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "8px 22px",
            margin: "0",
            padding: "0",
            listStyle: "none",
            color: "var(--muted)",
            fontSize: "14.5px",
          }}
        >
          <li style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--ok)"
              strokeWidth="2.6"
              aria-hidden="true"
            >
              <path d="m5 12 5 5L20 7" />
            </svg>
            Free page, no card
          </li>
          <li style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--ok)"
              strokeWidth="2.6"
              aria-hidden="true"
            >
              <path d="m5 12 5 5L20 7" />
            </svg>
            Any profession
          </li>
          <li style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--ok)"
              strokeWidth="2.6"
              aria-hidden="true"
            >
              <path d="m5 12 5 5L20 7" />
            </svg>
            You choose who finds you
          </li>
        </ul>
      </div>
      <div className="hm-wrap hm-stage" style={{ position: "relative", marginTop: "64px", height: "860px" }}>
        <div
          className="hm-card hm-stage-card"
          style={{
            position: "absolute",
            left: "50%",
            top: "0",
            transform: "translateX(-50%)",
            width: "640px",
            maxWidth: "calc(100% - 32px)",
            borderRadius: "28px 28px 0 0",
            overflow: "hidden",
            boxShadow: "var(--shadow)",
            borderBottom: "0",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "12px 16px",
              borderBottom: "1px solid var(--hair)",
              background: "var(--sunken)",
            }}
          >
            <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "var(--rule)" }} />
            <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "var(--rule)" }} />
            <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "var(--rule)" }} />
            <span
              style={{
                marginLeft: "12px",
                flex: "1",
                padding: "5px 12px",
                borderRadius: "8px",
                background: "var(--raised)",
                color: "var(--muted)",
                fontSize: "12.5px",
              }}
            >
              dosinex.com/<b style={{ color: "var(--ink)" }}>chidi</b>
            </span>
            <span className="hm-chip" style={{ fontSize: "11px" }}>
              Example page
            </span>
          </div>
          <div
            className="hm-stage-grid"
            style={{ display: "grid", gridTemplateColumns: "220px 1fr", minHeight: "800px" }}
          >
            <div className="hm-stage-photo" style={{ position: "relative" }}>
              <Photo src="/stock/people/engineer.jpg" alt="A civil engineer in a yellow hard hat at a building site" />
            </div>
            <div style={{ padding: "28px", display: "grid", gap: "14px", alignContent: "start" }}>
              <span
                className="hm-chip"
                style={{
                  justifySelf: "start",
                  background: "color-mix(in srgb, var(--ok) 14%, transparent)",
                  color: "var(--ok)",
                }}
              >
                Open to contract work
              </span>
              <div>
                <b style={{ fontSize: "24px", letterSpacing: "-.02em" }}>Chidi O.</b>
                <div style={{ color: "var(--muted)", fontSize: "14.5px" }}>
                  Civil engineer, roads and drainage. Enugu, 9 years.
                </div>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <span className="hm-chip hm-chip-plain">Site supervision</span>
                <span className="hm-chip hm-chip-plain">Road construction</span>
                <span className="hm-chip hm-chip-plain">AutoCAD</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", marginTop: "4px" }}>
                <div style={{ padding: "10px", borderRadius: "12px", background: "var(--sunken)" }}>
                  <b style={{ fontSize: "20px", letterSpacing: "-.02em" }}>9</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>years</div>
                </div>
                <div style={{ padding: "10px", borderRadius: "12px", background: "var(--sunken)" }}>
                  <b style={{ fontSize: "20px", letterSpacing: "-.02em" }}>14</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>projects</div>
                </div>
                <div style={{ padding: "10px", borderRadius: "12px", background: "var(--sunken)" }}>
                  <b style={{ fontSize: "20px", letterSpacing: "-.02em" }}>3</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>certificates</div>
                </div>
              </div>
              <b style={{ fontSize: "13px", color: "var(--muted)", fontWeight: "600", marginTop: "4px" }}>Projects</b>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div style={{ display: "grid", gap: "6px" }}>
                  <div style={{ position: "relative", aspectRatio: "4 / 3", borderRadius: "12px", overflow: "hidden" }}>
                    <Photo src="/stock/people/road.jpg" alt="A paving crew laying a road surface" />
                    <span
                      className="hm-chip"
                      style={{
                        position: "absolute",
                        left: "8px",
                        top: "8px",
                        fontSize: "11px",
                        background: "var(--raised)",
                        color: "var(--ink)",
                      }}
                    >
                      2023
                    </span>
                  </div>
                  <b style={{ fontSize: "13px" }}>Road rehabilitation, 6.2 km</b>
                  <span style={{ fontSize: "12px", color: "var(--muted)", marginTop: "-4px" }}>
                    Lead site engineer, Enugu State
                  </span>
                </div>
                <div style={{ display: "grid", gap: "6px" }}>
                  <div style={{ position: "relative", aspectRatio: "4 / 3", borderRadius: "12px", overflow: "hidden" }}>
                    <Photo src="/stock/people/drain.jpg" alt="An excavator on a road widening site" />
                    <span
                      className="hm-chip"
                      style={{
                        position: "absolute",
                        left: "8px",
                        top: "8px",
                        fontSize: "11px",
                        background: "var(--raised)",
                        color: "var(--ink)",
                      }}
                    >
                      2021
                    </span>
                  </div>
                  <b style={{ fontSize: "13px" }}>Culvert and side drains</b>
                  <span style={{ fontSize: "12px", color: "var(--muted)", marginTop: "-4px" }}>
                    Site engineer, Awka
                  </span>
                </div>
              </div>
              <b style={{ fontSize: "13px", color: "var(--muted)", fontWeight: "600", marginTop: "4px" }}>
                Experience and proof
              </b>
              <div style={{ display: "grid", gap: "8px", fontSize: "13px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                  <span>
                    <b>Lead site engineer</b>
                    <span style={{ color: "var(--muted)" }}>· Enugu State Roads</span>
                  </span>
                  <span style={{ color: "var(--muted)" }}>2021 to now</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                  <span>
                    <b>Site engineer</b>
                    <span style={{ color: "var(--muted)" }}>· Awka Civil Works</span>
                  </span>
                  <span style={{ color: "var(--muted)" }}>2017 to 2021</span>
                </div>
                <div
                  style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--ok)", fontWeight: "600" }}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    aria-hidden="true"
                  >
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                  <span>COREN registered engineer, certificate scan attached</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: "8px", marginTop: "6px" }}>
                <span
                  className="hm-btn hm-btn-primary"
                  style={{ minHeight: "40px", fontSize: "13.5px", padding: "0 16px" }}
                >
                  Message Chidi
                </span>
                <span
                  className="hm-btn hm-btn-ghost"
                  style={{ minHeight: "40px", fontSize: "13.5px", padding: "0 16px" }}
                >
                  Download CV
                </span>
              </div>
            </div>
          </div>
        </div>
        <div
          className="hm-card hm-hide-sm"
          style={{
            position: "absolute",
            left: "32px",
            top: "70px",
            width: "300px",
            padding: "18px",
            display: "grid",
            gap: "12px",
            transform: "rotate(-4deg)",
            boxShadow: "var(--shadow)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: "34px",
                height: "34px",
                borderRadius: "10px",
                background: "var(--soft)",
                color: "var(--soft-ink)",
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </span>
            <b style={{ fontSize: "14px" }}>A hiring team searched</b>
          </div>
          <div
            style={{
              padding: "10px 12px",
              border: "1px solid var(--rule)",
              borderRadius: "12px",
              fontSize: "13.5px",
              fontWeight: "500",
            }}
          >
            Site engineer, roads, 5+ years
          </div>
          <div style={{ display: "grid", gap: "6px", fontSize: "13px" }}>
            <div className="hm-tick" style={{ fontSize: "13px" }}>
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
                <b>Roads</b> in project Road rehabilitation
              </span>
            </div>
            <div className="hm-tick" style={{ fontSize: "13px" }}>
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
                <b>9 years</b> of experience
              </span>
            </div>
          </div>
        </div>
        <div
          className="hm-card hm-hide-sm"
          style={{
            position: "absolute",
            left: "40px",
            top: "400px",
            width: "300px",
            padding: "18px",
            display: "grid",
            gap: "10px",
            transform: "rotate(3deg)",
            boxShadow: "var(--shadow)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: "34px",
                height: "34px",
                borderRadius: "10px",
                background: "var(--soft)",
                color: "var(--soft-ink)",
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M3 21l9-9M12.2 6.2 11 5" />
              </svg>
            </span>
            <b style={{ fontSize: "14px" }}>CV tailored to a job</b>
          </div>
          <div
            style={{
              display: "grid",
              gap: "5px",
              padding: "12px",
              border: "1px solid var(--hair)",
              borderRadius: "12px",
              background: "var(--paper)",
              fontSize: "11.5px",
              lineHeight: "1.45",
            }}
          >
            <b style={{ fontSize: "13px" }}>Chidi O.</b>
            <span style={{ color: "var(--brand)", fontWeight: "600" }}>Site Engineer, Roads and Drainage</span>
            <span style={{ color: "var(--muted)" }}>
              Led the 6.2 km rehabilitation of an urban arterial road, supervising a crew of 40 and handing over two
              weeks early.
            </span>
            <b style={{ marginTop: "2px" }}>Experience</b>
            <span style={{ color: "var(--muted)" }}>Lead site engineer, Enugu State Roads, 2021 to now</span>
            <span style={{ color: "var(--muted)" }}>
              Ran compaction tests and drainage works across 3 road sections.
            </span>
          </div>
          <div style={{ display: "flex", gap: "6px" }}>
            <span className="hm-chip">Matches: site engineer</span>
            <span className="hm-chip hm-chip-plain">4 of 5 skills</span>
          </div>
        </div>
        <div
          className="hm-card hm-hide-sm"
          style={{
            position: "absolute",
            right: "40px",
            top: "90px",
            width: "280px",
            padding: "18px",
            display: "grid",
            gap: "12px",
            transform: "rotate(4deg)",
            boxShadow: "var(--shadow)",
            background: "var(--deep2)",
            borderColor: "transparent",
            color: "#fff",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              style={{
                display: "grid",
                placeItems: "center",
                width: "34px",
                height: "34px",
                borderRadius: "10px",
                background: "rgba(255,255,255,.14)",
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m3 7 9 6 9-6" />
              </svg>
            </span>
            <b style={{ fontSize: "14px" }}>New enquiry</b>
            <span
              style={{ marginLeft: "auto", width: "8px", height: "8px", borderRadius: "50%", background: "#a7f3c7" }}
            />
          </div>
          <div style={{ fontSize: "13.5px", color: "rgba(255,255,255,.85)" }}>
            &quot;We have a drainage contract in Abuja. Are you available in March?&quot;
          </div>
          <span style={{ fontSize: "12px", color: "rgba(255,255,255,.6)" }}>From a hiring team, via your page</span>
        </div>
        <div
          className="hm-card hm-hide-sm"
          style={{
            position: "absolute",
            right: "56px",
            top: "420px",
            width: "260px",
            padding: "18px",
            display: "grid",
            gap: "8px",
            transform: "rotate(-3deg)",
            boxShadow: "var(--shadow)",
          }}
        >
          <b style={{ fontSize: "14px" }}>Page views, last 7 days</b>
          <b style={{ fontSize: "30px", letterSpacing: "-.02em" }}>248</b>
          <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", height: "56px" }}>
            <span style={{ flex: "1", height: "30%", borderRadius: "4px", background: "var(--soft)" }} />
            <span style={{ flex: "1", height: "45%", borderRadius: "4px", background: "var(--soft)" }} />
            <span style={{ flex: "1", height: "38%", borderRadius: "4px", background: "var(--soft)" }} />
            <span style={{ flex: "1", height: "60%", borderRadius: "4px", background: "var(--soft)" }} />
            <span style={{ flex: "1", height: "52%", borderRadius: "4px", background: "var(--soft)" }} />
            <span style={{ flex: "1", height: "78%", borderRadius: "4px", background: "var(--brand)" }} />
            <span style={{ flex: "1", height: "90%", borderRadius: "4px", background: "var(--brand)" }} />
          </div>
        </div>
      </div>
    </section>
  );
}

export function HomeStrip() {
  return (
    <div
      style={{ borderTop: "1px solid var(--hair)", borderBottom: "1px solid var(--hair)", background: "var(--raised)" }}
    >
      <div
        className="hm-wrap"
        style={{ display: "flex", alignItems: "center", gap: "28px", minHeight: "76px", overflow: "hidden" }}
      >
        <b style={{ flex: "none", fontSize: "14px", color: "var(--muted)", fontWeight: "600" }}>Made for everyone</b>
        <div
          style={{
            display: "flex",
            gap: "36px",
            fontSize: "18px",
            fontWeight: "600",
            color: "var(--muted)",
            whiteSpace: "nowrap",
            opacity: ".85",
          }}
        >
          <span>Engineers</span>
          <span>Accountants</span>
          <span>Nurses</span>
          <span>Designers</span>
          <span>Students</span>
          <span>Freelancers</span>
          <span>Consultants</span>
          <span>Hiring teams</span>
        </div>
      </div>
    </div>
  );
}

export function HomeExamples() {
  return (
    <section className="hm-sec" style={{ paddingBottom: "0" }}>
      <div className="hm-wrap" style={{ display: "grid", gap: "48px" }}>
        <div className="hm-center">
          <span className="hm-eyebrow">
            <i />
            One page, any profession
          </span>
          <h2 className="hm-h2" style={{ maxWidth: "760px" }}>
            What your page can look like
          </h2>
          <p className="hm-lead">Three example pages, made up for this site. Yours is built from your own work.</p>
        </div>
        <div
          className="hm-stack-sm"
          style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "24px" }}
        >
          <article className="hm-card" style={{ overflow: "hidden", display: "grid", gridTemplateRows: "190px auto" }}>
            <div style={{ position: "relative" }}>
              <Photo src="/stock/people/road.jpg" alt="A paving crew laying a road surface" />
              <span
                className="hm-chip"
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "14px",
                  background: "var(--raised)",
                  color: "var(--ink)",
                }}
              >
                Example page
              </span>
            </div>
            <div style={{ padding: "22px", display: "grid", gap: "14px", alignContent: "start" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: "44px",
                    height: "44px",
                    borderRadius: "50%",
                    background: "var(--soft)",
                    color: "var(--soft-ink)",
                    fontWeight: "700",
                  }}
                >
                  CO
                </span>
                <div style={{ flex: "1" }}>
                  <b style={{ fontSize: "17px" }}>Chidi O.</b>
                  <div style={{ color: "var(--muted)", fontSize: "14px" }}>Civil engineer, Enugu</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <span className="hm-chip hm-chip-plain">Roads</span>
                <span className="hm-chip hm-chip-plain">Drainage</span>
                <span className="hm-chip hm-chip-plain">AutoCAD</span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "8px",
                  padding: "12px",
                  borderRadius: "14px",
                  background: "var(--sunken)",
                }}
              >
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>9</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>years</div>
                </div>
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>14</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>projects</div>
                </div>
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>3</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>certificates</div>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "var(--ok)",
                  fontSize: "13.5px",
                  fontWeight: "600",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5L20 7" />
                </svg>
                <span>COREN registration, scan attached</span>
              </div>
            </div>
          </article>
          <article className="hm-card" style={{ overflow: "hidden", display: "grid", gridTemplateRows: "190px auto" }}>
            <div style={{ position: "relative" }}>
              <Photo src="/stock/people/ledger.jpg" alt="A calculator and printed charts on an office desk" />
              <span
                className="hm-chip"
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "14px",
                  background: "var(--raised)",
                  color: "var(--ink)",
                }}
              >
                Example page
              </span>
            </div>
            <div style={{ padding: "22px", display: "grid", gap: "14px", alignContent: "start" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: "44px",
                    height: "44px",
                    borderRadius: "50%",
                    background: "var(--soft)",
                    color: "var(--soft-ink)",
                    fontWeight: "700",
                  }}
                >
                  NE
                </span>
                <div style={{ flex: "1" }}>
                  <b style={{ fontSize: "17px" }}>Ngozi E.</b>
                  <div style={{ color: "var(--muted)", fontSize: "14px" }}>Chartered accountant, Abuja</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <span className="hm-chip hm-chip-plain">IFRS</span>
                <span className="hm-chip hm-chip-plain">Audit</span>
                <span className="hm-chip hm-chip-plain">Tax</span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "8px",
                  padding: "12px",
                  borderRadius: "14px",
                  background: "var(--sunken)",
                }}
              >
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>7</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>years</div>
                </div>
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>22</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>audits</div>
                </div>
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>2</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>certificates</div>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "var(--ok)",
                  fontSize: "13.5px",
                  fontWeight: "600",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5L20 7" />
                </svg>
                <span>ICAN membership, scan attached</span>
              </div>
            </div>
          </article>
          <article className="hm-card" style={{ overflow: "hidden", display: "grid", gridTemplateRows: "190px auto" }}>
            <div style={{ position: "relative" }}>
              <Photo src="/stock/people/charts.jpg" alt="A phone calculator and printed charts beside a laptop" />
              <span
                className="hm-chip"
                style={{
                  position: "absolute",
                  left: "14px",
                  top: "14px",
                  background: "var(--raised)",
                  color: "var(--ink)",
                }}
              >
                Example page
              </span>
            </div>
            <div style={{ padding: "22px", display: "grid", gap: "14px", alignContent: "start" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <span
                  style={{
                    display: "grid",
                    placeItems: "center",
                    width: "44px",
                    height: "44px",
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
                  <div style={{ color: "var(--muted)", fontSize: "14px" }}>Financial analyst, Lagos</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <span className="hm-chip hm-chip-plain">Modelling</span>
                <span className="hm-chip hm-chip-plain">Excel</span>
                <span className="hm-chip hm-chip-plain">Reporting</span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "8px",
                  padding: "12px",
                  borderRadius: "14px",
                  background: "var(--sunken)",
                }}
              >
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>5</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>years</div>
                </div>
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>9</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>models</div>
                </div>
                <div>
                  <b style={{ fontSize: "18px", letterSpacing: "-.02em" }}>4</b>
                  <div style={{ fontSize: "12px", color: "var(--muted)" }}>certificates</div>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "var(--ok)",
                  fontSize: "13.5px",
                  fontWeight: "600",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="m5 12 5 5L20 7" />
                </svg>
                <span>CFA Level II result attached</span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

export function HomeTwoSides() {
  return (
    <section className="hm-sec">
      <div className="hm-wrap" style={{ display: "grid", gap: "56px" }}>
        <div className="hm-center">
          <span className="hm-eyebrow">
            <i />
            Two sides, one place
          </span>
          <h2 className="hm-h2" style={{ maxWidth: "760px" }}>
            Professionals show their work. Hiring teams find it.
          </h2>
          <p className="hm-lead">
            The page you build is the same page a recruiter reads, with the evidence beside every match.
          </p>
        </div>
        <div className="hm-stack-sm" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
          <article className="hm-card" style={{ overflow: "hidden", display: "grid", gridTemplateRows: "300px 1fr" }}>
            <div style={{ position: "relative" }}>
              <Photo src="/stock/people/freelancer.jpg" alt="A freelancer working on a laptop by a window" />
              <span
                className="hm-chip"
                style={{
                  position: "absolute",
                  left: "20px",
                  bottom: "20px",
                  background: "var(--raised)",
                  color: "var(--ink)",
                  boxShadow: "var(--shadow-sm)",
                }}
              >
                For professionals
              </span>
            </div>
            <div style={{ padding: "32px", display: "grid", gap: "18px", alignContent: "start" }}>
              <h3
                style={{
                  margin: "0",
                  fontSize: "28px",
                  lineHeight: "1.15",
                  letterSpacing: "-.025em",
                  fontWeight: "600",
                }}
              >
                A page that proves your work, and a CV for every job
              </h3>
              <div style={{ display: "grid", gap: "12px" }}>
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
                  <span>
                    <b>Projects with proof.</b> Your role, dates, photos and links; certificates with scans.
                  </span>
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
                  <span>
                    <b>Tailored in a minute.</b> Paste a job; AI rewrites your CV from what is on your page.
                  </span>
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
                  <span>
                    <b>Found when you want.</b> Switch on discovery and recruiters can reach you.
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "4px" }}>
                <Link href="/signup" className="hm-btn hm-btn-primary">
                  Create your page, free
                </Link>
                <Link href="/product" className="hm-btn hm-btn-ghost">
                  What you get
                </Link>
              </div>
            </div>
          </article>
          <article
            className="hm-card"
            style={{
              overflow: "hidden",
              display: "grid",
              gridTemplateRows: "300px 1fr",
              background: "linear-gradient(160deg, var(--deep1), var(--deep2))",
              borderColor: "transparent",
              color: "#fff",
            }}
          >
            <div style={{ position: "relative" }}>
              <Photo
                src="/stock/people/handshake.jpg"
                alt="Two people shaking hands across a desk after an interview"
              />
              <span
                className="hm-chip"
                style={{ position: "absolute", left: "20px", bottom: "20px", background: "#fff", color: "#312e81" }}
              >
                For hiring teams
              </span>
            </div>
            <div style={{ padding: "32px", display: "grid", gap: "18px", alignContent: "start" }}>
              <h3
                style={{
                  margin: "0",
                  fontSize: "28px",
                  lineHeight: "1.15",
                  letterSpacing: "-.025em",
                  fontWeight: "600",
                }}
              >
                Find people by the work they have actually done
              </h3>
              <div style={{ display: "grid", gap: "12px", color: "rgba(255,255,255,.85)", fontSize: "15px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "20px 1fr", gap: "10px" }}>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#a7f3c7"
                    strokeWidth="2.6"
                    aria-hidden="true"
                    style={{ marginTop: "3px" }}
                  >
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                  <span>
                    <b style={{ color: "#fff" }}>Ask in plain words.</b> &quot;Accountant in Abuja, IFRS, 5 years.&quot;
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "20px 1fr", gap: "10px" }}>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#a7f3c7"
                    strokeWidth="2.6"
                    aria-hidden="true"
                    style={{ marginTop: "3px" }}
                  >
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                  <span>
                    <b style={{ color: "#fff" }}>See the evidence.</b> Which project, role or certificate, and what is
                    missing.
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "20px 1fr", gap: "10px" }}>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#a7f3c7"
                    strokeWidth="2.6"
                    aria-hidden="true"
                    style={{ marginTop: "3px" }}
                  >
                    <path d="m5 12 5 5L20 7" />
                  </svg>
                  <span>
                    <b style={{ color: "#fff" }}>Shortlist and message.</b> Notes, side-by-side compare, direct
                    messages.
                  </span>
                </div>
              </div>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "4px" }}>
                <Link href="/signup?as=recruiter" className="hm-btn hm-btn-white">
                  Start a 14-day free trial
                </Link>
                <Link href="/hiring" className="hm-btn hm-btn-outline-white">
                  How it works
                </Link>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

export function HomeHow() {
  return (
    <section className="hm-sec hm-dots" style={{ backgroundColor: "var(--sunken)" }}>
      <div className="hm-wrap" style={{ display: "grid", gap: "56px" }}>
        <div className="hm-center">
          <span className="hm-eyebrow">
            <i />
            How it works
          </span>
          <h2 className="hm-h2">From scattered files to one page in an afternoon</h2>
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
          <li
            className="hm-card"
            style={{ padding: "28px", display: "grid", gridTemplateRows: "auto auto 1fr auto", gap: "14px" }}
          >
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
            <h3 style={{ margin: "0", fontSize: "21px", fontWeight: "600", letterSpacing: "-.015em" }}>
              Add your work
            </h3>
            <p style={{ margin: "0", color: "var(--muted)" }}>
              Start from your CV or a few short questions. Projects, roles and certificates, each with its proof.
            </p>
            <div
              style={{
                display: "grid",
                gap: "8px",
                padding: "14px",
                borderRadius: "14px",
                background: "var(--sunken)",
                fontSize: "13px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <b>CV imported</b>
                <span style={{ color: "var(--ok)", fontWeight: "600" }}>12 details found</span>
              </div>
              <div style={{ height: "6px", borderRadius: "3px", background: "var(--hair)" }}>
                <div style={{ width: "80%", height: "100%", borderRadius: "3px", background: "var(--brand)" }} />
              </div>
              <div style={{ display: "grid", gap: "6px", marginTop: "2px" }}>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <span style={{ color: "var(--ok)" }}>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      aria-hidden="true"
                    >
                      <path d="m5 12 5 5L20 7" />
                    </svg>
                  </span>
                  <span>
                    <b>Experience</b> · Lead site engineer, 2021 to now
                  </span>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <span style={{ color: "var(--ok)" }}>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      aria-hidden="true"
                    >
                      <path d="m5 12 5 5L20 7" />
                    </svg>
                  </span>
                  <span>
                    <b>Project</b> · Road rehabilitation, 6.2 km
                  </span>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <span style={{ color: "var(--ok)" }}>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      aria-hidden="true"
                    >
                      <path d="m5 12 5 5L20 7" />
                    </svg>
                  </span>
                  <span>
                    <b>Certificate</b> · COREN registration
                  </span>
                </div>
              </div>
            </div>
          </li>
          <li
            className="hm-card"
            style={{ padding: "28px", display: "grid", gridTemplateRows: "auto auto 1fr auto", gap: "14px" }}
          >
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
            <h3 style={{ margin: "0", fontSize: "21px", fontWeight: "600", letterSpacing: "-.015em" }}>
              Tailor your CV to each job
            </h3>
            <p style={{ margin: "0", color: "var(--muted)" }}>
              Paste the job. Your headline, summary and experience are reworded around it, with nothing made up.
            </p>
            <div
              style={{
                display: "grid",
                gap: "8px",
                padding: "14px",
                borderRadius: "14px",
                background: "var(--sunken)",
                fontSize: "13px",
              }}
            >
              <div style={{ color: "var(--muted)" }}>Job: Finance officer, Lagos</div>
              <div style={{ display: "grid", gap: "2px" }}>
                <span style={{ color: "var(--muted)", textDecoration: "line-through" }}>
                  Accountant with audit experience
                </span>
                <b>Accountant for IFRS reporting and audit support</b>
              </div>
              <div>
                <span style={{ color: "var(--muted)" }}>Matches the job</span>{" "}
                <span className="hm-chip" style={{ fontSize: "11.5px" }}>
                  IFRS
                </span>{" "}
                <span className="hm-chip" style={{ fontSize: "11.5px" }}>
                  Audit
                </span>
              </div>
              <div>
                <span style={{ color: "var(--muted)" }}>Not on your page</span>{" "}
                <span className="hm-chip hm-chip-plain" style={{ fontSize: "11.5px" }}>
                  SAP
                </span>
              </div>
            </div>
          </li>
          <li
            className="hm-card"
            style={{ padding: "28px", display: "grid", gridTemplateRows: "auto auto 1fr auto", gap: "14px" }}
          >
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
            <h3 style={{ margin: "0", fontSize: "21px", fontWeight: "600", letterSpacing: "-.015em" }}>
              Share one link, get found
            </h3>
            <p style={{ margin: "0", color: "var(--muted)" }}>
              Send your page instead of attachments. Turn on discovery and hiring teams can message you.
            </p>
            <div
              style={{
                display: "grid",
                gap: "10px",
                padding: "14px",
                borderRadius: "14px",
                background: "var(--sunken)",
                fontSize: "13px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <span style={{ flex: "1" }}>
                  <b>Let recruiters find me</b>
                </span>
                <span
                  style={{
                    width: "40px",
                    height: "24px",
                    borderRadius: "12px",
                    background: "var(--brand)",
                    position: "relative",
                  }}
                >
                  <span
                    style={{
                      position: "absolute",
                      right: "3px",
                      top: "3px",
                      width: "18px",
                      height: "18px",
                      borderRadius: "50%",
                      background: "#fff",
                    }}
                  />
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "8px 10px",
                  borderRadius: "10px",
                  background: "var(--raised)",
                }}
              >
                <span>
                  dosinex.com/<b>chidi</b>
                </span>
                <span style={{ color: "var(--ok)", fontWeight: "600" }}>Live</span>
              </div>
              <span style={{ color: "var(--muted)" }}>3 hiring teams viewed your page this week.</span>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}

export function HomeBento() {
  return (
    <section className="hm-sec">
      <div className="hm-wrap" style={{ display: "grid", gap: "56px" }}>
        <div className="hm-center">
          <span className="hm-eyebrow">
            <i />
            What you get
          </span>
          <h2 className="hm-h2">Everything people need to hire or contact you</h2>
        </div>
        <div
          className="hm-stack-sm hm-bento"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
            gridAutoRows: "minmax(260px, auto)",
            gap: "20px",
          }}
        >
          <article
            className="hm-card"
            style={{ gridColumn: "span 4", padding: "32px", display: "grid", gap: "16px", alignContent: "start" }}
          >
            <b style={{ fontSize: "13.5px", color: "var(--brand)" }}>One link</b>
            <h3 style={{ margin: "0", fontSize: "26px", fontWeight: "600", letterSpacing: "-.02em" }}>
              Your whole story on one address
            </h3>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "12px 16px",
                borderRadius: "14px",
                border: "1px solid var(--rule)",
                background: "var(--sunken)",
                fontSize: "15px",
              }}
            >
              <span style={{ width: "9px", height: "9px", borderRadius: "50%", background: "var(--ok)" }} />
              dosinex.com/<b>your-name</b>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
              <div style={{ aspectRatio: "16 / 10", borderRadius: "12px", overflow: "hidden", position: "relative" }}>
                <Photo src="/stock/people/road.jpg" alt="A paving crew laying a road surface" />
              </div>
              <div style={{ aspectRatio: "16 / 10", borderRadius: "12px", overflow: "hidden", position: "relative" }}>
                <Photo src="/stock/people/drain.jpg" alt="An excavator on a road widening site" />
              </div>
              <div style={{ aspectRatio: "16 / 10", borderRadius: "12px", overflow: "hidden", position: "relative" }}>
                <Photo src="/stock/people/ledger.jpg" alt="A calculator and printed charts on an office desk" />
              </div>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <span className="hm-chip hm-chip-plain">Projects</span>
              <span className="hm-chip hm-chip-plain">Experience</span>
              <span className="hm-chip hm-chip-plain">Certificates</span>
              <span className="hm-chip hm-chip-plain">CV</span>
              <span className="hm-chip hm-chip-plain">Contact</span>
            </div>
          </article>
          <article
            className="hm-card"
            style={{
              gridColumn: "span 2",
              padding: "32px",
              display: "grid",
              gap: "10px",
              alignContent: "start",
              background: "var(--brand)",
              color: "var(--on-brand)",
              borderColor: "transparent",
            }}
          >
            <b style={{ fontSize: "13.5px", opacity: ".8" }}>Your page</b>
            <b style={{ fontSize: "56px", letterSpacing: "-.04em", lineHeight: "1" }}>Free</b>
            <p style={{ margin: "0", opacity: ".85" }}>For good. Publish and update whenever you like.</p>
          </article>
          <article
            className="hm-card"
            style={{
              gridColumn: "span 2",
              padding: "28px",
              display: "grid",
              gridTemplateRows: "auto 52px 208px",
              gap: "14px",
              alignContent: "start",
            }}
          >
            <b style={{ fontSize: "13.5px", color: "var(--brand)" }}>Four CV layouts</b>
            <h3 style={{ margin: "0", fontSize: "20px", lineHeight: "26px", fontWeight: "600" }}>
              Download the layout you choose
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", height: "208px" }}>
              <div
                style={{
                  height: "100%",
                  borderRadius: "8px",
                  border: "2px solid var(--brand)",
                  background: "#fff",
                  color: "#0f172a",
                  padding: "10px",
                  display: "grid",
                  gap: "3px",
                  alignContent: "start",
                  fontSize: "7.5px",
                  lineHeight: "1.35",
                }}
              >
                <b style={{ fontSize: "10.5px" }}>Chidi O.</b>
                <span style={{ color: "#4338ca", fontWeight: "600" }}>Site Engineer, Roads</span>
                <hr style={{ border: "0", borderTop: "1px solid #e2e8f0", width: "100%", margin: "3px 0" }} />
                <b>Experience</b>
                <span style={{ color: "#475569" }}>
                  Lead site engineer, 2021 to now. Led 6.2 km road rehabilitation, crew of 40.
                </span>
                <b style={{ marginTop: "2px" }}>Certificates</b>
                <span style={{ color: "#475569" }}>COREN registered engineer</span>
                <b style={{ marginTop: "2px" }}>Skills</b>
                <span style={{ color: "#475569" }}>Site supervision, AutoCAD</span>
              </div>
              <div
                style={{
                  height: "100%",
                  borderRadius: "8px",
                  border: "1px solid var(--hair)",
                  background: "#fff",
                  color: "#0f172a",
                  display: "grid",
                  gridTemplateColumns: "34% 1fr",
                  overflow: "hidden",
                  fontSize: "7.5px",
                  lineHeight: "1.35",
                }}
              >
                <div
                  style={{
                    background: "#312e81",
                    color: "#fff",
                    padding: "10px 8px",
                    display: "grid",
                    gap: "3px",
                    alignContent: "start",
                  }}
                >
                  <b style={{ fontSize: "9.5px" }}>Chidi O.</b>
                  <span style={{ opacity: ".8" }}>Enugu</span>
                  <b style={{ marginTop: "6px" }}>Skills</b>
                  <span style={{ opacity: ".85" }}>Roads</span>
                  <span style={{ opacity: ".85" }}>Drainage</span>
                  <span style={{ opacity: ".85" }}>AutoCAD</span>
                </div>
                <div style={{ padding: "10px 8px", display: "grid", gap: "3px", alignContent: "start" }}>
                  <b>Profile</b>
                  <span style={{ color: "#475569" }}>Civil engineer, 9 years on road and drainage projects.</span>
                  <b style={{ marginTop: "2px" }}>Experience</b>
                  <span style={{ color: "#475569" }}>Enugu State Roads, Awka Civil Works.</span>
                </div>
              </div>
            </div>
          </article>
          <article
            className="hm-card"
            style={{
              gridColumn: "span 2",
              padding: "28px",
              display: "grid",
              gridTemplateRows: "auto 52px 208px",
              gap: "14px",
              alignContent: "start",
            }}
          >
            <b style={{ fontSize: "13.5px", color: "var(--brand)" }}>Enquiries</b>
            <h3 style={{ margin: "0", fontSize: "20px", lineHeight: "26px", fontWeight: "600" }}>
              Messages land in your inbox
            </h3>
            <div style={{ display: "grid", gridTemplateRows: "repeat(3, 1fr)", gap: "8px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: "10px",
                  alignItems: "center",
                  padding: "0 14px",
                  borderRadius: "12px",
                  background: "var(--sunken)",
                  fontSize: "13.5px",
                }}
              >
                <span>
                  <b>A recruiter</b>
                  <br />
                  <span style={{ color: "var(--muted)" }}>Interested in your road work</span>
                </span>
                <span style={{ color: "var(--brand)", fontWeight: "600", whiteSpace: "nowrap" }}>New</span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: "10px",
                  alignItems: "center",
                  padding: "0 14px",
                  borderRadius: "12px",
                  background: "var(--sunken)",
                  fontSize: "13.5px",
                }}
              >
                <span>
                  <b>Northstar Hiring</b>
                  <br />
                  <span style={{ color: "var(--muted)" }}>Free for a March contract?</span>
                </span>
                <span style={{ color: "var(--brand)", fontWeight: "600", whiteSpace: "nowrap" }}>New</span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: "10px",
                  alignItems: "center",
                  padding: "0 14px",
                  borderRadius: "12px",
                  background: "var(--sunken)",
                  fontSize: "13.5px",
                }}
              >
                <span>
                  <b>A client</b>
                  <br />
                  <span style={{ color: "var(--muted)" }}>Can you send a quote?</span>
                </span>
                <span style={{ color: "var(--muted)", fontWeight: "600", whiteSpace: "nowrap" }}>Read</span>
              </div>
            </div>
          </article>
          <article
            className="hm-card"
            style={{
              gridColumn: "span 2",
              padding: "28px",
              display: "grid",
              gridTemplateRows: "auto 52px 208px",
              gap: "14px",
              alignContent: "start",
            }}
          >
            <b style={{ fontSize: "13.5px", color: "var(--brand)" }}>Your privacy</b>
            <h3 style={{ margin: "0", fontSize: "20px", lineHeight: "26px", fontWeight: "600" }}>
              You choose who finds you
            </h3>
            <div style={{ display: "grid", gridTemplateRows: "repeat(3, 1fr)", gap: "8px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: "10px",
                  alignItems: "center",
                  padding: "0 14px",
                  borderRadius: "12px",
                  background: "var(--sunken)",
                  fontSize: "13.5px",
                }}
              >
                <span>
                  <b>Projects and experience</b>
                  <br />
                  <span style={{ color: "var(--muted)" }}>Anyone with your link</span>
                </span>
                <span style={{ color: "var(--ok)", fontWeight: "600", whiteSpace: "nowrap" }}>Public</span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: "10px",
                  alignItems: "center",
                  padding: "0 14px",
                  borderRadius: "12px",
                  background: "var(--sunken)",
                  fontSize: "13.5px",
                }}
              >
                <span>
                  <b>Phone and email</b>
                  <br />
                  <span style={{ color: "var(--muted)" }}>Hidden from recruiters</span>
                </span>
                <span style={{ color: "var(--muted)", fontWeight: "600", whiteSpace: "nowrap" }}>Never shown</span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto",
                  gap: "10px",
                  alignItems: "center",
                  padding: "0 14px",
                  borderRadius: "12px",
                  background: "var(--sunken)",
                  fontSize: "13.5px",
                }}
              >
                <span>
                  <b>Found by recruiters</b>
                  <br />
                  <span style={{ color: "var(--muted)" }}>Off until you switch it on</span>
                </span>
                <span style={{ color: "var(--brand)", fontWeight: "600", whiteSpace: "nowrap" }}>Your choice</span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

export function HomeHiring() {
  return (
    <section
      className="hm-sec"
      style={{ background: "linear-gradient(160deg, var(--deep1), var(--deep2))", color: "#fff" }}
    >
      <div
        className="hm-wrap hm-stack-sm"
        style={{ display: "grid", gridTemplateColumns: "1fr 1.1fr", gap: "64px", alignItems: "center" }}
      >
        <div style={{ display: "grid", gap: "22px" }}>
          <span className="hm-eyebrow" style={{ color: "#c7d2fe" }}>
            <i style={{ background: "#c7d2fe" }} />
            For hiring teams
          </span>
          <h2 className="hm-h2" style={{ color: "#fff" }}>
            Matches you can check, not scores you have to trust
          </h2>
          <p className="hm-lead" style={{ color: "rgba(255,255,255,.82)" }}>
            Describe who you need. Every person who matches comes with the evidence, and what their page does not show
            is said plainly.
          </p>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link href="/signup?as=recruiter" className="hm-btn hm-btn-white">
              Start a 14-day free trial
            </Link>
            <Link href="/hiring" className="hm-btn hm-btn-outline-white">
              See how sourcing works
            </Link>
          </div>
          <span style={{ color: "rgba(255,255,255,.7)", fontSize: "14px" }}>
            Then {formatNaira(PRODUCTS.recruiter_30.amountKobo)} a month. No card to start.
          </span>
        </div>
        <div style={{ display: "grid", gap: "14px" }}>
          <div
            className="hm-card"
            style={{
              padding: "14px 18px",
              display: "flex",
              alignItems: "center",
              gap: "12px",
              color: "var(--ink)",
              boxShadow: "var(--shadow)",
            }}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--brand)"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <span style={{ flex: "1", fontWeight: "500" }}>Chartered accountant in Abuja, IFRS, 5+ years</span>
            <span
              className="hm-btn hm-btn-primary"
              style={{ minHeight: "38px", padding: "0 16px", fontSize: "13.5px" }}
            >
              Search
            </span>
          </div>
          <div
            className="hm-card"
            style={{ padding: "22px", display: "grid", gap: "14px", color: "var(--ink)", boxShadow: "var(--shadow)" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: "46px",
                  height: "46px",
                  borderRadius: "50%",
                  background: "var(--soft)",
                  color: "var(--soft-ink)",
                  fontWeight: "700",
                }}
              >
                NE
              </span>
              <div style={{ flex: "1" }}>
                <b>Ngozi E.</b>
                <div style={{ color: "var(--muted)", fontSize: "14px" }}>Chartered Accountant, Abuja</div>
              </div>
              <span className="hm-chip">Sample</span>
            </div>
            <div style={{ display: "grid", gap: "8px" }}>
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
                  <b>7 years</b> of experience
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
                  <b>IFRS</b> listed as a key skill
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
                  <b>Audit</b> as Audit Senior, 2018 to 2024
                </span>
              </div>
              <div className="hm-tick" style={{ fontSize: "14px" }}>
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--muted)"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="M5 12h14" />
                </svg>
                <span style={{ color: "var(--muted)" }}>
                  <b style={{ color: "var(--muted)" }}>SAP</b> not shown on the page
                </span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <span className="hm-btn hm-btn-ghost" style={{ minHeight: "42px", fontSize: "14px" }}>
                View page
              </span>
              <span className="hm-btn hm-btn-primary" style={{ minHeight: "42px", fontSize: "14px" }}>
                Save to shortlist
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HomePricing() {
  return (
    <section className="hm-sec">
      <div className="hm-wrap" style={{ display: "grid", gap: "56px" }}>
        <div className="hm-center">
          <span className="hm-eyebrow">
            <i />
            Pricing
          </span>
          <h2 className="hm-h2">Free to start. Pay only when it earns its keep.</h2>
          <p className="hm-lead">Prices in naira through Paystack: card, bank transfer or USSD.</p>
        </div>
        <div
          className="hm-stack-sm"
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
              <b style={{ fontSize: "44px", letterSpacing: "-.03em" }}>₦0</b>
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
                <span>AI tailoring, 5 a day</span>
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
                <span>Keep 3 tailored CVs</span>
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
              <b style={{ fontSize: "44px", letterSpacing: "-.03em" }}>{formatNaira(PRODUCTS.talent_30.amountKobo)}</b>
              <div style={{ color: "var(--muted)", fontSize: "14px" }}>
                for 30 days, or {formatNaira(PRODUCTS.talent_7.amountKobo)} for 7. Never renews by itself.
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
                <span>Up to 15 AI tailorings a day</span>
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
                <span>Keep 10 tailored CVs</span>
              </div>
            </div>
            <Link href="/signup" className="hm-btn hm-btn-primary">
              Start free, upgrade any time
            </Link>
          </article>
          <article
            className="hm-card"
            style={{ padding: "32px", display: "grid", gridTemplateRows: "auto auto auto 1fr auto", gap: "16px" }}
          >
            <span style={{ color: "var(--muted)", fontSize: "14px", fontWeight: "600" }}>For hiring teams</span>
            <b style={{ fontSize: "22px" }}>Recruiter</b>
            <div>
              <b style={{ fontSize: "44px", letterSpacing: "-.03em" }}>
                {formatNaira(PRODUCTS.recruiter_30.amountKobo)}
              </b>
              <div style={{ color: "var(--muted)", fontSize: "14px" }}>a month after a 14-day free trial</div>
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
                <span>Shortlist, compare and message</span>
              </div>
            </div>
            <Link href="/signup?as=recruiter" className="hm-btn hm-btn-ghost">
              Start free trial
            </Link>
          </article>
        </div>
      </div>
    </section>
  );
}
