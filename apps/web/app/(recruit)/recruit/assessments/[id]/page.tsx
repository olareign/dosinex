import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { AddQuestion, Assistant, ItemEditor, SettingsForm } from "@/components/hiring/Builder";
import { FileUpload } from "@/components/hiring/FileUpload";
import { ReviewersPanel, StrictForm } from "@/components/hiring/AssessmentExtras";
import { configOf, KIND_LABEL, type Item } from "@/content/assessments";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";

export const metadata = { title: "Build an assessment" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> };

export default async function BuilderPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { notice } = await searchParams;
  const { email } = await getRecruitContext();
  const a = /^[0-9a-f-]{36}$/.test(id) ? await hiring().getAssessment(email, id) : null;
  if (!a) notFound();
  const [role, items, locked] = await Promise.all([
    hiring().getRole(email, a.roleId),
    hiring().items(a.id),
    hiring().locked(a.id),
  ]);
  const takesFiles = (i: Item) =>
    i.kind === "file" ||
    i.kind === "review" ||
    (i.kind === "design" && configOf("design", i.config).mode === "critique");
  const reviewers = await hiring().reviewers(a.id);
  const attachments = new Map(
    await Promise.all(
      items.filter(takesFiles).map(async (i) => [i.id, await hiring().filesForItem(i.id, null)] as const),
    ),
  );
  const total = items.reduce((s, i) => s + i.points, 0);
  // From six questions on, each folds to one line until opened, so a long assessment stays easy to scan.
  const fold = items.length > 5;

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href="/recruit/roles">Roles</Link> /{" "}
            <Link href={`/recruit/roles/${a.roleId}?tab=assessments`}>{role?.title ?? "Role"}</Link> / Assessment
          </div>
          <h1>{a.title}</h1>
          <p>
            {items.length} {items.length === 1 ? "question" : "questions"} · {a.timeLimitMin} minutes · {total} points
            {a.closesAt ? " · sent" : " · draft"}
          </p>
        </div>
        <div className="hr-actions">
          <Link href={`/recruit/assessments/${a.id}/preview`} className="sp-btn sp-btn--ghost">
            Preview as candidate
          </Link>
          {a.closesAt && (
            <Link href={`/recruit/assessments/${a.id}/results`} className="sp-btn sp-btn--ghost">
              Results
            </Link>
          )}
          <Link
            href={`/recruit/assessments/${a.id}/schedule`}
            className="sp-btn sp-btn--primary"
            aria-disabled={items.length === 0}
          >
            {a.closesAt ? "Send to more people" : "Schedule and send"}
          </Link>
        </div>
      </div>
      {notice && (
        <p className="hr-notice" role="status">
          {notice}
        </p>
      )}
      {locked && (
        <p className="hr-notice" role="status">
          Someone has started this assessment, so its questions are locked. You can still change the title, instructions
          and pass mark.
        </p>
      )}
      <div className="hr-builder">
        <nav className="hr-card hr-outline" aria-label="Questions">
          {items.map((it, k) => {
            const section = it.section.trim();
            const newSection = section && section !== (items[k - 1]?.section.trim() ?? "");
            return (
              <Fragment key={it.id}>
                {newSection && <span className="hr-ol-sec">{section}</span>}
                <a href={`#q-${it.id}`} title={`Question ${k + 1}: ${it.prompt}`}>
                  <span className="hr-qn">{k + 1}</span>
                  <span className="hr-ol-text">{it.prompt}</span>
                  <i>{it.points}</i>
                </a>
              </Fragment>
            );
          })}
          {items.length === 0 && (
            <span className="hr-fine" style={{ padding: 8 }}>
              No questions yet.
            </span>
          )}
        </nav>
        <div style={{ display: "grid", gap: 14, minWidth: 0 }}>
          {items.map((it, k) => (
            <div key={`${it.id}-${it.kind}-${it.position}`} style={{ display: "grid", gap: 8 }}>
              <ItemEditor
                assessmentId={a.id}
                item={it}
                n={k + 1}
                total={items.length}
                locked={locked}
                fold={fold}
                startOpen={k === 0}
              />
              {takesFiles(it) && (
                <div className="hr-card hr-pad">
                  <span className="hr-field">
                    {it.kind === "design" ? `Screen to critique for question ${k + 1}` : `Files for question ${k + 1}`}{" "}
                    <small>
                      {it.kind === "design"
                        ? "a PNG or JPEG; they pin each problem they find on it"
                        : `${KIND_LABEL[it.kind]}: what the candidate opens to do the task`}
                    </small>
                  </span>
                  <FileUpload
                    itemId={it.id}
                    label={it.kind === "design" ? "Attach the screen" : "Attach a file"}
                    files={attachments.get(it.id) ?? []}
                    disabled={locked}
                  />
                </div>
              )}
            </div>
          ))}
          {!locked && <AddQuestion assessmentId={a.id} position={items.length} />}
        </div>
        <aside style={{ display: "grid", gap: 14 }}>
          {!locked && <Assistant assessmentId={a.id} brief={role?.brief ?? ""} />}
          <section className="hr-card">
            <SettingsForm id={a.id} a={a} locked={locked} />
          </section>
          <section className="hr-card">
            <StrictForm id={a.id} strict={a.strict} badgeSkill={a.badgeSkill} locked={locked} />
          </section>
          <section className="hr-card">
            <ReviewersPanel id={a.id} reviewers={reviewers} />
          </section>
        </aside>
      </div>
    </main>
  );
}
