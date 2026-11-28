import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { LocalTime } from "@/components/cms/LocalTime";
import { CandidateNote, DeviceCheck, InviteChoice, RateAndContinue } from "@/components/assess/Steps";
import { TakeRunner } from "@/components/assess/TakeRunner";
import { EVENT_TEXT, FOUL_KINDS, KIND_LABEL, type AnswerValue } from "@/content/assessments";
import { deadlineOf, myInvite, progressOf } from "@/lib/hiring";
import { requireAccount } from "@/lib/session";
import { hiring } from "@/lib/store";

export const metadata = { title: "Assessment" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> };

function Bar({ right }: { right?: React.ReactNode }) {
  return (
    <header className="ax-bar">
      <Link href="/dashboard" aria-label="Dosinex dashboard" style={{ display: "flex" }}>
        <Logo height={22} />
      </Link>
      <span style={{ flex: 1 }} />
      {right ?? (
        <Link href="/dashboard/assessments" className="sp-btn sp-btn--ghost ax-hide-sm">
          Back to dashboard
        </Link>
      )}
    </header>
  );
}

export default async function AssessPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { step } = await searchParams;
  const { account } = await requireAccount();
  const now = new Date();
  const inv = /^[0-9a-f-]{36}$/.test(id) ? await myInvite(account.slug, id, now) : null;
  if (!inv) notFound();
  const a = inv.assessment;
  const { items, answers, answered } = await progressOf(inv);
  const kinds = new Map<string, number>();
  for (const it of items) kinds.set(KIND_LABEL[it.kind], (kinds.get(KIND_LABEL[it.kind]) ?? 0) + 1);
  const notOpen = a.opensAt && new Date(a.opensAt) > now;

  // ── Taking it ──
  if (inv.effective === "in_progress") {
    const deadline = deadlineOf(inv)!;
    const files: Record<string, { id: string; name: string; size: number }[]> = {};
    const attachments: Record<string, { id: string; name: string; size: number }[]> = {};
    for (const it of items.filter((i) => i.kind === "file" || i.kind === "review")) {
      attachments[it.id] = await hiring().filesForItem(it.id, null);
      if (it.kind === "file") files[it.id] = await hiring().filesForItem(it.id, inv.id);
    }
    const events = await hiring().events(inv.id);
    const saved: Record<string, AnswerValue> = Object.fromEntries(answers);
    return (
      <TakeRunner
        inviteId={inv.id}
        title={a.title}
        company={inv.company}
        // The answer key and scoring guide never reach the browser.
        items={items.map((it) => ({
          id: it.id,
          kind: it.kind,
          prompt: it.prompt,
          options: it.options,
          points: it.points,
          section: it.section,
        }))}
        saved={saved}
        files={files}
        attachments={attachments}
        deadline={deadline.toISOString()}
        serverNow={now.toISOString()}
        onePerScreen={a.onePerScreen}
        foulSoFar={events.filter((e) => FOUL_KINDS.includes(e.kind)).length}
      />
    );
  }

  // ── Submitted: receipt and rating, then what happens next ──
  if (inv.effective === "submitted") {
    const events = await hiring().events(inv.id);
    const minutes =
      inv.startedAt && inv.submittedAt
        ? Math.round((new Date(inv.submittedAt).getTime() - new Date(inv.startedAt).getTime()) / 60_000)
        : null;
    if (step === "next") {
      const others = (await hiring().invitesForSlug(account.slug)).filter(
        (x) => x.id !== inv.id && (x.status === "invited" || x.status === "accepted"),
      );
      return (
        <div className="ax">
          <Bar />
          <main className="ax-wrap">
            <div className="hr-head">
              <div>
                <Link
                  href={`/assess/${inv.id}`}
                  className="hr-fine"
                  style={{ color: "var(--blueprint)", fontWeight: 600 }}
                >
                  ← Your receipt
                </Link>
                <h1 style={{ margin: "6px 0 0", fontSize: "2rem", letterSpacing: "-0.02em" }}>What happens next</h1>
                <p className="hr-muted" style={{ margin: 0 }}>
                  {a.title} · {inv.company} · {inv.roleTitle}
                </p>
              </div>
              <span className="hr-st hr-st--submitted" style={{ padding: "6px 14px", fontSize: "0.86rem" }}>
                Submitted {inv.submittedAt && <LocalTime iso={inv.submittedAt} format="datetime" />}
              </span>
            </div>
            <div className="ax-two" style={{ gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)" }}>
              <section className="hr-card hr-pad" aria-labelledby="next-h">
                <h2 id="next-h" style={{ margin: 0, fontSize: "1.05rem" }}>
                  The next steps
                </h2>
                <ol className="ax-steps">
                  <li className="on">
                    <span>1</span>
                    <div>
                      <b>Submitted</b>
                      <small>Your answers and files are saved and can no longer change.</small>
                    </div>
                  </li>
                  <li className="now">
                    <span>2</span>
                    <div>
                      <b>{inv.company} marks it</b>
                      <small>
                        Choice questions are marked already. The recruiter reads your written answers and files.
                      </small>
                    </div>
                  </li>
                  <li>
                    <span>3</span>
                    <div>
                      <b>The window closes</b>
                      <small>
                        {a.closesAt ? <LocalTime iso={a.closesAt} format="datetime" /> : "When the recruiter closes it"}
                        . Results are usually reviewed after everyone has finished.
                      </small>
                    </div>
                  </li>
                  <li>
                    <span>4</span>
                    <div>
                      <b>You hear back</b>
                      <small>By email and in your Leads. Your score stays private between you and them.</small>
                    </div>
                  </li>
                </ol>
              </section>
              <div style={{ display: "grid", gap: 20 }}>
                <section className="hr-card hr-pad" aria-labelledby="rec-h">
                  <h2 id="rec-h" style={{ margin: 0, fontSize: "1.05rem" }}>
                    Recorded during your assessment
                  </h2>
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
                  <span className="hr-fine">
                    This is the same record {inv.company} sees. It is never an automatic fail.
                  </span>
                  <CandidateNote inviteId={inv.id} existing={inv.candidateNote} />
                </section>
                <section className="hr-card hr-pad" aria-labelledby="wait-h">
                  <h2 id="wait-h" style={{ margin: 0, fontSize: "1.05rem" }}>
                    While you wait
                  </h2>
                  <div className="hr-row" style={{ justifyContent: "space-between" }}>
                    <span>
                      <b>Keep your page current</b>
                      <span className="hr-fine" style={{ display: "block" }}>
                        Hiring teams look at it next to your answers.
                      </span>
                    </span>
                    <Link href="/dashboard/profile" className="sp-btn sp-btn--ghost">
                      Update your page
                    </Link>
                  </div>
                  {others.length > 0 && (
                    <div className="hr-row" style={{ justifyContent: "space-between" }}>
                      <span>
                        <b>
                          {others.length} more {others.length === 1 ? "invitation" : "invitations"}
                        </b>
                        <span className="hr-fine" style={{ display: "block" }}>
                          {others[0]!.assessment.title} from {others[0]!.company}
                        </span>
                      </span>
                      <Link href={`/assess/${others[0]!.id}`} className="sp-btn sp-btn--ghost">
                        Open
                      </Link>
                    </div>
                  )}
                </section>
              </div>
            </div>
            <div className="hr-row" style={{ justifyContent: "flex-end" }}>
              <Link href="/dashboard" className="sp-btn sp-btn--primary">
                Back to dashboard
              </Link>
            </div>
          </main>
        </div>
      );
    }
    return (
      <div className="ax">
        <Bar />
        <main className="ax-wrap">
          <section className="hr-card hr-pad" aria-labelledby="done-h" style={{ padding: 32, gap: 22 }}>
            <div className="hr-row" style={{ gap: 20 }}>
              <span className="ax-ic" style={{ width: 64, height: 64, borderRadius: 18 }}>
                <Check size={30} aria-hidden="true" />
              </span>
              <div style={{ display: "grid", gap: 6 }}>
                <h1 id="done-h" style={{ margin: 0, fontSize: "2rem", letterSpacing: "-0.02em" }}>
                  Your answers are in
                </h1>
                <p className="hr-muted" style={{ margin: 0 }}>
                  {inv.company} has your <b>{a.title}</b> for the {inv.roleTitle} role. Nothing else is needed from you.
                </p>
              </div>
            </div>
            <dl className="ax-facts" style={{ gridTemplateColumns: "repeat(4, minmax(0,1fr))", margin: 0 }}>
              <div>
                <span>Answered</span>
                <b>
                  {answered} of {items.length}
                </b>
              </div>
              <div>
                <span>Time taken</span>
                <b>{minutes !== null ? `${minutes} of ${a.timeLimitMin + inv.extraMinutes} min` : "—"}</b>
              </div>
              <div>
                <span>Submitted</span>
                <b>{inv.submittedAt ? <LocalTime iso={inv.submittedAt} format="datetime" /> : "—"}</b>
              </div>
              <div>
                <span>Reference</span>
                <b>{`ASM-${inv.id.slice(0, 4).toUpperCase()}-${inv.id.slice(-4).toUpperCase()}`}</b>
              </div>
            </dl>
            <span className="hr-fine">Your score is not shown here: {inv.company} confirms every mark first.</span>
          </section>
          <RateAndContinue inviteId={inv.id} rated={inv.rating} />
        </main>
      </div>
    );
  }

  // ── Declined or expired ──
  if (inv.effective === "declined" || inv.effective === "expired") {
    return (
      <div className="ax">
        <Bar />
        <main className="ax-wrap">
          <section className="hr-card hr-pad">
            <h1 style={{ margin: 0, fontSize: "1.6rem" }}>
              {inv.effective === "declined" ? "You declined this assessment" : "This assessment has closed"}
            </h1>
            <p className="hr-muted" style={{ margin: 0 }}>
              {inv.effective === "declined"
                ? `${inv.company} has been told. Nothing else is needed from you.`
                : `It closed before it was started, so there is nothing to submit. If you still want to be considered, reply to ${inv.company}'s message.`}
            </p>
            <Link href="/dashboard/assessments" className="sp-btn sp-btn--primary" style={{ justifySelf: "start" }}>
              Back to your assessments
            </Link>
          </section>
        </main>
      </div>
    );
  }

  // ── Invited or accepted: details, then the device check ──
  const accepted = inv.effective === "accepted";
  return (
    <div className="ax">
      <Bar
        right={accepted ? <span className="hr-muted ax-hide-sm">Step 1 of 2 · Check your device</span> : undefined}
      />
      <main className="ax-wrap">
        {accepted ? (
          <>
            <div>
              <h1 style={{ margin: 0, fontSize: "1.8rem", letterSpacing: "-0.02em" }}>Before you start</h1>
              <p className="hr-muted" style={{ margin: "4px 0 0" }}>
                {a.title} · {a.timeLimitMin + inv.extraMinutes} minutes. The timer has not started.
              </p>
            </div>
            {notOpen ? (
              <p className="hr-notice" role="status">
                It opens on <LocalTime iso={a.opensAt!} format="datetime" />. Come back then.
              </p>
            ) : (
              <DeviceCheck inviteId={inv.id} minutes={a.timeLimitMin + inv.extraMinutes} />
            )}
          </>
        ) : (
          <section className="hr-card hr-pad" style={{ padding: 28, gap: 18 }}>
            <div className="hr-row">
              <span className="hr-av" style={{ width: 44, height: 44, borderRadius: 12 }}>
                {inv.company.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <b>{inv.company}</b> invited you to an assessment
                <div className="hr-fine">
                  For the {inv.roleTitle} role · sent by {inv.sender}
                </div>
              </div>
            </div>
            <h1 style={{ margin: 0, fontSize: "1.8rem", letterSpacing: "-0.02em" }}>{a.title}</h1>
            <div className="ax-facts">
              <div>
                <span>Time</span>
                <b>{a.timeLimitMin + inv.extraMinutes} minutes</b>
              </div>
              <div>
                <span>Questions</span>
                <b>{items.length}</b>
              </div>
              <div>
                <span>Closes</span>
                <b>{a.closesAt ? <LocalTime iso={a.closesAt} format="datetime" /> : "—"}</b>
              </div>
            </div>
            <div className="ax-two">
              <div style={{ display: "grid", gap: 14 }}>
                <div style={{ display: "grid", gap: 8 }}>
                  <b>What it contains</b>
                  <ul style={{ margin: 0, paddingLeft: 18, color: "var(--ink-muted)", display: "grid", gap: 4 }}>
                    {[...kinds].map(([k, n]) => (
                      <li key={k}>
                        {n} × {k.toLowerCase()}
                      </li>
                    ))}
                  </ul>
                </div>
                {a.instructions && (
                  <div style={{ display: "grid", gap: 6 }}>
                    <b>Instructions</b>
                    <span className="hr-muted" style={{ whiteSpace: "pre-wrap" }}>
                      {a.instructions}
                    </span>
                  </div>
                )}
                <div style={{ display: "grid", gap: 6 }}>
                  <b>Before you start</b>
                  <span className="hr-muted">
                    A quick check of your connection and battery comes first. The timer starts only when you press
                    Start.
                  </span>
                </div>
              </div>
              <div style={{ display: "grid", gap: 14 }}>
                <div
                  style={{ display: "grid", gap: 8, padding: 16, borderRadius: 12, background: "var(--paper-sunken)" }}
                >
                  <b>What is recorded while you take it</b>
                  <ul style={{ margin: 0, paddingLeft: 18, color: "var(--ink-muted)", display: "grid", gap: 4 }}>
                    <li>When you leave this tab or window, or leave full screen</li>
                    <li>Paste attempts (paste is turned off in answer boxes)</li>
                    <li>When you start and submit</li>
                  </ul>
                  <span className="hr-fine">
                    No camera, no microphone, no screen recording. {inv.company} sees your answers, your score and this
                    record, never your phone or email.
                  </span>
                </div>
                <InviteChoice inviteId={inv.id} company={inv.company} />
              </div>
            </div>
            <span className="hr-fine" style={{ textAlign: "center" }}>
              Accepting does not start the timer. Need more time for accessibility reasons? Reply to {inv.company}
              &apos;s message and ask; they can give you extra time.
            </span>
          </section>
        )}
      </main>
    </div>
  );
}
