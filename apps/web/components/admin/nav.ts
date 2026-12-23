import type { AdminCapability } from "@dosinex/shared";
import {
  Activity,
  BriefcaseBusiness,
  ClipboardCheck,
  CreditCard,
  FileStack,
  Gift,
  History,
  Inbox,
  LayoutDashboard,
  ServerCog,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from "lucide-react";

/** The console's pages, in menu order, with what it takes to see each one. `group` starts a new block in the menu. */
export const ADMIN_NAV: { href: string; label: string; icon: LucideIcon; needs?: AdminCapability; group?: true }[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users, needs: "users.view", group: true },
  { href: "/admin/content", label: "Content", icon: FileStack, needs: "content.view" },
  { href: "/admin/leads", label: "Enquiries", icon: Inbox, needs: "enquiries.view" },
  { href: "/admin/recruiters", label: "Recruiters", icon: BriefcaseBusiness, needs: "recruiters.view", group: true },
  { href: "/admin/assessments", label: "Assessments", icon: ClipboardCheck, needs: "assessments.view" },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, needs: "payments.view" },
  { href: "/admin/referrals", label: "Referrals", icon: Gift, needs: "referrals.view" },
  { href: "/admin/plans", label: "Plans & features", icon: SlidersHorizontal, needs: "plans.manage" },
  { href: "/admin/team", label: "Team", icon: ShieldCheck, needs: "team.manage", group: true },
  { href: "/admin/activity", label: "Activity", icon: Activity, needs: "activity.view" },
  { href: "/admin/history", label: "Admin history", icon: History, needs: "history.view" },
  { href: "/admin/system", label: "System", icon: ServerCog, needs: "system.manage" },
];
