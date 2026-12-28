import type { AdminCapability } from "@dosinex/shared";
import {
  Activity,
  BriefcaseBusiness,
  ChartColumn,
  ClipboardCheck,
  CreditCard,
  Eye,
  FileStack,
  Gift,
  History,
  Inbox,
  LayoutDashboard,
  Mail,
  ServerCog,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  type LucideIcon,
  Wallet,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  needs?: AdminCapability;
  group?: true;
  /** In the Recall menu too. */
  shared?: true;
};
/** The console's pages, in menu order, with what it takes to see each one. `group` starts a new block in the menu. */
export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/visitors", label: "Visitors", icon: Eye, needs: "stats.view" },
  { href: "/admin/users", label: "Users", icon: Users, needs: "users.view", group: true },
  { href: "/admin/content", label: "Content", icon: FileStack, needs: "content.view" },
  { href: "/admin/leads", label: "Enquiries", icon: Inbox, needs: "enquiries.view" },
  { href: "/admin/recruiters", label: "Recruiters", icon: BriefcaseBusiness, needs: "recruiters.view", group: true },
  { href: "/admin/assessments", label: "Assessments", icon: ClipboardCheck, needs: "assessments.view" },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, needs: "payments.view" },
  { href: "/admin/referrals", label: "Referrals", icon: Gift, needs: "referrals.view" },
  { href: "/admin/plans", label: "Plans & features", icon: SlidersHorizontal, needs: "plans.manage" },
  { href: "/admin/team", label: "Team", icon: ShieldCheck, needs: "team.manage", group: true, shared: true },
  { href: "/admin/activity", label: "Activity", icon: Activity, needs: "activity.view" },
  { href: "/admin/history", label: "Admin history", icon: History, needs: "history.view", shared: true },
  { href: "/admin/emails", label: "Emails", icon: Mail, needs: "system.manage" },
  { href: "/admin/system", label: "System", icon: ServerCog, needs: "system.manage", shared: true },
];

/** The same console with the switch on Recall. */
export const RECALL_HOME = "/admin/recall";
export const RECALL_NAV: NavItem[] = [
  { href: RECALL_HOME, label: "Overview", icon: LayoutDashboard, needs: "recall.view" },
  { href: "/admin/recall/visitors", label: "Visitors", icon: Eye, needs: "stats.view" },
  { href: "/admin/recall/people", label: "People", icon: Users, needs: "recall.view", group: true },
  { href: "/admin/recall/income", label: "Income", icon: Wallet, needs: "payments.view" },
  { href: "/admin/recall/shared", label: "Shared passes", icon: Share2, needs: "recall.open" },
  { href: "/admin/recall/emails", label: "Emails", icon: Mail, needs: "recall.open" },
  { href: "/admin/recall/usage", label: "Usage & cost", icon: ChartColumn, needs: "recall.usage" },
  { href: "/admin/recall/answers", label: "AI for live answers", icon: Sparkles, needs: "recall.manage" },
  { href: "/admin/recall/settings", label: "Plans & features", icon: SlidersHorizontal, needs: "recall.manage" },
  ...ADMIN_NAV.filter((n) => n.shared),
];
