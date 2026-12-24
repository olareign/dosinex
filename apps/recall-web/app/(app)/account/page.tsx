import type { Connections, Share } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import type { ExtensionLink } from "@dosinex/recall/extension";
import { AiApps } from "@/components/ai-apps";
import { CloseAccount, SharedCv } from "@/components/account";
import { InstallCard } from "@/components/install";
import { ConnectedBrowser } from "@/components/extension";
import { signOut } from "@/lib/actions";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const [me, shares, browsers, apps] = await Promise.all([
    requirePerson(),
    load<Share[]>("/v1/dosinex/shares"),
    load<ExtensionLink[]>("/v1/extension/links"),
    load<Connections>("/v1/connections"),
  ]);
  return (
    <>
      <div className="head">
        <h1>Account</h1>
        <p className="mut">Who you are here, what you share, and how to leave.</p>
      </div>
      <div className="two">
        <section className="card stack" aria-labelledby="shared">
          <h2 id="shared">CVs you share with Recall</h2>
          {shares.length ? (
            <ul className="rows">
              {shares.map((s) => (
                <SharedCv key={s.id} share={s} />
              ))}
            </ul>
          ) : (
            <p className="mut">None yet.</p>
          )}
          <Link className="btn" href="/memory/cv" style={{ justifySelf: "start" }}>
            Share a CV
          </Link>
        </section>
        <section className="card stack" aria-labelledby="you">
          <h2 id="you">You</h2>
          <div>
            <h3>{me.name}</h3>
            <p className="mut wrap">{me.isDemo ? "A made-up person, for the demo" : me.email}</p>
          </div>
          <p className="mut">
            {me.isDemo ? "The demo ends by itself after a day." : "You sign in with your Dosinex account."}
          </p>
          <form action={signOut}>
            <button className="btn" type="submit" style={{ width: "100%" }}>
              {me.isDemo ? "Leave the demo" : "Sign out"}
            </button>
          </form>
        </section>
        <InstallCard />
        <AiApps {...apps} isDemo={me.isDemo} />
        {(me.features.extension || browsers.length > 0) && (
          <section className="card stack" aria-labelledby="browsers">
            <h2 id="browsers">Browser extension</h2>
            <p className="mut">
              {me.features.extension
                ? "These browsers can read your cues. They cannot change anything."
                : "The extension is switched off for now, so these browsers show no cues."}
            </p>
            {browsers.length ? (
              <ul className="rows">
                {browsers.map((b) => (
                  <ConnectedBrowser key={b.id} link={b} />
                ))}
              </ul>
            ) : (
              <p className="mut">None connected yet. Open the extension and choose Sign in.</p>
            )}
          </section>
        )}
        <section className="card stack" aria-labelledby="help">
          <h2 id="help">Who writes your feedback</h2>
          <p className="mut">
            {me.ai
              ? "Claude, an AI made by Anthropic. It gets the question, your answer and the item it is about. It never gets your email, sound or video."
              : "Simple built-in checks on this server. Nothing you write is sent to an AI."}
          </p>
          <CloseAccount isDemo={me.isDemo} owner={me.id} />
        </section>
      </div>
    </>
  );
}
