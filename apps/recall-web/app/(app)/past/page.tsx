import type { CallSummary, Page } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { Pager } from "@/components/pager";
import { Day } from "@/components/ui";
import { load, requirePerson } from "@/lib/session";
import "@/components/call.css";

export const metadata: Metadata = { title: "Past calls" };

export default async function PastPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page } = await searchParams;
  await requirePerson();
  const past = await load<Page<CallSummary>>(`/v1/calls?page=${encodeURIComponent(String(page ?? 1))}`);
  return (
    <>
      <div className="head">
        <h1>Past calls</h1>
        <p className="mut">
          {past.total
            ? `${past.total} ${past.total === 1 ? "call" : "calls"}. Open one to see how it went and what was said.`
            : "Your calls show here once they end, with how they went and what was said."}
        </p>
      </div>
      {past.total ? (
        <section aria-label="Your calls">
          <ul className="rows calls">
            {past.items.map((c) => (
              <li key={c.id}>
                <Link href={c.ended ? `/past/${c.id}` : `/live/${c.id}`}>
                  <span>
                    <h2 className="wrap">
                      {c.title}
                      {c.company && `, ${c.company}`}
                    </h2>
                    <span className="mut small wrap">
                      {c.ended ? c.headline || "Too little was heard to say how it went" : "Not ended yet"}
                    </span>
                  </span>
                  <span className="mut small when">
                    <Day at={c.createdAt} />
                    <br />
                    {c.ended ? `${Math.max(1, Math.round(c.seconds / 60))} min` : "Carry on"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Pager path="/past" query={{}} {...past} />
        </section>
      ) : (
        <Link className="btn primary" href="/live">
          Start a call
        </Link>
      )}
    </>
  );
}
