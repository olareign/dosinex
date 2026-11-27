import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/AuthPanel";
import { RECRUITER_TRIAL_DAYS } from "@/content/billing";
import { auth } from "@/lib/auth";
import { env } from "@/lib/env";
import { RecruiterSignupForm } from "./RecruiterSignupForm";
import { SignupForm } from "./SignupForm";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Make your Dosinex page in a few minutes, free. Hiring? Start a free recruiter trial.",
};

type Props = { searchParams: Promise<{ as?: string }> };

export default async function SignupPage({ searchParams }: Props) {
  const session = await auth();
  if (session?.user) redirect("/dashboard");
  const hiring = (await searchParams).as === "recruiter";

  const siteUrl = env().NEXT_PUBLIC_SITE_URL;
  const siteHost = siteUrl ? new URL(siteUrl).host : "dosinex";

  return (
    <AuthPanel title={hiring ? "Find professionals" : "Create your page"}>
      <nav className="ob-switch" aria-label="Account type">
        <Link href="/signup" aria-current={hiring ? undefined : "page"}>
          I want a professional page
        </Link>
        <Link href="/signup?as=recruiter" aria-current={hiring ? "page" : undefined}>
          I&apos;m hiring
        </Link>
      </nav>
      {hiring ? (
        <>
          <p className="sp-lead">
            Search professionals who chose to be found and see the work behind each profile. Free for{" "}
            {RECRUITER_TRIAL_DAYS} days, no card needed.
          </p>
          <RecruiterSignupForm />
        </>
      ) : (
        <>
          <p className="sp-lead">Tell us who you are and pick your address. You add your work next.</p>
          <SignupForm siteHost={siteHost} />
        </>
      )}
      <p className="sp-annot">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </AuthPanel>
  );
}
