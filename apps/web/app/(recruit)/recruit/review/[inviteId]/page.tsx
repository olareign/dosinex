import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/cms/LocalTime";
import { MarkForm } from "@/components/hiring/MarkForm";
import { MoveMenu } from "@/components/hiring/RoleControls";
import { TaskAnswer } from "@/components/tasks/TaskAnswer";
import {
  countingMarks,
  EVENT_TEXT,
  FOUL_KINDS,
  isAutoKind,
  KIND_LABEL,
  latestSuggestion,
  TASK_KINDS,
  STAGE_LABEL,
  type AnswerValue,
  type Item,
} from "@/content/assessments";
import { reviewData } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";
import { mediaUrl, reviewTask } from "@/lib/review-task";

export const metadata = { title: "Mark answers" };

/** The answer as plain text, with the AI's quote highlighted when it is really in the answer. */
function Answer({ text, quote }: { text: string; quote: string }) {
  if (!text.trim()) return <div className="hr-ans hr-muted">No answer.</div>;
  const at = quote ? text.indexOf(quote) : -1;
  if (at < 0) return <div className="hr-ans">{text}</div>;
  return (
    <div className="hr-ans">
      {text.slice(0, at)}
      <mark>{quote}</mark>
      {text.slice(at + quote.length)}
    </div>
  );
}

function Choice({ it, v }: { it: Item; v: AnswerValue | undefined }) {
  const picked = v && "choice" in v ? v.choice : [];
  const key = it.answerKey && "options" in it.answerKey ? it.answerKey.options : [];
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {it.options.map((o, i) => (
        <div key={i} className={`hr-choice${key.includes(i) ? " ok" : ""}${picked.includes(i) ? " picked" : ""}`}>
          <span style={{ flex: 1 }}>{o}</span>
          {picked.includes(i) && <b>Their answer</b>}
          {key.includes(i) && <span className="hr-fine">Correct</span>}
        </div>
      ))}
    </div>
  );
}

const text = (v: AnswerValue | undefined) =>
  !v
    ? ""
    : "text" in v
      ? v.text
      : "truth" in v
        ? v.truth
          ? "True"
          : "False"
        : "number" in v
          ? (v.number ?? "").toString()
          : "";

export default async function ReviewPage({ params }: { params: Promise<{ inviteId: string }> }) {
  const { inviteId } = await params;
  const { email, recruiter } = await getRecruitContext();
  const data = /^[0-9a-f-]{36}$/.test(inviteId) ? await reviewData(recruiter, inviteId) : null;
  if (!data) notFound();
  const {
    invite: inv,
    assessment: a,
    items,
    answers,
    marks,
    events,
    person,
    files,
    score,
    pins,
    media,
    reviewers,
    differ,
  } = data;
  const owner = data.as === "owner";
  const counting = countingMarks(marks, a.recruiterEmail);
  const [members, siblings] = await Promise.all([
    owner ? hiring().members(email, a.roleId) : Promise.resolve([]),
    hiring().invitesOf(a.id),
  ]);
  const names = new Map<string, string>([
    [a.recruiterEmail, owner ? "You" : "The owner"],
    ...reviewers.map((r) => [r.email, r.email === email ? "You" : r.name] as [string, string]),
  ]);
  const reviewerOf = (by?: string) => names.get(by || a.recruiterEmail) ?? by ?? "";
  const snapshots = media.filter((m) => m.kind !== "recording");
  const member = members.find((m) => m.slug === inv.slug);
  const done = siblings.filter((s) => s.status === "submitted");
  const at = done.findIndex((s) => s.id === inv.id);
  const prev = at > 0 ? done[at - 1] : null;
  const next = at >= 0 && at < done.length - 1 ? done[at + 1] : null;
  const name = person?.name ?? inv.slug;
  const minutes =
    inv.startedAt && inv.submittedAt
      ? Math.round((new Date(inv.submittedAt).getTime() - new Date(inv.startedAt).getTime()) / 60_000)
      : null;
  const foul = events.filter((e) => FOUL_KINDS.includes(e.kind)).length;
  const sections = [...new Set(items.map((i) => i.section || "Questions"))];

  if (inv.status !== "submitted")
    return (
      <main className="rc-page hr">
        <p className="rc-empty">
          {name} has not submitted yet. <Link href={`/recruit/assessments/${a.id}/results`}>Back to results</Link>
        </p>
      </main>
    );

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href={`/recruit/assessments/${a.id}/results`}>← {a.title}</Link>
          </div>
          <h1>{name}</h1>
          <p>
            Submitted {inv.submittedAt && <LocalTime iso={inv.submittedAt} format="datetime" />}
            {minutes !== null ? ` · ${minutes} of ${a.timeLimitMin + inv.extraMinutes} minutes` : ""}
          </p>
        </div>
        <div className="hr-actions">
          {prev && (
            <Link href={`/recruit/review/${prev.id}`} className="sp-btn sp-btn--ghost">
              ← Previous
            </Link>
          )}
          {next && (
            <Link href={`/recruit/review/${next.id}`} className="sp-btn sp-btn--ghost">
              Next person →
            </Link>
          )}
        </div>
      </div>
      <div className="hr-grid2">
        <section className="hr-card" aria-label="Answers">
          <div className="hr-card-h">
            <h2>Answers</h2>
            <span className="hr-muted">
              <b style={{ color: "var(--ink)" }}>{score.confirmed}</b> of {score.max} confirmed
              {score.waiting ? ` · ${score.waiting} waiting for you` : ""}
            </span>
          </div>
          {sections.map((sec) => (
            <div key={sec}>
              {sections.length > 1 && (
                <div className="hr-qa" style={{ background: "var(--paper-sunken)", paddingBlock: 8 }}>
                  <b>{sec}</b>
                </div>
              )}
              {items
                .filter((it) => (it.section || "Questions") === sec)
                .map((it) => {
                  const n = items.indexOf(it) + 1;
                  const v = answers.get(it.id);
                  const m = counting.get(it.id);
                  const s = latestSuggestion(marks, it.id);
                  return (
                    <div key={it.id} className="hr-qa">
                      <div className="hr-row" style={{ justifyContent: "space-between" }}>
                        <b>
                          Q{n} · {it.prompt.length > 90 ? `${it.prompt.slice(0, 90)}…` : it.prompt}
                        </b>
                        {differ.has(it.id) ? (
                          <span className="hr-st hr-st--needs">Needs you · differ by {differ.get(it.id)}</span>
                        ) : m ? (
                          <span className="hr-st hr-st--submitted">
                            {m.points} of {it.points} ·{" "}
                            {m.source === "auto"
                              ? "marked automatically"
                              : m.comment?.startsWith("Average of")
                                ? m.comment.toLowerCase()
                                : `mark by ${reviewerOf(m.by).toLowerCase() === "you" ? "you" : reviewerOf(m.by)}`}
                          </span>
                        ) : (
                          <span className="hr-st hr-st--offer">Waiting for a mark</span>
                        )}
                      </div>
                      <span className="hr-fine">{KIND_LABEL[it.kind]}</span>
                      {TASK_KINDS.includes(it.kind) ? (
                        (() => {
                          const task = reviewTask(it, {
                            marks,
                            pins,
                            media,
                            attachments: files.get(it.id) ?? [],
                            answerMediaId: v && "mediaId" in v ? v.mediaId : null,
                            names,
                          });
                          return task ? (
                            <TaskAnswer inviteId={inv.id} itemId={it.id} task={task} value={v} canPin />
                          ) : null;
                        })()
                      ) : it.kind === "single" || it.kind === "multi" ? (
                        <Choice it={it} v={v} />
                      ) : it.kind === "file" ? (
                        (files.get(it.id) ?? []).length ? (
                          (files.get(it.id) ?? []).map((f) => (
                            <a
                              key={f.id}
                              href={`/api/assess/file/${f.id}`}
                              className="hr-choice"
                              style={{ textDecoration: "none", color: "inherit" }}
                            >
                              <b style={{ flex: 1 }}>{f.name}</b>
                              <span className="hr-fine">{Math.max(1, Math.round(f.size / 1024))} KB · Download</span>
                            </a>
                          ))
                        ) : (
                          <div className="hr-ans hr-muted">No file uploaded.</div>
                        )
                      ) : (
                        <Answer text={text(v)} quote={s?.quote ?? ""} />
                      )}
                      {it.kind !== "single" && it.kind !== "multi" && it.answerKey && (
                        <span className="hr-fine">
                          Accepted:{" "}
                          {"accept" in it.answerKey
                            ? it.answerKey.accept.join(", ")
                            : "truth" in it.answerKey
                              ? it.answerKey.truth
                                ? "True"
                                : "False"
                              : "value" in it.answerKey
                                ? `${it.answerKey.value} (± ${it.answerKey.tolerance})`
                                : ""}
                        </span>
                      )}
                      {it.guide.length > 0 && (
                        <div className="hr-guide">
                          {it.guide.map((g, k) => (
                            <div key={k}>
                              <span>{g.text}</span>
                              <span className="hr-muted">{g.points}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {s && (
                        <div className="hr-ai">
                          <span className="hr-ai-lb">
                            AI suggestion · {s.points} of {it.points} · confidence {s.confidence || "low"}
                          </span>
                          {s.comment && <span>{s.comment}</span>}
                          <span className="hr-fine">A suggestion only. Your mark is the one that counts.</span>
                        </div>
                      )}
                      {(() => {
                        const by = marks.filter((x) => x.itemId === it.id && x.source === "recruiter");
                        const latest = new Map<string, (typeof by)[number]>();
                        for (const x of by) latest.set(x.by || a.recruiterEmail, x);
                        return latest.size > 1 ? (
                          <div className="hr-guide" aria-label="Marks by reviewer">
                            {[...latest.entries()].map(([who, x]) => (
                              <div key={who}>
                                <span>
                                  {reviewerOf(who)}
                                  {x.comment ? ` · ${x.comment}` : ""}
                                </span>
                                <span className="hr-muted">
                                  {x.points} of {it.points}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : null;
                      })()}
                      {(!isAutoKind(it.kind) || m?.source === "recruiter") && (
                        <MarkForm
                          inviteId={inv.id}
                          itemId={it.id}
                          max={it.points}
                          current={(() => {
                            const mine = [...marks]
                              .filter(
                                (x) =>
                                  x.itemId === it.id &&
                                  x.source === "recruiter" &&
                                  (owner ? !x.by || x.by === email : x.by === email),
                              )
                              .pop();
                            return mine
                              ? mine.points
                              : m && (it.kind === "short" || it.kind === "code")
                                ? m.points
                                : null;
                          })()}
                          suggested={s?.points ?? null}
                          canSuggest={it.kind !== "file" && it.kind !== "design"}
                        />
                      )}
                    </div>
                  );
                })}
            </div>
          ))}
        </section>
        <aside style={{ display: "grid", gap: 16 }}>
          <section className="hr-card hr-pad">
            <b>Integrity report</b>
            <span className="hr-fine">
              Standard checks. Events are recorded, never an automatic fail.{foul ? ` ${foul} recorded.` : ""}
            </span>
            <div className="hr-tl">
              {events.map((e, k) => (
                <div key={k}>
                  <time>
                    <LocalTime iso={e.at} format="time" />
                  </time>
                  <span className={FOUL_KINDS.includes(e.kind) ? "w" : ""}>
                    {EVENT_TEXT[e.kind]}
                    {e.detail ? ` · ${e.detail}` : ""}
                  </span>
                </div>
              ))}
            </div>
            {inv.candidateNote && (
              <div className="hr-ans">
                <b>Their note:</b> {inv.candidateNote}
              </div>
            )}
          </section>
          {(a.strict.camera || a.strict.screen) && (
            <section className="hr-card hr-pad">
              <b>Strict checks</b>
              <span className="hr-fine">
                {snapshots.length} {snapshots.length === 1 ? "still" : "stills"}, one every two minutes. Kept for 90
                days. Notes are hints for you, never a decision.
              </span>
              {snapshots.length === 0 && <span className="hr-fine">No stills were received.</span>}
              <div className="hr-snaps">
                {snapshots.map((m) => {
                  const url = mediaUrl(m.id);
                  return (
                    <figure key={m.id}>
                      {url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link to the API
                        <img src={url} alt={`${m.kind === "camera" ? "Camera" : "Screen"} still`} loading="lazy" />
                      ) : (
                        <span className="hr-fine">Unavailable</span>
                      )}
                      <figcaption>
                        <LocalTime iso={m.createdAt} format="time" /> · {m.kind === "camera" ? "Camera" : "Screen"}
                        {m.flags.map((f) => (
                          <span key={f} className="hr-st hr-st--offer">
                            {f}
                          </span>
                        ))}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </section>
          )}
          <section className="hr-card hr-pad">
            <b>Score so far</b>
            <div className="hr-kv">
              <div>
                <span>Confirmed</span>
                <b>
                  {score.confirmed} / {score.max}
                </b>
              </div>
              <div>
                <span>Waiting for you</span>
                <b>{score.waiting}</b>
              </div>
              {a.passMark !== null && (
                <div>
                  <span>Pass mark</span>
                  <b>{a.passMark}</b>
                </div>
              )}
            </div>
            <div className="hr-prog">
              <i style={{ width: `${score.max ? (score.confirmed / score.max) * 100 : 0}%` }} />
            </div>
            <span className="hr-fine">Final once every answer is confirmed.</span>
            {reviewers.length > 0 && (
              <span className="hr-fine">
                Marked with: {reviewers.map((r) => (r.email === email ? "you" : r.name)).join(", ")}
                {owner ? "" : `. ${names.get(a.recruiterEmail)} has the final say.`}
              </span>
            )}
          </section>
          {member && (
            <section className="hr-card hr-pad">
              <b>Next step</b>
              <span className="hr-fine">Now in {STAGE_LABEL[member.stage]}.</span>
              <MoveMenu roleId={a.roleId} slug={inv.slug} name={name} stage={member.stage} />
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
