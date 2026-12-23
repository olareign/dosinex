import type { Home } from "@dosinex/recall";
import { Check, Copy, Mic, NotebookText, Pencil, Star, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Day } from "@/components/ui";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Home" };
const ICON = { check: TriangleAlert, cue: NotebookText, again: Mic, start: Star };

export default async function HomePage() {
  const [me, home] = await Promise.all([requirePerson(), load<Home>("/v1/home")]);
  const first = me.name.split(" ")[0];
  const fresh = home.practices === 0;
  const stats = [
    { text: "Practices done", n: home.practices, Icon: Mic, tone: "", href: "/practice" },
    { text: "Stories ready", n: home.stories, Icon: Star, tone: "okt", href: "/memory?state=kept&kind=story" },
    { text: "Answers saved", n: home.saved, Icon: Check, tone: "okt", href: "/cues" },
    { text: "Items to check", n: home.toCheck, Icon: Pencil, tone: "warnt", href: "/memory?state=waiting" },
  ];
  return (
    <div className="stack wide">
      <section className="hero">
        <div className="stack tight" style={{ gap: 6 }}>
          <h1>{fresh ? `Welcome, ${first}` : `You are doing well, ${first}`}</h1>
          <p>
            {fresh
              ? "Add what you have done, then practise with it. The first practice takes about ten minutes."
              : home.saved
                ? `You have ${home.saved} ${home.saved === 1 ? "answer" : "answers"} ready to use. One more practice today?`
                : "Save an answer you like and its cues are kept for you."}
          </p>
        </div>
        <Link className="btn primary" href="/practice">
          <Mic size={18} aria-hidden /> Start a practice
        </Link>
      </section>
      <section className="stats" aria-label="Your numbers">
        {stats.map(({ text, n, Icon, tone, href }) => (
          <Link key={text} className="card stat" href={href}>
            <span className={`tile ${tone}`}>
              <Icon size={20} aria-hidden />
            </span>
            <span>
              <span className="mut small">{text}</span>
              <b>{n}</b>
            </span>
          </Link>
        ))}
      </section>
      <div className="two">
        <section className="card" aria-labelledby="recent">
          <h2 id="recent" style={{ marginBottom: 14 }}>
            Recent answers
          </h2>
          {home.recent.length ? (
            <ul className="rows">
              {home.recent.map((r, i) => (
                <li key={i} className="row">
                  <div>
                    <h3>
                      <Link href={`/practice/${r.practiceId}`} style={{ textDecoration: "none" }}>
                        {r.question}
                      </Link>
                    </h3>
                    <p className="mut small">
                      <Day at={r.createdAt} />. Covered {r.covered} of 4
                    </p>
                  </div>
                  <span className={`chip ${r.saved ? "okc" : ""}`}>{r.saved ? "Saved" : "Try again"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mut">Your answers show here after your first practice.</p>
          )}
        </section>
        <section className="card" aria-labelledby="attention">
          <h2 id="attention" style={{ marginBottom: 14 }}>
            Needs your attention
          </h2>
          {home.attention.length ? (
            <ul className="stack">
              {home.attention.map((a) => {
                const Icon = ICON[a.kind];
                return (
                  <li key={a.kind}>
                    <Link href={a.href} style={{ display: "flex", gap: 13, textDecoration: "none" }}>
                      <span className={`tile ${a.kind === "check" ? "warnt" : ""}`}>
                        <Icon size={19} aria-hidden />
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <h3>{a.title}</h3>
                        <span className="mut small">{a.detail}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mut">Nothing is waiting for you.</p>
          )}
        </section>
      </div>
      <div className="two">
        <section className="card" aria-labelledby="parts">
          <h2 id="parts">Parts of the story you covered</h2>
          <p className="mut small" style={{ marginBottom: 14 }}>
            Out of 4, average for each practice. Newest on the right.
          </p>
          {home.parts.length ? (
            <ol className="bars">
              {home.parts.map((p) => (
                <li key={p.practiceId}>
                  <span className="bar">
                    <i style={{ height: `${(p.average / 4) * 100}%` }} />
                  </span>
                  <span className="small">{p.average}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mut">Answer a question to see your first bar.</p>
          )}
        </section>
        <section className="card" aria-labelledby="quick">
          <h2 id="quick" style={{ marginBottom: 14 }}>
            Quick access
          </h2>
          <div className="quick">
            <Link className="btn" href="/memory/add">
              <Copy size={17} aria-hidden /> Add history
            </Link>
            <Link className="btn" href="/memory?state=waiting">
              <Check size={17} aria-hidden /> Check items
            </Link>
            <Link className="btn" href="/memory?state=kept&kind=story">
              <Star size={17} aria-hidden /> My stories
            </Link>
            <Link className="btn" href="/cues">
              <NotebookText size={17} aria-hidden /> Open cues
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
