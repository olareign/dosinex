import {
  type Call,
  type CallSummary,
  type HoursNow,
  hoursNow,
  type Page,
  type PlannedCall,
  type SavedCv,
  sayTime,
} from "@dosinex/recall";
import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DeskStart } from "@/components/desk-start";
import { Logo } from "@/components/shell";
import { api, ApiError } from "@/lib/api";
import { inDesktopApp } from "@/lib/app-mode";
import { load, requirePerson } from "@/lib/session";
import { signOut } from "@/lib/actions";

export const metadata: Metadata = { title: "Recall" };

const CallId = /^[A-Za-z0-9_-]{1,64}$/;

/** The pass in a few words, as on the card's chip: "7.4 h left". */
function passLeft({ state, leftSeconds }: HoursNow): string | null {
  const left = leftSeconds ?? 0;
  if (state === "none") return null;
  if (state === "unlimited") return "No time limit";
  if (state === "out") return "Pass used up";
  return left >= 3600 ? `${(Math.floor(left / 360) / 10).toFixed(1)} h left` : `${sayTime(left)} left`;
}

/**
 * Where the desktop app opens once someone is signed in: one card, to start a call or to practise (the mockup's step 3),
 * and after a call, how much it used (step 6). The website has its own home, so this page is only for the app.
 */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ ended?: string | string[] }> }) {
  if (!(await inDesktopApp())) redirect("/home");
  const { ended } = await searchParams;
  const me = await requirePerson();
  const left = passLeft(hoursNow(me.plan));
  const bar = (
    <div className="bar">
      <Logo />
      <span className="grow" />
      <Link className="passchip" href="/plan" target="_blank" rel="noreferrer">
        {left ?? "Get a pass"}
      </Link>
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
    </div>
  );
  if (typeof ended === "string" && CallId.test(ended)) {
    let call: Call | null = null;
    try {
      call = await api<Call>(`/v1/calls/${encodeURIComponent(ended)}`);
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
    }
    if (call) return <Ended call={call} left={left} />;
  }
  const [planned, cvs, calls] = await Promise.all([
    me.features.live ? load<PlannedCall[]>("/v1/calls/planned") : [],
    me.features.live && me.features.callCvs ? load<SavedCv[]>("/v1/cvs") : [],
    me.features.live ? load<Page<CallSummary>>("/v1/calls") : null,
  ]);
  // A new call carries on with the last real call's job and CV.
  const lastCall = calls?.items.find((c) => !c.plannedFor && c.ended) ?? null;
  const lastCv =
    lastCall && me.features.callCvs ? (await load<Call>(`/v1/calls/${encodeURIComponent(lastCall.id)}`)).cv : null;
  return (
    <section className="deskcard" aria-labelledby="pick">
      {bar}
      <div className="body">
        <h1 id="pick">Hi {me.name.split(" ")[0]}, what would you like to do?</h1>
        <p className="lede">Pick one. You can come back here after it ends.</p>
        <DeskStart
          live={me.features.live}
          practice={me.features.practice}
          planned={planned[0] ?? null}
          cvId={
            (lastCv && cvs.some((c) => c.id === lastCv.id) ? lastCv.id : null) ?? cvs.find((c) => c.next)?.id ?? null
          }
          last={lastCall && { kind: lastCall.kind, title: lastCall.title, company: lastCall.company }}
          voice={me.voice}
        />
      </div>
      <div className="foot">
        <kbd>Alt X</kbd> starts a call from any app
        <span className="grow" />
        <a href="/home" target="_blank" rel="noreferrer">
          Memory, CVs and past calls are on the website
        </a>
      </div>
    </section>
  );
}

/** Step 6: the call is over. How it went is read on the website, so the app opens it in the browser. */
function Ended({ call, left }: { call: Call; left: string | null }) {
  return (
    <section className="deskcard deskdone" aria-labelledby="ended">
      <span className="ok" style={{ background: "var(--oksoft)", color: "var(--ok)" }} aria-hidden>
        <Check size={22} />
      </span>
      <h1 id="ended">Call ended</h1>
      <p className="lede">
        The call took {sayTime(call.seconds)}.
        {left?.endsWith(" left")
          ? ` You have ${left.replace(/ left$/, "")} left on your pass.`
          : left
            ? ` ${left}.`
            : ""}
      </p>
      <div className="btns">
        <a className="btn primary" href={`/past/${encodeURIComponent(call.id)}`} target="_blank" rel="noreferrer">
          See how it went
        </a>
        <p className="mut small" style={{ textAlign: "center", margin: 0 }}>
          Opens in your browser.
        </p>
        <Link className="btn" href="/start">
          Back to start
        </Link>
      </div>
    </section>
  );
}
