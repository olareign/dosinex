import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { InviteHere } from "@/components/pwa/GetApp";
import { DemoBar } from "@/components/demo/DemoBar";
import { RecruitSide, RecruitTabs, RecruitTop } from "@/components/recruit/RecruitShell";
import { LocalTime } from "@/components/cms/LocalTime";
import { convertShortlist, homeFor, noticesFor } from "@/lib/hiring";
import { shownPlans } from "@/lib/plans";
import { getRecruitContext } from "@/lib/recruit-context";
import { hiring } from "@/lib/store";
import { recruiterSignOut } from "./actions";
import "@/styles/cms.css";
import "@/styles/recruit.css";
import "@/styles/hiring.css";
import "@/styles/tasks.css";
import "@/styles/shell.css";

export const metadata: Metadata = {
  title: { default: "Find talent", template: "%s · Recruit · Dosinex" },
  robots: { index: false, follow: false },
};

export default async function RecruitLayout({ children }: { children: ReactNode }) {
  const { email, recruiter, access } = await getRecruitContext();
  // The old shortlist becomes a role called "Shortlist" the first time, so nothing is lost.
  await convertShortlist(recruiter);
  const [roles, home, notices, { features }] = await Promise.all([
    hiring().listRoles(email),
    homeFor(recruiter),
    noticesFor(recruiter),
    shownPlans(),
  ]);
  const open = roles.filter((r) => !r.closedAt).map((r) => ({ id: r.id, title: r.title, people: r.members }));
  return (
    <div className="rc">
      {recruiter.isDemo && <DemoBar kind="recruiter" />}
      <div className="rs">
        <RecruitSide
          roles={open}
          counts={{ toMark: home.toMark, followUps: home.followUps, notices: notices.unread }}
          signOut={recruiterSignOut}
        />
        <div className="rs-body">
          <RecruitTop
            name={recruiter.name}
            company={recruiter.company}
            waiting={notices.unread}
            signOut={recruiterSignOut}
          />
          {access.reason === "trial" && !recruiter.isDemo && (
            <p className="rc-trial" role="status">
              Free trial until <LocalTime iso={access.until} format="date" />.
            </p>
          )}
          {!access.active && (
            <p className="rc-trial rc-trial--over" role="status">
              Your free trial has ended. Your roles, people and notes are kept.{" "}
              <Link href="/recruit/billing">Choose a plan</Link> to search and message again.
            </p>
          )}
          <InviteHere on={features.install} />
          <div className="rc-main">{children}</div>
        </div>
        <RecruitTabs />
      </div>
    </div>
  );
}
