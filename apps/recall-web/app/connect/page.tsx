import { type ConnectAsk, ConnectAskId } from "@dosinex/recall";
import { ArrowRight, Check, TriangleAlert, X } from "lucide-react";
import type { Metadata } from "next";
import { ConnectAnswer } from "@/components/connect-answer";
import { Logo } from "@/components/shell";
import { ThemeButton } from "@/components/ui";
import { signInToConnect } from "@/lib/actions";
import { api, ApiError } from "@/lib/api";
import { currentPerson } from "@/lib/session";

export const metadata: Metadata = { title: "Connect an AI app", referrer: "no-referrer" };

/** Where an AI app sends the person to say yes or no. */
export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ask = ConnectAskId.safeParse((await searchParams).ask).data;
  return (
    <main className="asks">
      <div className="row">
        <Logo />
        <ThemeButton />
      </div>
      <section className="card stack">
        {ask ? <Asking ask={ask} /> : <Stopped>That app could not be connected. Go back to it and try again.</Stopped>}
      </section>
    </main>
  );
}

async function Asking({ ask }: { ask: string }) {
  const me = await currentPerson();
  if (!me || me.isDemo)
    return (
      <>
        <h1>{me ? "The demo cannot be connected" : "Sign in to connect your AI app"}</h1>
        <p className="mut">
          {me
            ? "Sign in with your own account, and we will bring you back here."
            : "An AI app wants to send career history to your Recall account. Sign in first, then you decide."}
        </p>
        <form action={signInToConnect.bind(null, ask)}>
          <button className="btn primary" type="submit" style={{ width: "100%", minHeight: 52 }}>
            Continue with Dosinex <ArrowRight size={18} aria-hidden />
          </button>
        </form>
      </>
    );
  let app: ConnectAsk;
  try {
    app = await api<ConnectAsk>(`/v1/connect/${ask}`);
  } catch (err) {
    // Finished, too old or switched off: the API says which, in plain words. Anything else is the error page.
    if (err instanceof ApiError && [403, 404].includes(err.status)) return <Stopped>{err.problem.message}</Stopped>;
    throw err;
  }
  return (
    <>
      <h1 className="wrap">Allow {app.name} to send history to Recall?</h1>
      <p className="mut wrap">
        You are signed in as {me.name} ({me.email}).
      </p>
      <ul className="ticks">
        <li className="on">
          <Check size={18} aria-hidden /> Send career history for you to check
        </li>
        <li className="on">
          <Check size={18} aria-hidden /> See if it was sorted, and how many items wait
        </li>
        <li>
          <X size={18} aria-hidden /> It cannot read your memory, answers or cues
        </li>
        <li>
          <X size={18} aria-hidden /> It cannot change or delete anything
        </li>
      </ul>
      <p className="note warnn">
        <TriangleAlert size={18} aria-hidden />
        <span className="wrap">
          {app.onThisComputer
            ? "This goes to an app on this computer. Only allow it if you just started it yourself."
            : `This goes to ${app.returnsTo}. Only allow it if you just asked for it there.`}
        </span>
      </p>
      <ConnectAnswer ask={ask} name={app.name} />
      <p className="mut small">You can remove it any time in Account.</p>
    </>
  );
}

const Stopped = ({ children }: { children: React.ReactNode }) => (
  <>
    <h1>This did not connect</h1>
    <p className="mut">{children}</p>
    {/* A full page load, not a <Link>: see the opener policy in next.config.ts. */}
    <a className="btn primary" href="/account">
      Open Recall
    </a>
  </>
);
