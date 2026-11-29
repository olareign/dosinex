import { notFound, redirect } from "next/navigation";
import { TakeRunner } from "@/components/assess/TakeRunner";
import { FOUL_KINDS, type AnswerValue } from "@/content/assessments";
import { deadlineOf, myInvite, progressOf } from "@/lib/hiring";
import { requireAccount } from "@/lib/session";
import { hiring } from "@/lib/store";
import { publicTasks } from "@/lib/public-task";

export const metadata = { title: "Assessment" };

/**
 * The test itself, full window with no menu so nothing invites a wander. Everything before it (the invitation, the
 * device check) and after it (the receipt, what happens next) lives inside the dashboard, menu and all.
 */
export default async function TakePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { account } = await requireAccount();
  const now = new Date();
  const inv = /^[0-9a-f-]{36}$/.test(id) ? await myInvite(account.slug, id, now) : null;
  if (!inv) notFound();
  if (inv.effective !== "in_progress") redirect(`/dashboard/assessments/${inv.id}`);
  const a = inv.assessment;
  const { items, answers } = await progressOf(inv);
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
      deadline={deadlineOf(inv)!.toISOString()}
      serverNow={now.toISOString()}
      onePerScreen={a.onePerScreen}
      foulSoFar={events.filter((e) => FOUL_KINDS.includes(e.kind)).length}
      tasks={await publicTasks(items)}
      strict={{ camera: Boolean(a.strict.camera), screen: Boolean(a.strict.screen) }}
    />
  );
}
