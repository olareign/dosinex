import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Door, Notice } from "@/components/door";
import { SignInForm } from "@/components/door-forms";
import { askForAccess, continueWithDosinex } from "@/lib/actions";
import { ASK } from "@/lib/api";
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

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Dosinex Recall to practise, open your stories and start a live call.",
};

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
    <Door title="Welcome to Recall" lead="Sign in with your Dosinex email and password. It is the same account.">
      {notice && <Notice good={notice === "deleted" || notice === "asked"}>{NOTICE[notice]}</Notice>}
      {mayAsk ? (
        <form action={askForAccess}>
          <button className="btn primary" type="submit" style={{ width: "100%", minHeight: 52 }}>
            Ask for access
          </button>
        </form>
      ) : (
        <SignInForm dosinex={env().DOSINEX_URL.replace(/\/$/, "")} />
      )}
      <form action={continueWithDosinex}>
        <button className="btn" type="submit" style={{ width: "100%", minHeight: 52 }}>
          Continue with Dosinex <ArrowRight size={18} aria-hidden />
        </button>
      </form>
    </Door>
  );
}
