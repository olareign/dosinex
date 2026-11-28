import Link from "next/link";
import { LocalTime } from "@/components/cms/LocalTime";
import { STATUS_LABEL } from "@/content/assessments";
import { myInvites } from "@/lib/hiring";
import { requireAccount } from "@/lib/session";
import "@/styles/hiring.css";

export const metadata = { title: "Assessments" };

/** Every assessment a hiring team has sent this person, newest first, with the one thing to do next. */
export default async function AssessmentsPage() {
  const { account } = await requireAccount();
  const list = await myInvites(account.slug);
  const action = (s: string) =>
    s === "invited"
      ? "Open invitation"
      : s === "accepted"
        ? "Start"
        : s === "in_progress"
          ? "Continue"
          : s === "submitted"
            ? "View receipt"
            : "View";
  return (
    <main className="cms-content hr">
      <div className="hr-head">
        <div>
          <h1>Assessments</h1>
          <p>Hiring teams who found your page can ask you to take an assessment. You choose whether to accept.</p>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="hr-card hr-pad hr-muted">
          No assessments yet. When a hiring team sends you one, it appears here and you get an email. Being found by
          hiring teams is switched on in Settings.
        </p>
      ) : (
        <section className="hr-card" aria-label="Your assessments">
          <div style={{ overflowX: "auto" }}>
            <table className="hr-table">
              <thead>
                <tr>
                  <th>Assessment</th>
                  <th>Status</th>
                  <th className="hr-hide-sm">Closes</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <b>{i.assessment.title}</b>
                      <div className="hr-fine">
                        {i.company} · {i.roleTitle} · {i.assessment.timeLimitMin + i.extraMinutes} minutes
                      </div>
                    </td>
                    <td>
                      <span className={`hr-st hr-st--${i.effective}`}>{STATUS_LABEL[i.effective]}</span>
                    </td>
                    <td className="hr-hide-sm hr-muted">
                      {i.assessment.closesAt ? <LocalTime iso={i.assessment.closesAt} format="datetime" /> : "—"}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link
                        href={`/dashboard/assessments/${i.id}`}
                        className={`sp-btn ${i.effective === "invited" || i.effective === "accepted" || i.effective === "in_progress" ? "sp-btn--primary" : "sp-btn--ghost"}`}
                      >
                        {action(i.effective)}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
