import type { Cue } from "@dosinex/recall";
import { NotebookText, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CueScreen } from "@/components/cues";
import { load } from "@/lib/session";

export const metadata: Metadata = { title: "Cues" };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function CuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const q = await searchParams;
  const search = one(q.search).slice(0, 100);
  const cues = await load<Cue[]>(`/v1/cues?${new URLSearchParams({ search })}`);
  return (
    <div className="stack">
      <div className="row" style={{ flexWrap: "wrap" }}>
        <div className="stack tight" style={{ gap: 6 }}>
          <h1>Your cues</h1>
          <p className="mut">A few words to glance at while you speak. Check that your interviewer allows notes.</p>
        </div>
        <span className="chip plain">Not listening</span>
      </div>
      <form className="filter" action="/cues" style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
        <input
          className="input"
          style={{ gridColumn: "auto" }}
          name="search"
          defaultValue={search}
          maxLength={100}
          placeholder="Find a story"
          aria-label="Find a story"
        />
        <button className="btn" type="submit">
          <Search size={17} aria-hidden /> Search
        </button>
      </form>
      {cues.length ? (
        <CueScreen key={`${search}|${one(q.open)}`} cues={cues} open={one(q.open)} />
      ) : (
        <section className="card stack" style={{ justifyItems: "start" }}>
          <span className="tile">
            <NotebookText size={20} aria-hidden />
          </span>
          <h2>{search ? "No story matches that" : "No cues yet"}</h2>
          <p className="mut">
            {search ? "Try another word." : "Save an answer after a practice, or make cues from a story you kept."}
          </p>
          <div className="btns">
            {search ? (
              <Link className="btn" href="/cues">
                Show them all
              </Link>
            ) : (
              <>
                <Link className="btn primary" href="/practice">
                  Start a practice
                </Link>
                <Link className="btn" href="/memory?state=kept&kind=story">
                  My stories
                </Link>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
