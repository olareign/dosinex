/** Shown while a recruit page loads: the shape of the page (rows with a round photo), so nothing jumps. */
export default function RecruitLoading() {
  return (
    <main className="rc-page hr" aria-busy="true" aria-label="Loading">
      <div className="rc-skel rc-skel--title" />
      <section className="hr-card" style={{ padding: 18, display: "grid", gap: 18 }}>
        {[60, 50, 65].map((w) => (
          <div key={w} style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <span className="rc-skel" style={{ width: 34, height: 34, borderRadius: "50%", flex: "none" }} />
            <div style={{ flex: 1, display: "grid", gap: 8 }}>
              <span className="rc-skel" style={{ height: 12, width: `${w}%` }} />
              <span className="rc-skel" style={{ height: 12, width: `${w + 20}%` }} />
            </div>
          </div>
        ))}
        <span className="hr-fine">Finding people who match…</span>
      </section>
    </main>
  );
}
