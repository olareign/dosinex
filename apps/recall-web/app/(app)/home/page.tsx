import { type Home, type Part, PARTS } from "@dosinex/recall";
import { ChevronRight, Mic, NotebookText, Radio, Star, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PracticeDays, Trend } from "@/components/home";
import { Day } from "@/components/ui";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Home" };
const ICON = { check: TriangleAlert, cue: NotebookText, again: Mic, start: Star };
const SHORT: Record<Part, string> = {
  problem: "The problem",
  did: "What you did",
  result: "The result",
  after: "What you learned",
};
const ADVICE: Record<Part, string> = {
  problem: "Your answers often skip the problem. Open with what was going wrong.",
  did: "Your answers often skip your own part. Say what you did, not only the team.",
  result: "Your answers often skip the result. Say what was different afterwards.",
  after: "Your answers often stop at the result. Add what you learned or changed.",
};

export default async function HomePage() {
  const [me, home] = await Promise.all([requirePerson(), load<Home>("/v1/home")]);
  const first = me.name.split(" ")[0];
  const fresh = home.practices === 0 && home.calls === 0;
  const call = home.lastCall;
  // The practice left open has its own card, so it is not said twice.
  const open = home.attention.find((a) => a.kind === "again");
  const attention = home.attention.filter((a) => a.kind !== "again");
  const { answers } = home.covered;
  const weakest = answers ? PARTS.reduce((a, b) => (home.covered[b] < home.covered[a] ? b : a)) : null;
  const ready = home.stories ? home.storiesWithCues / home.stories : 0;
  return (
    <div className="dash">
      <header className="hello">
        <h1>{fresh ? `Welcome, ${first}` : `Welcome back, ${first}`}</h1>
        <p className="mut">
          {fresh
            ? "Add what you have done, then practise with it. The first practice takes about ten minutes."
            : home.saved
              ? `You have ${home.saved} ${home.saved === 1 ? "answer" : "answers"} ready to use. One more practice today?`
              : "Save an answer you like and its cues are kept for you."}
        </p>
      </header>

      <div className="left">
        <div className="pair">
          <section className="card d-ready" aria-labelledby="ready">
            <h2 id="ready">Stories ready to tell</h2>
            <div className="gauge">
              <svg viewBox="0 0 200 108" aria-hidden>
                <path d="M14,100 A86,86 0 0 1 186,100" pathLength={100} />
                {ready > 0 && (
                  <path
                    className="v"
                    d="M14,100 A86,86 0 0 1 186,100"
                    pathLength={100}
                    strokeDasharray={`${ready * 100} 200`}
                  />
                )}
              </svg>
              <p>
                <b>
                  {home.storiesWithCues}
                  <span> of {home.stories}</span>
                </b>
                <span className="mut small">have cues</span>
              </p>
            </div>
            <dl className="figs">
              <div>
                <dt>Practices</dt>
                <dd>{home.practices}</dd>
              </div>
              <div>
                <dt>Calls</dt>
                <dd>{home.calls}</dd>
              </div>
              <div>
                <dt>Saved</dt>
                <dd>{home.saved}</dd>
              </div>
            </dl>
          </section>

          <section className="card d-parts" aria-labelledby="covered">
            <h2 id="covered">What your answers cover</h2>
            <p className="mut small">
              {answers
                ? weakest && home.covered[weakest] < answers
                  ? ADVICE[weakest]
                  : `Out of ${answers} ${answers === 1 ? "answer" : "answers"}, counting your latest try.`
                : "Answer a question to see which parts of a story you tell well."}
            </p>
            <ul className="meters">
              {PARTS.map((p) => (
                <li key={p} className={weakest === p && home.covered[p] < answers ? "low" : ""}>
                  <span>{SHORT[p]}</span>
                  <span className="n">{answers ? `${home.covered[p]} of ${answers}` : ""}</span>
                  <span className="meter">
                    <i style={{ width: `${answers ? (home.covered[p] / answers) * 100 : 0}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="card d-trend" aria-labelledby="trend">
          <h2 id="trend">Your progress</h2>
          <p className="mut small">Parts of the story covered, out of 4. Average for each practice.</p>
          {home.parts.length ? (
            <Trend points={home.parts} />
          ) : (
            <p className="none mut">Your line starts when you finish a practice.</p>
          )}
        </section>

        <section className="card d-todo" aria-labelledby="attention">
          <h2 id="attention">Needs your attention</h2>
          {attention.length ? (
            <ul>
              {attention.map((a) => {
                const Icon = ICON[a.kind];
                return (
                  <li key={a.kind}>
                    <Link href={a.href}>
                      <span className={`tile ${a.kind === "check" ? "warnt" : ""}`}>
                        <Icon size={19} aria-hidden />
                      </span>
                      <span className="t">
                        <h3>{a.title}</h3>
                        <span className="mut small">{a.detail}</span>
                      </span>
                      <ChevronRight size={18} className="mut" aria-hidden />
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
      <div className="right">
        <section className="d-start" aria-labelledby="start">
          <h2 id="start">{fresh ? "Start your first practice" : "Help during your next call"}</h2>
          <p>
            {fresh
              ? "Pick a job, answer out loud and see what to say better."
              : "Recall listens for questions and reminds you of your own work. Afterwards it tells you how it went."}
          </p>
          <div>
            {!fresh && (
              <Link className="btn" href="/live">
                <Radio size={18} aria-hidden /> Start a live call
              </Link>
            )}
            <Link className={`btn ${fresh ? "" : "ghost"}`} href={open ? open.href : "/practice"}>
              <Mic size={18} aria-hidden /> {open ? "Carry on practising" : "Start a practice"}
            </Link>
            {fresh && (
              <Link className="btn ghost" href="/live">
                <Radio size={18} aria-hidden /> Live call
              </Link>
            )}
          </div>
        </section>

        <section className="card d-call" aria-labelledby="call">
          <h2 id="call">Your last call</h2>
          {call ? (
            <>
              <p className="mut small">
                {call.title}, <Day at={call.createdAt} />
              </p>
              <h3 className="wrap" style={{ marginTop: 10 }}>
                {call.headline}
              </h3>
              <dl className="callpts">
                {call.well && (
                  <div>
                    <dt>Went well</dt>
                    <dd>{call.well}</dd>
                  </div>
                )}
                {call.improve && (
                  <div>
                    <dt>Work on</dt>
                    <dd>{call.improve}</dd>
                  </div>
                )}
              </dl>
              <Link className="btn" href={`/live/${call.id}`}>
                Read the remarks
              </Link>
            </>
          ) : (
            <p className="mut">After a live call, what went well and what to work on shows here.</p>
          )}
        </section>

        <section className="card d-days">
          <PracticeDays at={home.practisedAt} />
        </section>

        <section className="card d-recent" aria-labelledby="recent">
          <h2 id="recent">Recent answers</h2>
          {home.recent.length ? (
            <ul>
              {home.recent.map((r, i) => (
                <li key={i} className={r.saved ? "saved" : ""}>
                  <Link href={`/practice/${r.practiceId}`}>
                    <h3>{r.question}</h3>
                    <span className="mut small">
                      <Day at={r.createdAt} />. Covered {r.covered} of 4
                    </span>
                    <span className={`chip ${r.saved ? "okc" : ""}`}>{r.saved ? "Saved" : "Try again"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mut">Your answers show here after your first practice.</p>
          )}
        </section>
      </div>
    </div>
  );
}
