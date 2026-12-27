import type { CallSummary, Home, MemoryCounts, Page, PlannedCall, SavedCv } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { CallSetup } from "@/components/call-setup";
import { PlanCall } from "@/components/planned";
import { Pager } from "@/components/pager";
import { Glimpse, When } from "@/components/stage";
import { Day } from "@/components/ui";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Live call" };

export default async function LivePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; cv?: string | string[] }>;
}) {
  const { page, cv } = await searchParams;
  const { features, voice } = await requirePerson();
  const [past, counts, planned, home, cvs] = await Promise.all([
    load<Page<CallSummary>>(`/v1/calls?page=${encodeURIComponent(String(page ?? 1))}`),
    load<MemoryCounts>("/v1/memory/counts"),
    load<PlannedCall[]>("/v1/calls/planned"),
    load<Home>("/v1/home"),
    features.callCvs ? load<SavedCv[]>("/v1/cvs") : null,
  ]);
  return (
    <>
      <div className="head">
        <h1>Live calls</h1>
        <p className="mut">
          Recall listens for questions and reminds you of your own work. Afterwards it writes remarks on how you did.
        </p>
      </div>
      <div className="two">
        {features.live ? (
          <CallSetup key={String(cv ?? "")} voice={voice} cvs={cvs} cv={cvs?.find((c) => c.id === cv)?.id ?? null} />
        ) : (
          <section className="card stack" role="status" style={{ alignContent: "start" }}>
            <h2>Live calls are paused</h2>
            <p className="mut">They will open again soon. You can still read your old remarks and practise.</p>
            <div className="btns">
              <Link className="btn primary" href="/practice">
                Practise instead
              </Link>
            </div>
          </section>
        )}
        <div className="stack" style={{ gridTemplateRows: "auto auto 1fr" }}>
          <Glimpse help={home.shows[0]} />
          <section className="card stack" aria-labelledby="uses">
            <h2 id="uses">What Recall will use</h2>
            <p>
              {counts.kept
                ? `${counts.kept} ${counts.kept === 1 ? "item" : "items"} you kept.`
                : "Nothing yet, so it has none of your stories to remind you of."}
              {counts.waiting > 0 && ` ${counts.waiting} more to check.`}
            </p>
            <Link className="btn" href={counts.waiting ? "/memory?state=waiting" : "/memory/add"}>
              {counts.waiting ? "Check items" : "Add history"}
            </Link>
          </section>
          <section className="card stack" aria-labelledby="open">
            <h2 id="open">What is seen and kept</h2>
            <ul className="bullets">
              <li>If you share your screen, Recall can be seen on it.</li>
              <li>Reminders come from your own work. Anything else is marked “Not in your memory or CV”.</li>
              <li>A screenshot is read once to answer it, and never kept.</li>
              <li>The sound is not kept, and what was said is not kept once your remarks are written.</li>
            </ul>
          </section>
        </div>
      </div>
      {features.live && (
        <section className="card stack" aria-labelledby="ahead" style={{ marginTop: 18 }}>
          <div className="row">
            <h2 id="ahead">Calls coming up</h2>
            <PlanCall cvs={cvs} />
          </div>
          {planned.length ? (
            <ul className="rows">
              {planned.map((c) => (
                <li key={c.id} className="row">
                  <div>
                    <h3 className="wrap">
                      {c.title}
                      {c.company && ` with ${c.company}`}
                    </h3>
                    <p className="mut small">
                      <When at={c.plannedFor} />
                      {c.likely.length > 0 &&
                        `. A story ready for ${c.likely.filter((q) => q.item).length} of ${c.likely.length} likely questions`}
                    </p>
                  </div>
                  <Link className="btn" href={`/live/${c.id}`}>
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mut">Add your next interview and Recall works out what they are likely to ask.</p>
          )}
        </section>
      )}
      {past.total > 0 && (
        <section className="card stack" aria-labelledby="past" style={{ marginTop: 18 }}>
          <h2 id="past">Your calls</h2>
          <ul className="rows">
            {past.items.map((c) => (
              <li key={c.id} className="row">
                <div>
                  <h3 className="wrap">{c.title}</h3>
                  <p className="mut small wrap">
                    {c.company ? `${c.company}. ` : ""}
                    <Day at={c.createdAt} />. {c.ended ? c.headline || "Too little was heard" : "Not ended yet"}
                  </p>
                </div>
                <Link className="btn" href={`/live/${c.id}`}>
                  {c.ended ? "Remarks" : "Carry on"}
                </Link>
              </li>
            ))}
          </ul>
          <Pager path="/live" query={{}} {...past} />
        </section>
      )}
    </>
  );
}
