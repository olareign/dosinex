import { ArrowRight, Info } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import type { OpenDoor } from "@dosinex/recall";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { DemoButton } from "@/components/demo-button";
import { Logo } from "@/components/shell";
import { ThemeButton } from "@/components/ui";
import { askForAccess, continueWithDosinex } from "@/lib/actions";
import { api, ASK } from "@/lib/api";
import { env } from "@/lib/env";
import { currentPerson } from "@/lib/session";

const NOTICE: Record<string, string> = {
  ended: "You are signed out. Sign in to carry on.",
  closed: "Recall is in a private test, and this account is not on the list yet.",
  asked: "You are on the waiting list. Sign in again once we have let you in.",
  shut: "Recall is not open for this account. What you saved is still kept.",
  again: "That sign-in link was already used or too old. Please sign in again.",
  away: "Recall did not answer. Try again in a minute.",
  deleted: "Your Recall account and everything in it are deleted. Your Dosinex account has not changed.",
};

/** Apart from the rest of the page, so the front door never waits for the API. */
async function Explore() {
  if (!env().DEMO_ENABLED) return null;
  const open = await api<OpenDoor>("/v1/open").catch(() => null);
  if (!open?.demo) return null;
  return (
    <section className="stack tight" aria-labelledby="explore">
      <h2 id="explore">Explore Recall</h2>
      <p className="mut">Look around as a made-up engineer called Tobi. No sign-up.</p>
      <DemoButton />
    </section>
  );
}

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const notice = Object.keys(NOTICE).find((k) => query[k] !== undefined);
  // This page opens even when the API is away.
  if (!notice && (await currentPerson().catch(() => null))) redirect("/home");
  const mayAsk = notice === "closed" && (await cookies()).has(ASK);
  return (
    <main className="door">
      <div className="in">
        <div className="row">
          <Logo href="/" />
          <ThemeButton />
        </div>
        <div className="mid">
          <h1>Remember your best work when it counts</h1>
          <p className="mut" style={{ fontSize: 17 }}>
            Practise out loud with questions about your own stories, then keep short cues beside you.
          </p>
          {notice && (
            <p className={`note ${notice === "deleted" || notice === "asked" ? "okn" : "warnn"}`} role="status">
              <Info size={18} aria-hidden />
              {NOTICE[notice]}
            </p>
          )}
          {mayAsk && (
            <form action={askForAccess}>
              <button className="btn primary" type="submit" style={{ width: "100%", minHeight: 52 }}>
                Ask for access
              </button>
            </form>
          )}
          <form action={continueWithDosinex}>
            <button className={mayAsk ? "btn" : "btn primary"} type="submit" style={{ width: "100%", minHeight: 52 }}>
              Continue with Dosinex <ArrowRight size={18} aria-hidden />
            </button>
          </form>
          <Suspense fallback={null}>
            <Explore />
          </Suspense>
        </div>
        <p className="mut small">Private test. What you add is private to you, and you can delete it any time.</p>
      </div>
      <div className="pic">
        <Image
          src="/people/practice.jpg"
          alt="A woman smiling at her laptop while she practises"
          fill
          sizes="50vw"
          priority
        />
        <div className="over">
          <p className="small" style={{ color: "#5c5e78" }}>
            Question 2 of 5
          </p>
          <p style={{ fontSize: 19, fontWeight: 500 }}>Tell me about a time something broke and you had to fix it.</p>
        </div>
      </div>
    </main>
  );
}
