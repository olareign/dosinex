import type { CallSummary, MemoryCounts, Page } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { CallSetup } from "@/components/call-setup";
import { Pager } from "@/components/pager";
import { Day } from "@/components/ui";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Live call" };

export default async function LivePage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page } = await searchParams;
  const { features } = await requirePerson();
  const [past, counts] = await Promise.all([
    load<Page<CallSummary>>(`/v1/calls?page=${encodeURIComponent(String(page ?? 1))}`),
    load<MemoryCounts>("/v1/memory/counts"),
  ]);
  return (
    <>
      <div className="head">
        <h1>Help during a live call</h1>
        <p className="mut">
          Recall listens for questions and reminds you of your own work. Afterwards it tells you how it went.
        </p>
      </div>
      <div className="two">
        {features.live ? (
          <CallSetup />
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
        <div className="stack" style={{ gridTemplateRows: "auto 1fr" }}>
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
            <h2 id="open">In the open</h2>
            <ul className="stack tight">
              <li>If you share your screen, Recall can be seen on it.</li>
              <li>Reminders come from your own work. Anything else is marked “Not in your memory or CV”.</li>
              <li>The sound is not kept, and what was said is let go after your remarks are written.</li>
            </ul>
          </section>
        </div>
      </div>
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
