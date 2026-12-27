import type { Connections, Share } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { AiApps } from "@/components/ai-apps";
import { CloseAccount, SharedCv } from "@/components/account";
import { InstallCard } from "@/components/install";
import { TierTag } from "@/components/tier-tag";
import { signOut } from "@/lib/actions";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const [me, shares, apps] = await Promise.all([
    requirePerson(),
    load<Share[]>("/v1/dosinex/shares"),
    load<Connections>("/v1/connections"),
  ]);
  return (
    <>
      <div className="head">
        <h1>Account</h1>
        <p className="mut">Your details, the CVs you share and your connected apps.</p>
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
          <Link className="btn start" href="/memory/cv">
            Share a CV
          </Link>
        </section>
        <section className="card stack" aria-labelledby="you">
          <h2 id="you">You</h2>
          <div>
            <div className="titled">
              <h3>{me.name}</h3>
              <TierTag plan={me.plan} />
            </div>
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
        <section className="card stack" aria-labelledby="help">
          <h2 id="help">Who writes your feedback</h2>
          <p className="mut">
            {me.ai
              ? "An AI service. It gets the question, your answer and the item it is about. It never gets your email, sound or video."
              : "Simple built-in checks on this server. Nothing you write is sent to an AI."}
          </p>
          <CloseAccount isDemo={me.isDemo} owner={me.id} />
        </section>
      </div>
    </>
  );
}
