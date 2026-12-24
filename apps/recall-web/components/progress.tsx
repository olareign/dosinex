import { type Home, type Part, PARTS } from "@dosinex/recall";
import Link from "next/link";
import { PracticeDays, Trend } from "./home";
import { Day } from "./ui";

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

/** How practice is going: what is ready, what answers cover, and the days it was done. */
export function Progress({ home }: { home: Home }) {
  const { answers } = home.covered;
  const weakest = answers ? PARTS.reduce((a, b) => (home.covered[b] < home.covered[a] ? b : a)) : null;
  const ready = home.stories ? home.storiesWithCues / home.stories : 0;
  return (
    <div className="dash">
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
      </div>
      <div className="right">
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
