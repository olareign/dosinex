import { type Call, hoursNow, type PlannedCall, type SavedCv, sayTime } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DeskStart } from "@/components/desk-start";
import { headline } from "@/components/hours";
import { Logo } from "@/components/shell";
import { api, ApiError } from "@/lib/api";
import { inDesktopApp } from "@/lib/app-mode";
import { load, requirePerson } from "@/lib/session";
import { signOut } from "@/lib/actions";

export const metadata: Metadata = { title: "Recall" };

const CallId = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * Where the desktop app opens once someone is signed in: one card, to start a call or to practise (the mockup's step 3),
 * and after a call, how much it used (step 6). The website has its own home, so this page is only for the app.
 */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ ended?: string | string[] }> }) {
  if (!(await inDesktopApp())) redirect("/home");
  const { ended } = await searchParams;
  const me = await requirePerson();
  const left = headline(hoursNow(me.plan));
  const bar = (
    <div className="bar">
      <Logo />
      <span className="grow" />
      <Link className="left" href="/plan">
        {left}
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
  const [planned, cvs] = await Promise.all([
    me.features.live ? load<PlannedCall[]>("/v1/calls/planned") : [],
    me.features.live && me.features.callCvs ? load<SavedCv[]>("/v1/cvs") : [],
  ]);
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
          cvId={cvs.find((c) => c.next)?.id ?? null}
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
function Ended({ call, left }: { call: Call; left: string }) {
  return (
    <section className="deskcard deskdone" aria-labelledby="ended">
      <h1 id="ended">Call ended</h1>
      <p className="lede">
        The call took {sayTime(call.seconds)}. {left.endsWith("left") ? `You have ${left} on your pass.` : left + "."}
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
