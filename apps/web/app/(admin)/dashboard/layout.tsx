import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SetupGate } from "@/components/cms/SetupGate";
import { InviteHere } from "@/components/pwa/GetApp";
import { DemoBar } from "@/components/demo/DemoBar";
import { MobileDock } from "@/components/cms/MobileDock";
import { NavDrawerProvider } from "@/components/cms/NavDrawer";
import { Sidebar, type NavItem } from "@/components/cms/Sidebar";
import { TopBar } from "@/components/cms/TopBar";
import { UnsavedChangesProvider } from "@/components/cms/UnsavedChanges";
import { ViewsChart } from "@/components/cms/ViewsChart";
import { publishState } from "@/content/cms";
import { missingRequired, setupLocked } from "@/content/setup";
import { collections, type CollectionName } from "@/content/schemas";
import { AskReferrer } from "@/components/referrals/AskReferrer";
import { ASKED_COOKIE, referralRules, shouldAskReferrer } from "@/lib/referrals";
import { getCmsContext } from "@/lib/cms-data";
import { myInvites } from "@/lib/hiring";
import { shownPlans } from "@/lib/plans";
import "@/styles/cms.css";
import "@/styles/plan-tag.css";
import "@/styles/shell.css";
import "@/styles/referrals.css";

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s · Dashboard · Dosinex" } };

const NAV_COLLECTIONS: CollectionName[] = [
  "experiences",
  "projects",
  "certifications",
  "education",
  "testimonials",
  "referees",
];

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const { email, account, draft, published, unread, weekViews, planTag } = await getCmsContext();
  const referralsOn = Boolean(await referralRules());
  const { features } = await shownPlans();
  // Invitations still waiting for an answer or a start, shown as a count beside Assessments.
  const openInvites = (await myInvites(account.slug)).filter(
    (i) => i.effective === "invited" || i.effective === "accepted" || i.effective === "in_progress",
  ).length;
  // The setup guide stays in the menu until the page is live and has what it needs; then it is just clutter.
  const required = {
    summary: draft.profile.summary,
    location: draft.profile.location,
    whatsapp: draft.profile.whatsapp,
  };
  const missing = missingRequired(required).length;
  // A new page stays on the setup guide until it has the basics, unless the owner skips.
  const locked = setupLocked({ ...required, published: Boolean(published), skipped: draft.settings.setupSkipped });
  // One thing at a time: the question waits until the setup guide is done.
  const askReferrer = !locked && !account.isDemo && (await shouldAskReferrer(email, account.slug));
  const items: NavItem[] = [
    ...(published && missing === 0
      ? []
      : [
          {
            href: "/dashboard/setup",
            label: "Setup guide",
            icon: "setup" as const,
            badge: missing || undefined,
            badgeLabel: "to do",
          },
        ]),
    { href: "/dashboard", label: "Overview", icon: "overview", group: "Workspace" },
    { href: "/dashboard/profile", label: "Profile", icon: "profile", group: "Your page" },
    { href: "/dashboard/design", label: "Design", icon: "design", group: "Your page" },
    {
      href: "/dashboard/experiences",
      label: "Your content",
      icon: "content",
      group: "Your page",
      children: NAV_COLLECTIONS.map((name) => ({
        href: `/dashboard/${name}`,
        label: collections[name].label,
        icon: name,
        count: draft[name].length,
      })),
    },
    { href: "/dashboard/tailor", label: "Tailor to a job", icon: "tailor", group: "Get hired" },
    { href: "/dashboard/cv", label: "CV", icon: "cv", group: "Get hired" },
    { href: "/dashboard/leads", label: "Leads", icon: "leads", group: "Get hired", badge: unread },
    {
      href: "/dashboard/assessments",
      label: "Assessments",
      icon: "assessments",
      group: "Get hired",
      badge: openInvites || undefined,
      badgeLabel: "to do",
    },
    { href: "/dashboard/billing", label: "Plan", icon: "billing", group: "Account" },
    ...(referralsOn
      ? [{ href: "/dashboard/referrals", label: "Refer people", icon: "referrals" as const, group: "Account" }]
      : []),
  ];
  const labels = Object.fromEntries([
    ...NAV_COLLECTIONS.map((n) => [n, collections[n].label]),
    ["setup", "Setup guide"],
    ["profile", "Profile"],
    ["design", "Design"],
    ["tailor", "Tailor to a job"],
    ["cv", "CV"],
    ["settings", "Settings"],
    ["leads", "Leads"],
    ["billing", "Plan"],
    ["referrals", "Refer people"],
    ["assessments", "Assessments"],
  ]);

  return (
    <UnsavedChangesProvider>
      <NavDrawerProvider>
        {account.isDemo && <DemoBar kind="professional" />}
        <div className="cms cms--mobile-nav">
          <Sidebar items={items} locked={locked} chart={locked ? undefined : <ViewsChart days={weekViews} />} />
          <div className="cms-main">
            <TopBar
              state={publishState(draft, published)}
              updatedAt={draft.updatedAt}
              labels={labels}
              locked={locked}
              plan={planTag}
              user={{
                name: draft.profile.name,
                slug: account.slug,
                avatar: draft.profile.avatar,
                live: Boolean(published),
              }}
            />
            <InviteHere on={features.install} />
            {askReferrer && <AskReferrer cookie={`${ASKED_COOKIE}=${account.slug}`} />}
            <SetupGate locked={locked}>{children}</SetupGate>
          </div>
          <MobileDock locked={locked} unread={unread} />
        </div>
      </NavDrawerProvider>
    </UnsavedChangesProvider>
  );
}
