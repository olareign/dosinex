import Link from "next/link";
import { LocalTime } from "@/components/cms/LocalTime";
import { NewAssessmentBar } from "@/components/hiring/NewAssessmentBar";
import { TEMPLATES } from "@/content/assessment-templates";
import { FilterBar } from "@/components/recruit/FilterBar";
import { assessmentHub, type HubStatus } from "@/lib/hiring";
import { hiring } from "@/lib/store";
import { paginate } from "@/lib/featured-query";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Assessments" };

const STATUS: Record<HubStatus, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "tone-wait" },
  open: { label: "Open", cls: "tone-info" },
  closing: { label: "Closes soon", cls: "tone-soon" },
  closed: { label: "Closed", cls: "tone-wait" },
};

type Props = { searchParams: Promise<{ f?: string; s?: string; sort?: string; page?: string; template?: string }> };

/** Every assessment across the recruiter's roles. What needs a mark comes first, in red. */
export default async function AssessmentsHub({ searchParams }: Props) {
  const sp = await searchParams;
  const { recruiter, access } = await getRecruitContext();
  const now = new Date();
  const [hub, shared] = await Promise.all([assessmentHub(recruiter, now), hiring().sharedWith(recruiter.email)]);
  const toMark = hub.rows.reduce((n, r) => n + r.waiting, 0);
  const q = (sp.s ?? "").trim().toLowerCase();
  const filtered = hub.rows
    .filter((r) =>
      sp.f === "mark"
        ? r.waiting > 0
        : sp.f === "open"
          ? r.status === "open" || r.status === "closing"
          : sp.f
            ? r.status === sp.f
            : true,
    )
    .filter((r) => !q || `${r.title} ${r.roleTitle}`.toLowerCase().includes(q))
    .sort((a, b) =>
      sp.sort === "title"
        ? a.title.localeCompare(b.title)
        : sp.sort === "closing"
          ? (a.closesAt ?? "9").localeCompare(b.closesAt ?? "9")
          : b.waiting - a.waiting || (a.closesAt ?? "9").localeCompare(b.closesAt ?? "9"),
    );
  const view = paginate(filtered, Math.max(1, Number.parseInt(sp.page ?? "", 10) || 1), 20);
  const count = (s: HubStatus) => hub.rows.filter((r) => r.status === s).length;
  const closingSoon = count("closing");

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <h1>Assessments</h1>
          <p>Every assessment across your roles, and what is waiting for your mark.</p>
        </div>
        <Link href="/recruit/templates" className="sp-btn sp-btn--ghost">
          Template library
        </Link>
      </div>

      <NewAssessmentBar
        roles={hub.roles.map((r) => ({ id: r.id, title: r.title }))}
        disabled={!access.active}
        initialStart={TEMPLATES.some((t) => t.id === sp.template) ? sp.template : "draft"}
      />

      {shared.length > 0 && (
        <section className="hr-card hr-pad" aria-label="Shared with you">
          <b>Shared with you to mark</b>
          <ul className="hr-list" style={{ display: "grid", gap: 6 }}>
            {shared.map((a) => (
              <li key={a.id} className="hr-row" style={{ justifyContent: "space-between" }}>
                <span style={{ minWidth: 0 }}>
                  <b>{a.title}</b>{" "}
                  <span className="hr-fine">
                    · {a.roleTitle} · from {a.ownerName}
                  </span>
                </span>
                <Link href={`/recruit/assessments/${a.id}/results`} className="sp-btn sp-btn--ghost">
                  Results
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="hr-kpis hr-kpis--4" aria-label="At a glance">
        <div className={`hr-card hr-kpi${toMark ? " hr-kpi--bad" : ""}`}>
          <span>To mark</span>
          <b>{toMark}</b>
          <small className="hr-fine">
            {toMark
              ? `${toMark === 1 ? "answer" : "answers"} in ${hub.rows.filter((r) => r.waiting).length === 1 ? "1 assessment" : `${hub.rows.filter((r) => r.waiting).length} assessments`}`
              : "Nothing waiting"}
          </small>
        </div>
        <div className={`hr-card hr-kpi${closingSoon ? " hr-kpi--att" : ""}`}>
          <span>Open now</span>
          <b>{count("open") + closingSoon}</b>
          <small className="hr-fine">
            {closingSoon ? `${closingSoon} closing within 2 days` : "none closing soon"}
          </small>
        </div>
        <div className="hr-card hr-kpi">
          <span>Candidates {hub.allowance.resetsAt ? "this month" : "in your trial"}</span>
          <b>
            {hub.allowance.used} of {hub.allowance.limit}
          </b>
          <small className="hr-fine">
            {hub.allowance.resetsAt ? (
              <>
                resets <LocalTime iso={hub.allowance.resetsAt} format="date" />
              </>
            ) : (
              "choose a plan for more"
            )}
          </small>
        </div>
        <div className="hr-card hr-kpi">
          <span>Drafts</span>
          <b>{count("draft")}</b>
          <small className="hr-fine">not sent yet</small>
        </div>
      </section>

      <FilterBar
        segments={[
          { value: "", label: "All", count: hub.rows.length },
          { value: "mark", label: "To mark", count: hub.rows.filter((r) => r.waiting).length, urgent: true },
          { value: "open", label: "Open", count: count("open") + closingSoon },
          { value: "draft", label: "Drafts", count: count("draft") },
          { value: "closed", label: "Closed", count: count("closed") },
        ]}
        searchPlaceholder="Search title or role"
        sorts={[
          { value: "", label: "Needs me first" },
          { value: "closing", label: "Closing soonest" },
          { value: "title", label: "Title" },
        ]}
      />

      <section className="hr-card" aria-label="Assessments">
        <div style={{ overflowX: "auto" }}>
          <table className="hr-table">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Status</th>
                <th className="hr-hide-sm">Sent to</th>
                <th className="hr-hide-sm">Submitted</th>
                <th>To mark</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {view.items.map((r) => (
                <tr key={r.id} className={r.waiting ? "hr-row-bad" : undefined}>
                  <td>
                    <Link
                      href={`/recruit/assessments/${r.id}${r.status === "draft" ? "" : "/results"}`}
                      className="hr-strong"
                    >
                      {r.title}
                    </Link>
                    <div className="hr-fine">
                      {r.roleTitle} · {r.timeLimitMin} min
                      {r.closesAt && (
                        <>
                          {" "}
                          · {r.status === "closed" ? "closed" : "closes"}{" "}
                          <LocalTime iso={r.closesAt} format="datetime" />
                        </>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`hr-st ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                  </td>
                  <td className="hr-hide-sm">
                    {r.status === "draft" ? "Not sent" : `${r.sent} ${r.sent === 1 ? "person" : "people"}`}
                  </td>
                  <td className="hr-hide-sm">{r.status === "draft" ? "—" : r.submitted}</td>
                  <td>
                    {r.waiting ? (
                      <span className="hr-st tone-now">
                        {r.waiting} {r.waiting === 1 ? "answer" : "answers"}
                      </span>
                    ) : (
                      <span className="hr-muted">{r.status === "draft" ? "—" : "Done"}</span>
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <Link
                      href={`/recruit/assessments/${r.id}${r.status === "draft" ? "" : "/results"}`}
                      className={`sp-btn ${r.waiting ? "sp-btn--primary" : "sp-btn--ghost"} hr-sm`}
                    >
                      {r.waiting ? "Mark" : r.status === "draft" ? "Edit" : "Results"}
                    </Link>
                  </td>
                </tr>
              ))}
              {view.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="hr-muted">
                    {hub.rows.length === 0
                      ? "No assessments yet. Create one above: the assistant can draft it from the role's brief."
                      : "Nothing matches that filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {view.pages > 1 && (
          <nav className="rc-pager" aria-label="Pages">
            {view.page > 1 && <Link href={`/recruit/assessments?page=${view.page - 1}`}>Previous</Link>}
            <span>
              {view.from}–{view.to} of {view.total}
            </span>
            {view.page < view.pages && <Link href={`/recruit/assessments?page=${view.page + 1}`}>Next</Link>}
          </nav>
        )}
      </section>
    </main>
  );
}
