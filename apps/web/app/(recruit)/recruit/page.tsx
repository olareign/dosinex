import Link from "next/link";
import { AskForm } from "@/components/recruit/AskForm";
import { BOARD_STAGES, STAGE_LABEL } from "@/content/assessments";
import { LocalTime } from "@/components/cms/LocalTime";
import { homeFor, suggestionsFor } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Home" };

const hello = (d: Date) => {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(d),
  );
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

/** The recruiter's start: what needs them today, their roles at a glance, and people who fit a role but are not in it yet. */
export default async function RecruitHome() {
  const { recruiter, access } = await getRecruitContext();
  const now = new Date();
  const h = await homeFor(recruiter, now);
  const people = h.memberLists.reduce((n, x) => n + x.members.length, 0);
  const days = Math.max(0, Math.ceil((new Date(access.until).getTime() - now.getTime()) / 86_400_000));
  const first = recruiter.name.split(" ")[0];
  const suggestions = h.roles
    .map((r) => ({ role: r, list: suggestionsFor(r.brief, h.people, h.inRole.get(r.id) ?? new Set(), 2) }))
    .filter((x) => x.list.length > 0)
    .slice(0, 3);

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>
            {hello(now)}, {first}
          </h1>
          <p>
            {h.todo.length
              ? `${h.todo.length} ${h.todo.length === 1 ? "thing needs" : "things need"} you today.`
              : "Nothing is waiting on you. Find someone new, or open a role."}
          </p>
        </div>
        <div className="hr-actions">
          <Link href="/recruit/roles" className="sp-btn sp-btn--ghost">
            + Open a role
          </Link>
          <Link href="/recruit/find" className="sp-btn sp-btn--primary">
            Find talent
          </Link>
        </div>
      </div>

      <section className="hr-kpis hr-kpis--4" aria-label="At a glance">
        <div className="hr-card hr-kpi">
          <span>People in your roles</span>
          <b>{people}</b>
          <small className="hr-fine">
            across {h.roles.length} {h.roles.length === 1 ? "role" : "roles"}
          </small>
        </div>
        <div className={`hr-card hr-kpi${h.todo.length ? " hr-kpi--att" : ""}`}>
          <span>Waiting on you</span>
          <b>{h.todo.length}</b>
          <small className="hr-fine">{h.todo.length ? "Needs attention" : "All clear"}</small>
        </div>
        <div className={`hr-card hr-kpi${h.toMark ? " hr-kpi--att" : ""}`}>
          <span>Answers to mark</span>
          <b>{h.toMark}</b>
          <small className="hr-fine">from assessments</small>
        </div>
        <div className="hr-card hr-kpi">
          <span>{access.reason === "trial" ? "Free trial" : "Your plan"}</span>
          <b>{recruiter.isDemo ? "Demo" : access.active ? `${days} days` : "Ended"}</b>
          <small className="hr-fine">{access.reason === "trial" ? "Then ₦20,000 a month" : "left this month"}</small>
        </div>
      </section>

      <div className="hr-grid2">
        <div style={{ display: "grid", gap: 20, minWidth: 0 }}>
          <section className="hr-card" aria-labelledby="todo-h">
            <div className="hr-card-h">
              <h2 id="todo-h">To do today</h2>
              <span className="hr-fine">Oldest first</span>
            </div>
            {h.todo.length === 0 ? (
              <p className="hr-pad hr-muted">
                You are up to date. Replies, follow-ups and answers to mark appear here.
              </p>
            ) : (
              <ul className="hr-list">
                {h.todo.slice(0, 8).map((t) => (
                  <li key={t.key}>
                    <span className={`hr-dot hr-dot--${t.tag}`} aria-hidden="true" />
                    <span style={{ minWidth: 0 }}>
                      <b>{t.name}</b>
                      <small>{t.text}</small>
                    </span>
                    <Link href={t.href} className="sp-btn sp-btn--ghost">
                      {t.action}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="hr-card" aria-labelledby="roles-h">
            <div className="hr-card-h">
              <h2 id="roles-h">Your roles</h2>
              <Link href="/recruit/roles" className="hr-fine" style={{ color: "var(--blueprint)", fontWeight: 600 }}>
                View all
              </Link>
            </div>
            {h.roles.length === 0 ? (
              <p className="hr-pad hr-muted">
                No roles yet. <Link href="/recruit/roles">Open your first role</Link>, then add people to it from
                search.
              </p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="hr-table">
                  <thead>
                    <tr>
                      <th>Role</th>
                      <th className="hr-hide-sm">Pipeline</th>
                      <th>People</th>
                    </tr>
                  </thead>
                  <tbody>
                    {h.roles.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <Link href={`/recruit/roles/${r.id}`} className="hr-strong">
                            {r.title}
                          </Link>
                          <div className="hr-fine">
                            {r.place ? `${r.place} · ` : ""}opened <LocalTime iso={r.createdAt} format="date" />
                          </div>
                        </td>
                        <td className="hr-hide-sm">
                          <div
                            className="hr-funnel"
                            role="img"
                            aria-label={BOARD_STAGES.map((s) => `${r.counts[s] ?? 0} ${STAGE_LABEL[s]}`).join(", ")}
                          >
                            {BOARD_STAGES.map((s) =>
                              r.counts[s] ? <i key={s} className={`hr-f-${s}`} style={{ flex: r.counts[s] }} /> : null,
                            )}
                          </div>
                          <div className="hr-fine" style={{ marginTop: 4 }}>
                            {BOARD_STAGES.filter((s) => r.counts[s])
                              .map((s) => `${r.counts[s]} ${STAGE_LABEL[s].toLowerCase()}`)
                              .join(" · ") || "Nobody yet"}
                          </div>
                        </td>
                        <td>{r.members}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside style={{ display: "grid", gap: 20 }}>
          <section className="hr-card hr-pad" aria-labelledby="ask-h">
            <h2 id="ask-h" style={{ margin: 0, fontSize: "1rem" }}>
              Who do you need?
            </h2>
            <span className="hr-fine">Plain words. We turn it into skills, place and years you can adjust.</span>
            <AskForm initial="" disabled={!access.active} />
          </section>
          <section className="hr-card" aria-labelledby="sug-h">
            <div className="hr-card-h">
              <h2 id="sug-h">Fit your roles</h2>
            </div>
            {suggestions.length === 0 ? (
              <p className="hr-pad hr-muted">
                Add a brief to a role and people who match it, and are not in it yet, appear here.
              </p>
            ) : (
              <div>
                {suggestions.map(({ role, list }) => (
                  <div key={role.id} className="hr-pad" style={{ borderTop: "1px solid var(--hairline)" }}>
                    <b style={{ fontSize: "0.85rem" }}>{role.title}</b>
                    {list.map((m) => (
                      <div key={m.candidate.slug} className="hr-row" style={{ justifyContent: "space-between" }}>
                        <span style={{ minWidth: 0 }}>
                          <Link href={`/recruit/candidates/${m.candidate.slug}`} className="hr-strong">
                            {m.candidate.name}
                          </Link>
                          <span className="hr-fine" style={{ display: "block" }}>
                            {m.candidate.headline}
                          </span>
                        </span>
                        <Link href={`/recruit/candidates/${m.candidate.slug}`} className="hr-mini">
                          Review
                        </Link>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
