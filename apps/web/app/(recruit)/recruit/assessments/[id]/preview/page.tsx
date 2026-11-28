import Link from "next/link";
import { notFound } from "next/navigation";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";

export const metadata = { title: "Preview as candidate" };

/**
 * What a candidate sees, read only: the questions in their order with the answer controls switched off. Nothing here is
 * saved or sent, and the answer key and scoring guide are never drawn.
 */
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { email, recruiter } = await getRecruitContext();
  const a = /^[0-9a-f-]{36}$/.test(id) ? await hiring().getAssessment(email, id) : null;
  if (!a) notFound();
  const items = await hiring().items(a.id);
  const total = items.reduce((s, i) => s + i.points, 0);
  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href={`/recruit/assessments/${a.id}`}>← Back to the questions</Link>
          </div>
          <h1>Preview: {a.title}</h1>
          <p>
            {items.length} questions · {a.timeLimitMin} minutes · {total} points ·{" "}
            {a.onePerScreen ? "one question per screen" : "all questions on one page"}
          </p>
        </div>
      </div>
      <p className="hr-notice" role="status">
        This is what {recruiter.isDemo ? "a candidate" : "the person"} sees. Nothing you type here is saved or sent.
      </p>
      {items.length === 0 && <p className="hr-muted">Add a question to see it here.</p>}
      {items.map((it, k) => (
        <section key={it.id} className="hr-card hr-pad" aria-label={`Question ${k + 1}`}>
          <span className="hr-fine">
            Question {k + 1} of {items.length} · {it.points} {it.points === 1 ? "point" : "points"}
            {it.section ? ` · ${it.section}` : ""}
          </span>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{it.prompt}</h2>
          {(it.kind === "single" || it.kind === "multi") && (
            <div style={{ display: "grid", gap: 8 }}>
              {it.options.map((o, i) => (
                <label key={i} className="hr-choice">
                  <input type={it.kind === "single" ? "radio" : "checkbox"} disabled /> {o}
                </label>
              ))}
            </div>
          )}
          {it.kind === "truefalse" && (
            <div style={{ display: "grid", gap: 8 }}>
              {["True", "False"].map((t) => (
                <label key={t} className="hr-choice">
                  <input type="radio" disabled /> {t}
                </label>
              ))}
            </div>
          )}
          {(it.kind === "number" || it.kind === "gap" || it.kind === "short") && (
            <input className="sp-input" disabled placeholder="Their answer" aria-label="Answer" />
          )}
          {(it.kind === "long" || it.kind === "review") && (
            <textarea className="sp-input" rows={5} disabled placeholder="Their answer" aria-label="Answer" />
          )}
          {it.kind === "file" && <span className="hr-muted">They upload a file here.</span>}
        </section>
      ))}
    </main>
  );
}
