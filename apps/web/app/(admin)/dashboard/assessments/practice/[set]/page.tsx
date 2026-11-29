import Link from "next/link";
import { notFound } from "next/navigation";
import { PracticeRunner } from "@/components/assess/PracticeRunner";
import { practiceById, rightAnswer } from "@/content/practice";
import { requireAccount } from "@/lib/session";
import "@/styles/hiring.css";
import "@/styles/tasks.css";

export const metadata = { title: "Practice test" };

export default async function PracticePage({ params }: { params: Promise<{ set: string }> }) {
  await requireAccount();
  const { set: id } = await params;
  const set = practiceById(id);
  if (!set) notFound();
  return (
    <main className="cms-content hr">
      <div className="hr-head">
        <div>
          <div className="hr-crumb">
            <Link href="/dashboard/assessments">Assessments</Link> / Practice
          </div>
          <h1>{set.title}</h1>
          <p>
            {set.items.length} questions · no timer · only you see the result. A warm-up for the kind of questions
            hiring teams send.
          </p>
        </div>
      </div>
      <PracticeRunner
        setId={set.id}
        title={set.title}
        questions={set.items.map((it) => ({
          id: it.id,
          kind: it.kind,
          prompt: it.prompt,
          options: it.options,
          right: rightAnswer(it),
        }))}
      />
    </main>
  );
}
