import type { Home, Plan, SharedHours, SavedCv } from "@dosinex/recall";
import { sayTime } from "@dosinex/recall";
import { passesOnSale } from "@dosinex/recall/admin";
import { Clock } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { MyPass } from "@/components/my-pass";
import { Tickets } from "@/components/pass";
import { FillGap, PlanCall, PractiseCall } from "@/components/planned";
import { Ico } from "@/components/site/pic";
import { Preview, When } from "@/components/stage";
import { NewHere } from "@/components/tour";
import { Day } from "@/components/ui";
import { homeCurrency } from "@/lib/money";
import { timeLeft } from "@/lib/pass-time";
import { load, requirePerson } from "@/lib/session";
import "./home.css";

export const metadata: Metadata = { title: "Home" };
const NEXT = {
  check: ["warning-48", "Check"],
  cue: ["text-bullet-list-square-48", "Make"],
  again: ["mic-48", "Carry on"],
  start: ["star-48", "Start"],
} as const;
const FIRST = [
  [
    "document-text-48",
    "Add what you have done",
    "A CV, or what your AI app knows about your work",
    "/memory/add",
    "Add",
  ],
  ["mic-48", "Practise your answers", "Answer a few questions and get feedback", "/practice", "Practise"],
  ["headset-48", "Try a call", "Try the sample first, it is free", "/live", "Try it"],
] as const;

export default async function HomePage() {
  const [me, home] = await Promise.all([requirePerson(), load<Home>("/v1/home")]);
  const own = me.plan.pass?.tier ? me.plan.pass : null;
  const offer = me.plan.selling && me.plan.access === "free" && !me.plan.pass;
  const [plan, shared, cvs] = await Promise.all([
    offer ? load<Plan>("/v1/plan") : null,
    own ? load<SharedHours>("/v1/hours") : null,
    me.features.callCvs ? load<SavedCv[]>("/v1/cvs") : null,
  ]);
  const first = me.name.split(" ")[0];
  const { next, open, helped, attention, lastCall } = home;
  const bare = home.stories === 0 && home.toCheck === 0;
  const fresh = bare && !home.calls && !home.practices && !next && !open;
  const ready = next?.likely.filter((q) => q.item).length ?? 0;
  return (
    <div className="stack home">
      <h1>{home.practices || home.calls ? `Welcome back, ${first}` : `Welcome, ${first}`}</h1>
      {fresh && !me.isDemo && <NewHere />}
      <section className="stage" aria-label="Your next call">
        <div className="next">
          {open ? (
            <>
              <p className="when">You are on a call</p>
              <h2 className="wrap">{open.title}</h2>
              <p>Your words and reminders are still there. End it to get your remarks.</p>
              <div className="btns">
                <Link className="btn lead" href={`/live/${open.id}`}>
                  Go back to the call
                </Link>
              </div>
            </>
          ) : next ? (
            <>
              <p className="when">
                <Clock size={18} aria-hidden />
                <span className="sr">Your next call is </span>
                <When at={next.plannedFor} />
              </p>
              <h2 className="wrap">
                {next.title}
                {next.company && ` ${next.kind === "interview" ? "at" : "with"} ${next.company}`}
              </h2>
              {next.likely.length > 0 && (
                <span className="ready" aria-hidden>
                  {next.likely.map((q, i) => (
                    <i key={q.question} data-on={i < ready || undefined} />
                  ))}
                </span>
              )}
              <p>
                {next.likely.length
                  ? `You have a story ready for ${ready} of the ${next.likely.length} questions they are likely to ask.`
                  : "Recall will listen for questions and remind you of your own work."}
              </p>
              <div className="btns">
                {next.likely.length > 0 && (
                  <Link className="btn lead" href={`/live/${next.id}#ready`}>
                    Get ready for it
                  </Link>
                )}
                <Link className={`btn ${next.likely.length ? "" : "lead"}`} href={`/live/${next.id}`}>
                  Start listening
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2>Get ready for your next call</h2>
              <p>
                {bare
                  ? "Add your work history first. When someone asks about it on a call, Recall reminds you of what you did."
                  : "Tell Recall when it is, and see what they are likely to ask."}
              </p>
              <div className="btns">
                {bare ? (
                  <>
                    <Link className="btn lead" href="/memory/add" data-tour="add">
                      Add your history
                    </Link>
                    <Link className="btn" href="/live">
                      Try a sample call
                    </Link>
                  </>
                ) : (
                  <>
                    <PlanCall lead cvs={cvs} />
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

      {own && <MyPass pass={own} left={timeLeft(own)} owner={shared?.owner ?? null} selling={me.plan.selling} />}
      {plan && (
        <Tickets
          title={"Passes for real calls"}
          about="The sample call is free. A pass is one payment for the days you choose."
          passes={passesOnSale(plan.passes)}
          has={false}
          currency={homeCurrency((await headers()).get("x-vercel-ip-country"))}
          sharing={plan.sharing ?? false}
          brief
        />
      )}

      {fresh ? (
        <section className="card stack" aria-labelledby="first">
          <h2 id="first">Get started</h2>
          <ul className="todo">
            {FIRST.map(([icon, title, text, href, does]) => (
              <li key={href}>
                <Ico name={icon} />
                <div>
                  <h3>{title}</h3>
                  <p className="mut small">{text}</p>
                </div>
                <Link className="btn" href={href} aria-label={`${does}: ${title}`}>
                  {does}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          {(home.gaps.length > 0 || attention.length > 0) && (
            <div className="pairup">
              {home.gaps.length > 0 && (
                <section className="card stack" aria-labelledby="gaps">
                  <h2 id="gaps">Questions you have no story for</h2>
                  <ul className="todo">
                    {home.gaps.map((g) => (
                      <li key={g}>
                        <h3 className="wrap">{g}</h3>
                        <FillGap question={g} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {attention.length > 0 && (
                <section className="card stack" aria-labelledby="attention">
                  <h2 id="attention">To do</h2>
                  <ul className="todo">
                    {attention.map((a) => {
                      const [icon, does] = NEXT[a.kind];
                      return (
                        <li key={a.kind}>
                          <Ico name={icon} />
                          <div>
                            <h3>{a.title}</h3>
                            <p className="mut small wrap">{a.detail}</p>
                          </div>
                          <Link className="btn" href={a.href} aria-label={`${does}: ${a.title}`}>
                            {does}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}
          <section className="card stack" aria-labelledby="calls">
            <div className="row">
              <div>
                <h2 id="calls">Your calls</h2>
                {helped.questions > 0 && (
                  <p className="mut">
                    Recall helped with {helped.questions} {helped.questions === 1 ? "question" : "questions"}.{" "}
                    {helped.known} came from your own work.
                  </p>
                )}
              </div>
              {next && <PlanCall cvs={cvs} />}
            </div>
            {lastCall && (
              <div className="last">
                <div>
                  <p className="mut small">
                    After {lastCall.title}, <Day at={lastCall.createdAt} />
                  </p>
                  <h3 className="wrap">{lastCall.headline}</h3>
                  {lastCall.improve && <p className="wrap">Work on: {lastCall.improve}</p>}
                </div>
                <PractiseCall id={lastCall.id}>Practise it</PractiseCall>
              </div>
            )}
            {home.recentCalls.length ? (
              <ul className="todo">
                {home.recentCalls.map((c) => {
                  const known = c.marks.filter((m) => m.known).length;
                  return (
                    <li key={c.id}>
                      <div>
                        <h3 className="wrap">
                          {c.title}
                          {c.company && `, ${c.company}`}
                        </h3>
                        <p className="mut small">
                          <Day at={c.createdAt} />, {sayTime(c.seconds)}.
                          {c.marks.length > 0 &&
                            ` You had a story for ${known} of ${c.marks.length} ${c.marks.length === 1 ? "question" : "questions"}.`}
                        </p>
                      </div>
                      <Link className="btn" href={`/past/${c.id}`} aria-label={`Read the remarks: ${c.title}`}>
                        Read the remarks
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mut">Your first call shows here, with remarks on what went well and what to work on.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
