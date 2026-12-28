import type { PlannedCall, SavedCv } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { Keys } from "@/components/call-dock";
import { CallSetup, SampleCall } from "@/components/call-setup";
import { PlanCall } from "@/components/planned";
import { When } from "@/components/stage";
import { load, requirePerson } from "@/lib/session";
import "@/components/call.css";

export const metadata: Metadata = { title: "Start a call" };

export default async function LivePage({ searchParams }: { searchParams: Promise<{ cv?: string | string[] }> }) {
  const { cv } = await searchParams;
  const { features, voice } = await requirePerson();
  const [planned, cvs] = await Promise.all([
    load<PlannedCall[]>("/v1/calls/planned"),
    features.callCvs ? load<SavedCv[]>("/v1/cvs") : null,
  ]);
  if (!features.live)
    return (
      <section className="stack" role="status">
        <h1>Live calls are paused</h1>
        <p className="mut">They will open again soon. You can still read your past calls and practise.</p>
        <div className="btns">
          <Link className="btn primary" href="/practice">
            Practise instead
          </Link>
        </div>
      </section>
    );
  return (
    <>
      <div className="head">
        <h1>Start a call</h1>
      </div>
      <div className="two">
        <CallSetup
          key={String(cv ?? "")}
          voice={voice}
          see={features.screenshots}
          cvs={cvs}
          cv={cvs?.find((c) => c.id === cv)?.id ?? null}
        />
        <div className="plains">
          <Keys />
          <SampleCall />
          <section className="plain stack" aria-labelledby="ahead">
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
              <p className="mut small">Add your next interview and Recall works out what they are likely to ask.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
