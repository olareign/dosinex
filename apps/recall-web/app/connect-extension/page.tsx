import { ArrowRight, Check, Info, X } from "lucide-react";
import type { Metadata } from "next";
import { ExtensionAsk } from "@dosinex/recall/extension";
import { ApproveExtension } from "@/components/extension";
import { Logo } from "@/components/shell";
import { ThemeButton } from "@/components/ui";
import { continueWithDosinex } from "@/lib/actions";
import { backToConnect, CONNECT } from "@/lib/extension";
import { currentPerson } from "@/lib/session";

export const metadata: Metadata = { title: "Connect the browser extension" };

/** The page the browser extension opens to ask for access. Nothing is shared until the person says so here. */
export default async function ConnectExtension({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const ask = ExtensionAsk.safeParse(query);
  const browser = typeof query.browser === "string" ? query.browser.slice(0, 40) : "";
  const me = ask.success ? await currentPerson() : null;
  const back = ask.success ? backToConnect(`${CONNECT}?${new URLSearchParams({ ...ask.data, browser })}`) : null;
  return (
    <main className="connect">
      <div className="row">
        <Logo href="/" />
        <ThemeButton />
      </div>
      <div className="card stack">
        <h1>Connect the browser extension</h1>
        {!ask.success ? (
          <p className="note warnn" role="status">
            <Info size={18} aria-hidden />
            Open this page from the extension. Choose Sign in there and it brings you back here.
          </p>
        ) : !me ? (
          <>
            <p className="mut">Sign in to Recall first. Then you choose whether the extension may read your cues.</p>
            <form action={continueWithDosinex.bind(null, back)}>
              <button className="btn primary" type="submit" style={{ width: "100%", minHeight: 52 }}>
                Continue with Dosinex <ArrowRight size={18} aria-hidden />
              </button>
            </form>
          </>
        ) : !me.features.extension ? (
          <p className="note warnn" role="status">
            <Info size={18} aria-hidden />
            The browser extension is switched off for now. Your cues are still in Recall.
          </p>
        ) : (
          <>
            <p className="mut wrap">
              {me.isDemo ? `You are in the demo, as ${me.name}.` : `You are signed in as ${me.email}.`}
            </p>
            <ul className="can">
              <li>
                <Check size={18} aria-hidden />
                <span>It can read your cues, and the question and story behind each one.</span>
              </li>
              <li>
                <X size={18} aria-hidden />
                <span>It cannot change anything, or see your CVs, your practices or the rest of your memory.</span>
              </li>
            </ul>
            <p className="mut">
              It stays connected for {me.isDemo ? "a day" : "30 days"}. You can disconnect it any time on your Account
              page.
            </p>
            <ApproveExtension ask={ask.data} browser={browser} />
          </>
        )}
      </div>
    </main>
  );
}
