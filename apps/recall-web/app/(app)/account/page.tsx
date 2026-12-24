import type { Share } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { CloseAccount, SharedCv } from "@/components/account";
import { InstallCard } from "@/components/install";
import { signOut } from "@/lib/actions";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const [me, shares] = await Promise.all([requirePerson(), load<Share[]>("/v1/dosinex/shares")]);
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
        <section className="card stack" aria-labelledby="apps">
          <h2 id="apps">AI apps</h2>
          <p className="mut">For now, copy the prompt into your AI app and paste its answer into Recall.</p>
          <ul className="rows">
            {["Claude", "ChatGPT", "Codex"].map((a) => (
              <li key={a} className="row">
                <h3>{a}</h3>
                <span className="chip plain">Not available yet</span>
              </li>
            ))}
          </ul>
          <Link className="btn" href="/memory/add" style={{ justifySelf: "start" }}>
            Copy the prompt
          </Link>
        </section>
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
