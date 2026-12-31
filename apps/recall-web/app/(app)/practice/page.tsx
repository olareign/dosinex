import type { Home, MemoryCounts, Page, PracticeSummary, Share } from "@dosinex/recall";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Pager } from "@/components/pager";
import { PracticeSetup, SoundCheck } from "@/components/practice-setup";
import { Progress } from "@/components/progress";
import { Day } from "@/components/ui";
import { inDesktopApp } from "@/lib/app-mode";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Practice" };

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page } = await searchParams;
  const { features } = await requirePerson();
  if (await inDesktopApp()) return <DeskPractice open={features.practice} />;
  const [past, counts, shares, home] = await Promise.all([
    load<Page<PracticeSummary>>(`/v1/practices?page=${encodeURIComponent(String(page ?? 1))}`),
    load<MemoryCounts>("/v1/memory/counts"),
    load<Share[]>("/v1/dosinex/shares"),
    load<Home>("/v1/home"),
  ]);
  const jobs = shares
    .filter((s) => s.kind === "version" && s.jobTitle)
    .map((s) => ({ title: s.jobTitle, company: s.jobCompany }));
  return (
    <>
      <div className="head">
        <h1>Practice</h1>
        <p className="mut">Answer out loud. Recall says what worked and picks one thing to change.</p>
      </div>
      <div className="two">
        {features.practice ? (
          <PracticeSetup jobs={jobs} />
        ) : (
          <section className="card stack" role="status" style={{ alignContent: "start" }}>
            <h2>New practices are paused</h2>
            <p className="mut">They will open again soon. You can still read your old practices and use your cues.</p>
            <div className="btns">
              <Link className="btn primary" href="/cues">
                Open my cues
              </Link>
            </div>
          </section>
        )}
        <div className="stack" style={{ gridTemplateRows: "auto 1fr" }}>
          {features.practice && features.speaking && <SoundCheck />}
          <section className="card stack" aria-labelledby="uses">
            <h2 id="uses">What Recall will use</h2>
            <p>
              {counts.kept
                ? `${counts.kept} ${counts.kept === 1 ? "item" : "items"} you kept.`
                : "Nothing yet, so the questions will be general."}
              {counts.waiting > 0 && ` ${counts.waiting} more to check.`}
            </p>
            <Link className="btn" href={counts.waiting ? "/memory?state=waiting" : "/memory/add"}>
              {counts.waiting ? "Check items" : "Add history"}
            </Link>
          </section>
        </div>
      </div>
      {home.covered.answers > 0 && (
        <section aria-labelledby="progress" style={{ marginTop: 28 }}>
          <h2 id="progress" className="sr">
            How your practice is going
          </h2>
          <Progress home={home} />
        </section>
      )}
      {past.total > 0 && (
        <section className="card stack" aria-labelledby="past" style={{ marginTop: 18 }}>
          <h2 id="past">Your practices</h2>
          <ul className="rows">
            {past.items.map((p) => (
              <li key={p.id} className="row">
                <div>
                  <h3 className="wrap">{p.jobTitle}</h3>
                  <p className="mut small">
                    {p.company ? `${p.company}. ` : ""}
                    <Day at={p.createdAt} />. {p.answeredCount} of {p.questionCount} answered
                  </p>
                </div>
                <Link className="btn" href={`/practice/${p.id}`}>
                  {p.finished ? "Look back" : "Carry on"}
                </Link>
              </li>
            ))}
          </ul>
          <Pager path="/practice" query={{}} {...past} />
        </section>
      )}
    </>
  );
}

/** In the desktop app: only what starting a practice needs (the mockup's step 5a). */
function DeskPractice({ open }: { open: boolean }) {
  return (
    <section className="deskcard deskset" aria-labelledby="practise">
      <div className="bar">
        <Link href="/start" className="back" aria-label="Back to start">
          <ChevronLeft size={20} aria-hidden />
        </Link>
        <h1 id="practise">Practice a call</h1>
      </div>
      <div className="body">
        {open ? (
          <PracticeSetup jobs={[]} desk />
        ) : (
          <p role="status" className="mut">
            New practices are paused for now. They will open again soon.
          </p>
        )}
      </div>
    </section>
  );
}
