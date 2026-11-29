import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/cms/LocalTime";
import { ExtraTime } from "@/components/hiring/ExtraTime";
import { STATUS_LABEL, type InviteStatus } from "@/content/assessments";
import { results } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";

export const metadata = { title: "Assessment results" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; q?: string; status?: string; sort?: string }>;
};

const ORDER: InviteStatus[] = ["submitted", "in_progress", "accepted", "invited", "expired", "declined"];

export default async function ResultsPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const { recruiter } = await getRecruitContext();
  const data = /^[0-9a-f-]{36}$/.test(id) ? await results(recruiter, id) : null;
  if (!data) notFound();
  const { assessment: a, rows, items } = data;
  const q = (sp.q ?? "").trim().toLowerCase();
  const shown = rows
    .filter((r) => !q || (r.person?.name ?? r.invite.slug).toLowerCase().includes(q))
    .filter((r) => !sp.status || r.status === sp.status)
    .sort((x, y) =>
      sp.sort === "name"
        ? (x.person?.name ?? x.invite.slug).localeCompare(y.person?.name ?? y.invite.slug)
        : (y.score?.confirmed ?? -1) - (x.score?.confirmed ?? -1) || ORDER.indexOf(x.status) - ORDER.indexOf(y.status),
    );
  const count = (s: InviteStatus) => rows.filter((r) => r.status === s).length;
  const toMark = rows.filter((r) => r.score && r.score.waiting > 0).length;
  const max = items.reduce((s, i) => s + i.points, 0);

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href={`/recruit/roles/${a.roleId}?tab=assessments`}>← Role</Link>
          </div>
          <h1>{a.title}</h1>
          <p>
            {a.opensAt && a.closesAt ? (
              <>
                Open <LocalTime iso={a.opensAt} format="datetime" /> to <LocalTime iso={a.closesAt} format="datetime" />
              </>
            ) : (
              "Not sent yet"
            )}
            {a.passMark !== null ? ` · pass mark ${a.passMark} of ${max}` : ` · ${max} points`}
          </p>
        </div>
        <div className="hr-actions">
          <Link href={`/recruit/assessments/${a.id}`} className="sp-btn sp-btn--ghost">
            Questions
          </Link>
          <Link href={`/recruit/assessments/${a.id}/schedule`} className="sp-btn sp-btn--ghost">
            Invite more
          </Link>
        </div>
      </div>
      {sp.notice && (
        <p className="hr-notice" role="status">
          {sp.notice}
        </p>
      )}
      <section className="hr-kpis" aria-label="Summary">
        <div className="hr-card hr-kpi">
          <span>Invited</span>
          <b>{rows.length}</b>
        </div>
        <div className="hr-card hr-kpi">
          <span>Submitted</span>
          <b>{count("submitted")}</b>
        </div>
        <div className="hr-card hr-kpi">
          <span>In progress</span>
          <b>{count("in_progress")}</b>
        </div>
        <div className="hr-card hr-kpi">
          <span>Not started</span>
          <b>{count("invited") + count("accepted")}</b>
        </div>
        <div className="hr-card hr-kpi">
          <span>Declined or expired</span>
          <b>{count("declined") + count("expired")}</b>
        </div>
      </section>
      {toMark > 0 && (
        <p className="hr-notice" role="status">
          {toMark} {toMark === 1 ? "person has" : "people have"} answers waiting for your mark. Scores count confirmed
          marks only.
        </p>
      )}
      <section className="hr-card">
        <form className="hr-card-h" method="get" style={{ flexWrap: "wrap" }}>
          <h2>People</h2>
          <span className="hr-row">
            <input
              className="sp-input"
              name="q"
              defaultValue={sp.q}
              placeholder="Search a name"
              aria-label="Search a name"
              style={{ minHeight: 36, width: 180 }}
            />
            <select
              className="sp-input"
              name="status"
              defaultValue={sp.status ?? ""}
              aria-label="Status"
              style={{ minHeight: 36, width: "auto" }}
            >
              <option value="">All statuses</option>
              {ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <select
              className="sp-input"
              name="sort"
              defaultValue={sp.sort ?? "score"}
              aria-label="Sort"
              style={{ minHeight: 36, width: "auto" }}
            >
              <option value="score">Highest score</option>
              <option value="name">Name</option>
            </select>
            <button type="submit" className="hr-mini">
              Apply
            </button>
          </span>
        </form>
        <div style={{ overflowX: "auto" }}>
          <table className="hr-table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Status</th>
                <th>Score</th>
                <th className="hr-hide-sm">Time</th>
                <th className="hr-hide-sm">Integrity</th>
                <th className="hr-hide-sm">To mark</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.invite.id}>
                  <td>
                    <b>{r.person?.name ?? r.invite.slug}</b>
                    <div className="hr-fine">{r.person?.headline ?? "No longer available in search"}</div>
                  </td>
                  <td>
                    <span className={`hr-st hr-st--${r.status}`}>{STATUS_LABEL[r.status]}</span>
                  </td>
                  <td>
                    {r.score ? (
                      <b>
                        {r.score.confirmed} / {r.score.max}
                        {!r.score.complete && <span className="hr-fine"> so far</span>}
                      </b>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="hr-hide-sm hr-muted">{r.minutes !== null ? `${r.minutes} min` : "—"}</td>
                  <td className="hr-hide-sm">
                    {r.status === "submitted" || r.status === "in_progress" ? (
                      <span className={r.foul ? "hr-flag" : "hr-flag hr-flag--none"}>
                        {r.foul ? `${r.foul} ${r.foul === 1 ? "event" : "events"}` : "None"}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="hr-hide-sm hr-muted">
                    {r.differ ? (
                      <span className="hr-st hr-st--needs">Needs you · reviewers differ on {r.differ}</span>
                    ) : r.score ? (
                      r.score.waiting ? (
                        `${r.score.waiting} ${r.score.waiting === 1 ? "answer" : "answers"}`
                      ) : (
                        "Done"
                      )
                    ) : (
                      "—"
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {r.status === "submitted" ? (
                      <Link href={`/recruit/review/${r.invite.id}`} className="sp-btn sp-btn--ghost">
                        {r.score?.waiting ? "Mark" : "Review"}
                      </Link>
                    ) : r.status === "declined" || data.as !== "owner" ? null : (
                      <ExtraTime
                        inviteId={r.invite.id}
                        name={r.person?.name ?? r.invite.slug}
                        given={r.invite.extraMinutes}
                      />
                    )}
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7} className="hr-muted">
                    {rows.length === 0 ? "Nobody has been sent this assessment yet." : "Nobody matches that search."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
