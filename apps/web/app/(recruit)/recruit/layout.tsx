import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DemoBar } from "@/components/demo/DemoBar";
import { RecruitNav } from "@/components/recruit/RecruitNav";
import { LocalTime } from "@/components/cms/LocalTime";
import { getRecruitContext } from "@/lib/recruit-context";
import { recruiters } from "@/lib/store";
import "@/styles/cms.css";
import "@/styles/recruit.css";
import "@/styles/hiring.css";

export const metadata: Metadata = {
  title: { default: "Find talent", template: "%s · Recruit · Dosinex" },
  robots: { index: false, follow: false },
};

export default async function RecruitLayout({ children }: { children: ReactNode }) {
  const { email, recruiter, access } = await getRecruitContext();
  const saved = (await recruiters().shortlist(email)).length;
  return (
    <div className="rc">
      {recruiter.isDemo && <DemoBar kind="recruiter" />}
      <RecruitNav name={recruiter.name} company={recruiter.company} saved={saved} />
      {access.reason === "trial" && !recruiter.isDemo && (
        <p className="rc-trial" role="status">
          Free trial until <LocalTime iso={access.until} format="date" />.
        </p>
      )}
      {!access.active && (
        <p className="rc-trial rc-trial--over" role="status">
          Your free trial has ended. <Link href="/recruit/billing">Choose a plan</Link> to keep searching. Your
          shortlist is kept.
        </p>
      )}
      <div className="rc-main">{children}</div>
    </div>
  );
}
