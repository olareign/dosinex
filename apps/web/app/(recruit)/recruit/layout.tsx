import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { DemoBar } from "@/components/demo/DemoBar";
import { RecruitSide, RecruitTabs, RecruitTop } from "@/components/recruit/RecruitShell";
import { LocalTime } from "@/components/cms/LocalTime";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring, recruiters } from "@/lib/store";
import { recruiterSignOut } from "./actions";
import "@/styles/cms.css";
import "@/styles/recruit.css";
import "@/styles/hiring.css";
import "@/styles/shell.css";

export const metadata: Metadata = {
  title: { default: "Find talent", template: "%s · Recruit · Dosinex" },
  robots: { index: false, follow: false },
};

export default async function RecruitLayout({ children }: { children: ReactNode }) {
  const { email, recruiter, access } = await getRecruitContext();
  const [saved, roles] = await Promise.all([recruiters().shortlist(email), hiring().listRoles(email)]);
  const open = roles.filter((r) => !r.closedAt).map((r) => ({ id: r.id, title: r.title, people: r.members }));
  return (
    <div className="rc">
      {recruiter.isDemo && <DemoBar kind="recruiter" />}
      <div className="rs">
        <RecruitSide roles={open} saved={saved.length} />
        <div className="rs-body">
          <RecruitTop name={recruiter.name} company={recruiter.company} signOut={recruiterSignOut} />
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
        <RecruitTabs saved={saved.length} />
      </div>
    </div>
  );
}
