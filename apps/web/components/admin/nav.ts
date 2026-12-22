import type { AdminCapability } from "@dosinex/shared";
import {
  Activity,
  BriefcaseBusiness,
  ClipboardCheck,
  CreditCard,
  FileStack,
  History,
  Inbox,
  LayoutDashboard,
  ServerCog,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

/** The console's pages, in menu order, with what it takes to see each one. */
export const ADMIN_NAV: { href: string; label: string; icon: LucideIcon; needs?: AdminCapability }[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users, needs: "users.view" },
  { href: "/admin/content", label: "Content", icon: FileStack, needs: "content.view" },
  { href: "/admin/leads", label: "Enquiries", icon: Inbox, needs: "enquiries.view" },
  { href: "/admin/recruiters", label: "Recruiters", icon: BriefcaseBusiness, needs: "recruiters.view" },
  { href: "/admin/assessments", label: "Assessments", icon: ClipboardCheck, needs: "assessments.view" },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, needs: "payments.view" },
  { href: "/admin/team", label: "Team", icon: ShieldCheck, needs: "team.manage" },
  { href: "/admin/activity", label: "Activity", icon: Activity, needs: "activity.view" },
  { href: "/admin/history", label: "Admin history", icon: History, needs: "history.view" },
  { href: "/admin/system", label: "System", icon: ServerCog, needs: "system.manage" },
];
