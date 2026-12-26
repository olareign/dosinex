import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Door, Notice } from "@/components/door";
import { SignInForm } from "@/components/door-forms";
import { env } from "@/lib/env";
import { currentPerson } from "@/lib/session";

const NOTICE: Record<string, string> = {
  ended: "You are signed out. Sign in to carry on.",
  shut: "Recall is not open for this account. What you saved is still kept.",
  changed: "Your password is changed. Sign in with the new one.",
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
  return (
    <Door title="Welcome to Recall" lead="Sign in with your email and password. A Dosinex account works here too.">
      {notice && <Notice good={notice === "deleted" || notice === "changed"}>{NOTICE[notice]}</Notice>}
      <SignInForm dosinex={env().DOSINEX_URL.replace(/\/$/, "")} />
    </Door>
  );
}
