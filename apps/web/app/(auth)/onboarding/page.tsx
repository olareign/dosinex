import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RECRUITER_TRIAL_DAYS } from "@/content/billing";
import { getUserRecord } from "@/lib/accounts";
import { env } from "@/lib/env";
import { getRecruiter } from "@/lib/recruiters";
import { requireUser } from "@/lib/session";
import { AuthPanel } from "@/components/AuthPanel";
import { OnboardingForm } from "./OnboardingForm";
import { RecruiterForm } from "./RecruiterForm";

export const metadata: Metadata = { title: "Get started" };

type Props = { searchParams: Promise<{ as?: string }> };

export default async function OnboardingPage({ searchParams }: Props) {
  const user = await requireUser();
  if (await getUserRecord(user.email)) redirect("/dashboard");
  if (await getRecruiter(user.email)) redirect("/recruit");
  const hiring = (await searchParams).as === "recruiter";

  // TODO(product): final domain. Until then show whatever NEXT_PUBLIC_SITE_URL is set to.
  const siteUrl = env().NEXT_PUBLIC_SITE_URL;
  const siteHost = siteUrl ? new URL(siteUrl).host : "dosinex";

  return (
    <AuthPanel
      title={hiring ? "Set up your hiring account" : "Claim your page"}
      lead={
        hiring
          ? `Search professionals who chose to be found and see the work behind each profile. Free for ${RECRUITER_TRIAL_DAYS} days, no card needed.`
          : "Pick the address clients will visit, then tell us who you are. You fill in projects and photos next."
      }
      side={hiring ? "hiring" : "talent"}
    >
      <nav className="au-switch" aria-label="Account type">
        <Link href="/onboarding" aria-current={hiring ? undefined : "page"}>
          I want a page
        </Link>
        <Link href="/onboarding?as=recruiter" aria-current={hiring ? "page" : undefined}>
          I&apos;m hiring
        </Link>
      </nav>
      {hiring ? <RecruiterForm /> : <OnboardingForm siteHost={siteHost} />}
    </AuthPanel>
  );
}
