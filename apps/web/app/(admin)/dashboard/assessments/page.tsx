import Link from "next/link";
import { LocalTime } from "@/components/cms/LocalTime";
import { STATUS_LABEL } from "@/content/assessments";
import { BadgeCheck, Dumbbell } from "lucide-react";
import { BadgeToggle } from "@/components/assess/BadgeToggle";
import { PRACTICE } from "@/content/practice";
import { myInvites } from "@/lib/hiring";
import { hiring } from "@/lib/store";
import { requireAccount } from "@/lib/session";
import "@/styles/hiring.css";
import "@/styles/tasks.css";

export const metadata = { title: "Assessments" };

/** Every assessment a hiring team has sent this person, newest first, with the one thing to do next. */
export default async function AssessmentsPage() {
  const { account } = await requireAccount();
  const [list, badges, practice] = await Promise.all([
    myInvites(account.slug),
    hiring().badges(account.slug, false),
    hiring().practice(account.slug, 50),
  ]);
  const best = new Map<string, { score: number; max: number }>();
  for (const p of practice) {
    const b = best.get(p.templateId);
    if (!b || p.score / Math.max(1, p.max) > b.score / Math.max(1, b.max)) best.set(p.templateId, p);
  }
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

      {badges.length > 0 && (
        <section className="hr-card hr-pad" aria-label="Skill checked badges">
          <b>
            <BadgeCheck size={16} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Skill checked
          </b>
          <span className="hr-fine">
            You passed these hiring teams&apos; assessments. Each stays hidden until you show it on your page.
          </span>
          <ul className="hr-list" style={{ display: "grid", gap: 8 }}>
            {badges.map((b) => (
              <li key={b.inviteId} className="hr-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                <span>
                  <b>{b.skill}</b>{" "}
                  <span className="hr-fine">
                    {b.scorePct}%{b.company ? ` · ${b.company}` : ""} · <LocalTime iso={b.earnedAt} format="date" />
                  </span>
                </span>
                <BadgeToggle inviteId={b.inviteId} shown={b.shown} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="hr-card hr-pad" aria-label="Practice tests">
        <b>
          <Dumbbell size={16} aria-hidden="true" style={{ verticalAlign: "-3px" }} /> Practice tests
        </b>
        <span className="hr-fine">
          Short warm-ups with instant results. No timer, nothing recorded, and nobody else sees how you did.
        </span>
        <div className="hr-practice">
          {PRACTICE.map((s) => {
            const b = best.get(s.id);
            return (
              <Link key={s.id} href={`/dashboard/assessments/practice/${s.id}`} className="hr-practice-card">
                <b>{s.title}</b>
                <span className="hr-fine">{s.items.length} questions</span>
                <span
                  className={`hr-st ${b ? (b.score === b.max ? "hr-st--submitted" : "hr-st--accepted") : "hr-st--invited"}`}
                >
                  {b ? `Best: ${b.score} of ${b.max}` : "Not tried yet"}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
