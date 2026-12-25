import { type Home, sayTime } from "@dosinex/recall";
import { ChevronRight, Mic, NotebookText, Star, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FillGap, PlanCall, PractiseCall } from "@/components/planned";
import { Preview, Wave, When } from "@/components/stage";
import { Day } from "@/components/ui";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Home" };
const ICON = { check: TriangleAlert, cue: NotebookText, again: Mic, start: Star };

export default async function HomePage() {
  const [me, home] = await Promise.all([requirePerson(), load<Home>("/v1/home")]);
  const first = me.name.split(" ")[0];
  const { next, open, helped, attention, lastCall } = home;
  const bare = home.stories === 0 && home.toCheck === 0;
  const { pass, selling } = me.plan;
  return (
    <div className="stage-page">
      <h1 className="sr">{home.practices || home.calls ? `Welcome back, ${first}` : `Welcome, ${first}`}</h1>
      <section className="stage" aria-label="Your next call">
        <Wave />
        <div className="next">
          {open ? (
            <>
              <p className="m">You are on a call</p>
              <h2 className="wrap">{open.title}</h2>
              <p className="m">Your words and reminders are still there. End it to get your remarks.</p>
              <div className="btns">
                <Link className="btn lead" href={`/live/${open.id}`}>
                  Go back to the call
                </Link>
              </div>
            </>
          ) : next ? (
            <>
              <p className="m">
                Your next call is <When at={next.plannedFor} />
              </p>
              <h2 className="wrap">
                {next.title}
                {next.company && ` with ${next.company}`}
              </h2>
              <p className="m">
                {next.likely.length
                  ? `You have a story ready for ${next.likely.filter((q) => q.item).length} of the ${next.likely.length} questions they are likely to ask.`
                  : "Recall will listen for questions and remind you of your own work."}
              </p>
              <div className="btns">
                <Link className="btn lead" href={`/live/${next.id}`}>
                  Start listening
                </Link>
                {next.likely.length > 0 && (
                  <Link className="btn" href={`/live/${next.id}#ready`}>
                    Get ready for it
                  </Link>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="m">Hello, {first}</p>
              <h2>Walk into your next call with your best work in front of you</h2>
              <p className="m">
                {bare
                  ? "Tell Recall what you have done. When someone asks, it reminds you."
                  : "Tell Recall when it is, and see what they are likely to ask."}
              </p>
              <div className="btns">
                {bare ? (
                  <>
                    <Link className="btn lead" href="/memory/add">
                      Add your history
                    </Link>
                    <Link className="btn" href="/live">
                      Try a sample call
                    </Link>
                  </>
                ) : (
                  <>
                    <PlanCall lead />
                    <Link className="btn" href="/live">
                      Start a call now
                    </Link>
                  </>
                )}
              </div>
            </>
          )}
        </div>
        <Preview shows={home.shows} on={me.features.live} />
      </section>

      <dl className="nums">
        <div>
          <dt>Questions helped</dt>
          <dd>{helped.questions}</dd>
          <dd className="by">
            across {home.calls} {home.calls === 1 ? "call" : "calls"}
          </dd>
        </div>
        <div>
          <dt>From your own work</dt>
          <dd>
            {helped.known} of {helped.questions}
          </dd>
          <dd className="by">{helped.known < helped.questions ? "the rest had no story" : "nothing was missing"}</dd>
        </div>
        <div>
          <dt>Time on calls</dt>
          <dd>{sayTime(helped.seconds)}</dd>
          <dd className="by">with Recall beside you</dd>
        </div>
        {selling ? (
          <div>
            <dt>Live help left</dt>
            <dd>{sayTime(pass?.liveSecondsLeft ?? 0)}</dd>
            <dd className="by">
              {pass ? (
                <>
                  pass ends <Day at={pass.endsAt} />
                </>
              ) : (
                <Link href="/plan">Get a pass</Link>
              )}
            </dd>
          </div>
        ) : (
          <div>
            <dt>Stories ready</dt>
            <dd>{home.stories}</dd>
            <dd className="by">
              <Link href="/memory?state=kept&kind=story">See your stories</Link>
            </dd>
          </div>
        )}
      </dl>

      <div className="cols">
        <div className="stack wide">
          <section aria-labelledby="calls">
            <div className="row">
              <h2 id="calls">Your calls</h2>
              <span className="btns end">
                {next && <PlanCall />}
                <Link className="link see" href="/live">
                  See all
                </Link>
              </span>
            </div>
            {home.recentCalls.length ? (
              <>
                <p className="key mut small">
                  <span>
                    <i /> Helped from your work
                  </span>
                  <span>
                    <i className="n" /> No story yet
                  </span>
                </p>
                <ul>
                  {home.recentCalls.map((c) => {
                    const none = c.marks.filter((m) => !m.known).length;
                    return (
                      <li key={c.id} className="acall">
                        <div>
                          <h3 className="wrap">
                            {c.title}
                            {c.company && `, ${c.company}`}
                          </h3>
                          <p className="mut small">
                            <Day at={c.createdAt} />, {sayTime(c.seconds)}
                          </p>
                        </div>
                        <div
                          className="line"
                          role="img"
                          aria-label={`${c.marks.length} ${c.marks.length === 1 ? "question" : "questions"}, ${none} without a story`}
                        >
                          {c.marks.map((m, i) => (
                            <i key={i} className={m.known ? "" : "n"} style={{ left: `${4 + m.at * 92}%` }} />
                          ))}
                        </div>
                        <Link className="btn" href={`/live/${c.id}`}>
                          Remarks
                        </Link>
                        {c.headline && <p className="small said1">{c.headline}</p>}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="mut none1">
                After a call, every question they asked shows here, with the ones you had no story for.
              </p>
            )}
          </section>
          <section className="d-todo" aria-labelledby="attention">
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
        <div className="stack wide">
          {home.gaps.length > 0 && (
            <section className="gap" aria-labelledby="gaps">
              <h2 id="gaps">They may ask, and you have no story</h2>
              <p className="small">Answer one now and Recall can remind you of it.</p>
              <ul>
                {home.gaps.map((g) => (
                  <li key={g}>
                    <span className="wrap">{g}</span>
                    <FillGap question={g} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="lastrem" aria-label="Your last call">
            <h2>After your last call</h2>
            {lastCall ? (
              <>
                <p className="mut small">
                  {lastCall.title}, <Day at={lastCall.createdAt} />
                </p>
                <blockquote className="wrap">{lastCall.headline}</blockquote>
                {lastCall.improve && <p className="wrap">Work on: {lastCall.improve}</p>}
                <div className="btns">
                  <Link className="btn" href={`/live/${lastCall.id}`}>
                    Read the remarks
                  </Link>
                  <PractiseCall id={lastCall.id}>Practise them</PractiseCall>
                </div>
              </>
            ) : (
              <p className="mut">Recall tells you what went well and what to say better next time.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
