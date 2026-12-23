import { can } from "@dosinex/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { closeAssessmentAction } from "@/app/(platform)/admin/actions";
import { Meta } from "@/components/admin/Meta";
import { ActionButton } from "@/components/admin/ActionButton";
import { AssessmentTag, InviteTag } from "@/components/admin/badges";
import { LocalTime } from "@/components/cms/LocalTime";
import { KIND_LABEL } from "@/content/assessments";
import { getAssessmentDetail } from "@/lib/admin-hiring";
import { requireAdmin } from "@/lib/admin-session";

export const metadata = { title: "Assessment" };

export default async function AdminAssessment({ params }: { params: Promise<{ id: string }> }) {
  const { role } = await requireAdmin("assessments.view");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const detail = await getAssessmentDetail(id.data);
  if (!detail) notFound();
  const { assessment: a, questions, people } = detail;

  return (
    <>
      <Link href="/admin/assessments" className="ad-back">
        <ArrowLeft size={15} aria-hidden="true" /> All assessments
      </Link>
      <header className="ad-head ad-head--row">
        <div>
          <h1>{a.title}</h1>
          <p>
            For {a.roleTitle}, by <Link href={`/admin/recruiters/${a.recruiterId}`}>{a.recruiterName}</Link>,{" "}
            {a.company}
          </p>
        </div>
        <div className="ad-badges">
          <AssessmentTag status={a.status} />
        </div>
      </header>

      <div className="ad-grid">
        <section className="ad-card" aria-labelledby="facts-title">
          <h2 id="facts-title">Details</h2>
          <dl className="ad-facts">
            <div>
              <dt>Created</dt>
              <dd>
                <LocalTime iso={a.createdAt} format="datetime" />
              </dd>
            </div>
            <div>
              <dt>Opens</dt>
              <dd>{a.opensAt ? <LocalTime iso={a.opensAt} format="datetime" /> : "Not set"}</dd>
            </div>
            <div>
              <dt>Closes</dt>
              <dd>{a.closesAt ? <LocalTime iso={a.closesAt} format="datetime" /> : "Not set"}</dd>
            </div>
            <div>
              <dt>Time allowed</dt>
              <dd>{a.timeLimitMin} minutes</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>
                {people.filter((p) => p.status === "submitted").length} of {people.length}
              </dd>
            </div>
          </dl>
          {a.status === "open" && can(role, "assessments.close") && (
            <div className="ad-block ad-inline">
              <ActionButton
                label="Close now"
                pendingLabel="Closing…"
                danger
                action={closeAssessmentAction}
                args={[a.id]}
                confirm={{
                  title: `Close "${a.title}"?`,
                  body: "Nobody else can start it. Anyone already taking it can finish in the time they have left. The recruiter can open it again by sending it with a new closing date.",
                  confirmLabel: "Close it",
                }}
              />
            </div>
          )}
        </section>

        <section className="ad-card" aria-labelledby="q-title">
          <h2 id="q-title">Questions</h2>
          {questions.length === 0 ? (
            <p className="ad-none">No questions yet.</p>
          ) : (
            <ol className="ad-questions">
              {questions.map((q) => (
                <li key={q.id}>
                  <p>{q.prompt}</p>
                  <small>
                    <Meta items={[KIND_LABEL[q.kind], `${q.points} ${q.points === 1 ? "point" : "points"}`]} />
                  </small>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="ad-card" aria-labelledby="people-title">
        <h2 id="people-title">People</h2>
        <p className="ad-hint">
          Answers, recordings and camera pictures were shared with the recruiter only, so they are not shown here.
        </p>
        <div className="ad-table-wrap ad-table-wrap--bare">
          <table className="ad-table">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Status</th>
                <th scope="col">Sent</th>
                <th scope="col">Score</th>
                <th scope="col">Warnings</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td data-label="Person">
                    <Link href={`/admin/users/${p.slug}`} className="ad-name">
                      {p.name}
                    </Link>
                    <small>/{p.slug}</small>
                  </td>
                  <td data-label="Status">
                    <InviteTag status={p.status} />
                  </td>
                  <td data-label="Sent">
                    <LocalTime iso={p.sentAt} format="date" />
                  </td>
                  <td data-label="Score">
                    {p.score ? (
                      <span>
                        {p.score.confirmed} of {p.score.max}
                        {p.score.waiting > 0 && <small>{p.score.waiting} still to mark</small>}
                      </span>
                    ) : (
                      "None yet"
                    )}
                  </td>
                  <td data-label="Warnings">{p.flags}</td>
                </tr>
              ))}
              {people.length === 0 && (
                <tr>
                  <td colSpan={5} className="ad-empty-cell">
                    Nobody has been invited yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
