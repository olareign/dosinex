import { candidateAllowance, currentSettings } from "@/lib/plans";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScheduleForm } from "@/components/hiring/ScheduleForm";
import { allowanceWindow } from "@/content/assessments";
import { peopleFor } from "@/lib/hiring";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";

export const metadata = { title: "Schedule an assessment" };

const fmt = (d: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(d);

export default async function SchedulePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { email, recruiter, access } = await getRecruitContext();
  const a = /^[0-9a-f-]{36}$/.test(id) ? await hiring().getAssessment(email, id) : null;
  if (!a) notFound();
  const [members, people, invites, items] = await Promise.all([
    hiring().members(email, a.roleId),
    peopleFor(recruiter.isDemo),
    hiring().invites(email, a.id),
    hiring().items(a.id),
  ]);
  const now = new Date();
  const w = allowanceWindow(recruiter, now, candidateAllowance(await currentSettings()));
  const used = await hiring().invitesSince(email, w.from);
  const invited = new Set(invites.map((i) => i.slug));
  const list = members
    .filter((m) => people.has(m.slug) && m.stage !== "hired" && m.stage !== "not_a_fit")
    .map((m) => ({
      slug: m.slug,
      name: people.get(m.slug)!.name,
      headline: people.get(m.slug)!.headline,
      stage: m.stage,
      invited: invited.has(m.slug),
    }));

  return (
    <main className="rc-page hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href={`/recruit/assessments/${a.id}`}>← Back to the assessment</Link>
          </div>
          <h1>Schedule: {a.title}</h1>
          <p>
            {items.length} questions · {a.timeLimitMin} minutes. Choose who takes it and when.
          </p>
        </div>
      </div>
      {!access.active ? (
        <p className="rc-empty">
          Your free trial has ended. <Link href="/recruit/billing">Choose a plan</Link> to send assessments.
        </p>
      ) : items.length === 0 ? (
        <p className="rc-empty">
          Add at least one question first. <Link href={`/recruit/assessments/${a.id}`}>Back to the assessment</Link>
        </p>
      ) : (
        <ScheduleForm
          assessmentId={a.id}
          people={list}
          left={Math.max(0, w.limit - used)}
          limit={w.limit}
          resets={
            w.resetsAt
              ? `Recruiter plan. Resets on ${fmt(w.resetsAt)}.`
              : "Free trial allowance. A plan gives 10 a month."
          }
        />
      )}
    </main>
  );
}
