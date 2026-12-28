import { can } from "@dosinex/shared";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { StatusProvider } from "@/components/admin/Status";
import { NavDrawerProvider } from "@/components/cms/NavDrawer";
import { emailTrouble, getAttention, greeting, recallCounts } from "@/lib/admin-dashboard";
import { requireAdmin } from "@/lib/admin-session";
import { adminAccounts } from "@/lib/store";
import "@/styles/cms.css";
import "@/styles/shell.css";
import "@/styles/admin.css";
import "@/styles/admin-recall.css";

export const metadata: Metadata = { title: { absolute: "Dosinex Admin" }, robots: { index: false, follow: false } };

const part = (now: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", ...options }).format(now).replace("Sept", "Sep");

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // The shell needs a signed-in admin. Each page checks its own capability too: a layout is not re-run on every
  // navigation, so it can never be the only check.
  const admin = await requireAdmin();
  const now = new Date();
  const owner = can(admin.role, "team.manage");
  const [attention, team, recall, emails] = await Promise.all([
    getAttention(admin),
    owner ? adminAccounts().list() : null,
    recallCounts(admin.role, admin.email),
    emailTrouble(admin.role),
  ]);
  const people = team?.filter((a) => a.status !== "disabled");
  const counts = {
    "/admin/team": attention.filter((a) => a.kind === "Team" && a.tone === "red").length,
    "/admin/emails": emails?.stopped ?? 0,
    "/admin/recall/emails": recall.failedEmails,
  };

  return (
    <NavDrawerProvider>
      <div className="cms ad">
        <AdminSidebar
          name={admin.name}
          role={admin.role}
          counts={counts}
          twoStep={people ? { on: people.filter((a) => a.twoStep).length, of: people.length } : null}
        />
        <div className="cms-main">
          <main className="ad-page">
            <AdminHeader
              hello={`${greeting(now)}, ${admin.name.split(" ")[0]}`}
              today={`${part(now, { weekday: "long" })}, ${part(now, { day: "2-digit", month: "short", year: "numeric" })}`}
              attention={attention}
            />
            <StatusProvider>{children}</StatusProvider>
          </main>
        </div>
      </div>
    </NavDrawerProvider>
  );
}
