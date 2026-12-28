import "server-only";
import type { RecallCounts } from "@dosinex/recall/admin";
import type { InstallCount } from "@dosinex/recall/install";
import { type AdminRole, can, formatNaira } from "@dosinex/shared";
import { cache } from "react";
import { listAccounts, viewsBySlug, type AccountRow } from "./admin";
import { fromRecall, recallAdmin } from "./recall-admin";
import { gmailSetup } from "./gmail";
import { currentSettings } from "./plans";
import { admin as adminStoreOf, adminAccounts, installs, outgoing } from "./store";
import type { PaymentSummary } from "./store/admin";
import type { AdminRecord, HistoryEntry } from "./store/admins";
import { listeningWords } from "./recall-listening";

/*
 * The admin overview. Each part is only read when the person's role may see it, so nothing they cannot see is ever in
 * the page. Red needs someone now, amber soon, and every colour comes with a word.
 */

export type Tone = "red" | "amber" | "green" | "blue" | "grey";

export type Attention = {
  id: string;
  /** What kind of thing it is, in the words of the menu. */
  kind: "Payments" | "Team" | "Recall" | "Emails";
  at: string;
  title: string;
  note: string;
  label: string;
  tone: "red" | "amber";
  /** Where to deal with it, once there is a page for it. */
  href?: string;
};

export type EmailTrouble = {
  stopped: number;
  gmailBroken: boolean;
  /** Sent by Gmail today, which only happens once Resend is full. */
  byGmail: number;
  waiting: number;
};
const NO_COUNTS: RecallCounts = { failedEmails: 0 };

/** Dosinex runs on Nigerian time, which has no summer change: always one hour ahead of UTC. */
const LAGOS_MS = 60 * 60_000;
export function monthStart(now: Date): Date {
  const local = new Date(now.getTime() + LAGOS_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - LAGOS_MS);
}

export function greeting(now: Date): string {
  const hour = new Date(now.getTime() + LAGOS_MS).getUTCHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** How someone on the team is doing, in a word. The one place this is decided. */
export function teamStatus(a: AdminRecord, now: Date): { label: string; tone: Tone } {
  if (a.status === "disabled") return { label: "Off", tone: "grey" };
  if (a.status === "active")
    return a.twoStep ? { label: "Active", tone: "blue" } : { label: "Setting up app", tone: "amber" };
  if (a.hasPassword) return { label: "Setting up app", tone: "amber" };
  if (!a.inviteExpiresAt || new Date(a.inviteExpiresAt) <= now) return { label: "Invite expired", tone: "red" };
  return { label: "Invited", tone: "amber" };
}

export function attentionFrom(
  payments: PaymentSummary | null,
  team: AdminRecord[] | null,
  now: Date,
  recall: RecallCounts = NO_COUNTS,
  emails: EmailTrouble | null = null,
): Attention[] {
  const { failedEmails, listening } = recall;
  const items: Attention[] = [];
  for (const p of payments?.review ?? [])
    items.push({
      id: p.reference,
      kind: "Payments",
      at: p.at,
      title: p.name,
      note: `Paystack's amount doesn't match the ${formatNaira(p.amountKobo)} we asked for.`,
      label: "Needs a check",
      tone: "red",
      href: "/admin/payments?status=review",
    });
  if (payments?.unconfirmed)
    items.push({
      id: "unconfirmed",
      kind: "Payments",
      at: now.toISOString(),
      title: payments.unconfirmed === 1 ? "1 unconfirmed payment" : `${payments.unconfirmed} unconfirmed payments`,
      note: "Started over a day ago with no answer. Open Payments and check them with Paystack.",
      label: "Check soon",
      tone: "amber",
      href: "/admin/payments?status=pending",
    });
  if (listening) {
    const words = listeningWords(listening);
    items.push({
      id: "recall-listening",
      kind: "Recall",
      at: listening.lastAt,
      title: words.title,
      note: words.note,
      label: "Act now",
      tone: "red",
      href: "/admin/recall",
    });
  }
  if (failedEmails)
    items.push({
      id: "recall-emails",
      kind: "Recall",
      at: now.toISOString(),
      title: failedEmails === 1 ? "1 Recall email did not go out" : `${failedEmails} Recall emails did not go out`,
      note: "Someone is missing a welcome, a receipt or a reminder. See why, then send it again.",
      label: "Failed",
      tone: "red",
      href: "/admin/recall/emails?state=failed",
    });
  if (emails?.stopped)
    items.push({
      id: "emails",
      kind: "Emails",
      at: now.toISOString(),
      title: emails.stopped === 1 ? "1 email did not go out" : `${emails.stopped} emails did not go out`,
      note: "See why, then send it again or remove it.",
      label: "Needs a check",
      tone: "red",
      href: "/admin/emails",
    });
  if (emails?.gmailBroken)
    items.push({
      id: "gmail",
      kind: "Emails",
      at: now.toISOString(),
      title: "The Gmail backup cannot sign in",
      note: "Emails over the daily limit wait instead of going out. Check the address and the app password.",
      label: "Fix soon",
      tone: "amber",
      href: "/admin/emails",
    });
  if (emails?.byGmail || emails?.waiting) {
    const { byGmail, waiting } = emails;
    const count = (k: number) => (k === 1 ? "1 email" : `${k} emails`);
    items.push({
      id: "emails-full",
      kind: "Emails",
      at: now.toISOString(),
      title: byGmail ? "Resend is full, so Gmail took over" : `${count(waiting)} waiting to go out`,
      note: [
        byGmail && `Gmail has sent ${count(byGmail)} today.`,
        waiting
          ? `${byGmail ? `${count(waiting)} waiting. ` : ""}They go out by themselves when there is room.`
          : "Nothing is waiting.",
      ]
        .filter(Boolean)
        .join(" "),
      label: waiting ? "Waiting" : "Backup in use",
      tone: "amber",
      href: "/admin/emails",
    });
  }
  for (const a of team ?? []) {
    const s = teamStatus(a, now);
    if (a.status !== "invited" || (s.tone !== "red" && s.tone !== "amber")) continue;
    items.push({
      id: a.id,
      kind: "Team",
      at: a.createdAt,
      title: a.name,
      note:
        s.tone === "red"
          ? "The invitation ran out before they used it. Send a new one."
          : a.hasPassword
            ? "Has a password, but no authenticator app yet."
            : "Has not opened the invitation yet.",
      label: s.label,
      tone: s.tone,
      href: "/admin/team",
    });
  }
  return items.sort((a, b) => Number(b.tone === "red") - Number(a.tone === "red") || b.at.localeCompare(a.at));
}

const paymentsFor = cache(async (allowed: boolean): Promise<PaymentSummary | null> => {
  const now = new Date();
  return allowed ? adminStoreOf().payments(monthStart(now), now) : null;
});
const teamFor = cache(async (allowed: boolean): Promise<AdminRecord[] | null> =>
  allowed ? adminAccounts().list() : null,
);

/** Null when they may not see it, or when it cannot be read: the shell must never fail because of it. */
export const emailTrouble = cache(async (role: AdminRole): Promise<EmailTrouble | null> => {
  if (!can(role, "system.manage")) return null;
  try {
    const { stopped, login, gmail, waiting } = await outgoing().counts(new Date());
    return { stopped, gmailBroken: login > 0 || gmailSetup().state === "wrong", byGmail: gmail, waiting };
  } catch (err) {
    console.error("[email] could not read the waiting list:", err instanceof Error ? err.message : err);
    return null;
  }
});

/** The shell is on every page, so a sleeping Recall may only hold it up for a moment. No answer means no number. */
const RECALL_WAIT_MS = 1500;
export const recallCounts = cache(async (role: AdminRole, email: string): Promise<RecallCounts> => {
  if (!can(role, "recall.open")) return NO_COUNTS;
  const answer = fromRecall(recallAdmin({ email }).counts()).catch(() => null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => {
    timer = setTimeout(() => done(null), RECALL_WAIT_MS);
  });
  const first = await Promise.race([answer, late]);
  clearTimeout(timer);
  if (!first || !("data" in first)) return NO_COUNTS;
  return first.data;
});

/** What needs this person, for the header's bell, the menu's counts and the overview. Read once per request. */
export async function getAttention(admin: AdminRecord): Promise<Attention[]> {
  const [payments, team, recall, emails] = await Promise.all([
    paymentsFor(can(admin.role, "payments.view")),
    teamFor(can(admin.role, "team.manage")),
    recallCounts(admin.role, admin.email),
    emailTrouble(admin.role),
  ]);
  return attentionFrom(payments, team, new Date(), recall, emails);
}

export type Trend = { label: string; days: number[]; total: number; before: number };

/** The last seven days against the seven before them. */
export function trend(label: string, fourteen: readonly number[]): Trend {
  const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
  const days = fourteen.slice(-7);
  return { label, days, total: sum(days), before: sum(fourteen.slice(0, -7)) };
}

/** "Up 17%", "Down 4%", "No change", or "New" when there was nothing to compare with. */
export function changeWords(t: Pick<Trend, "total" | "before">): { text: string; tone: Tone } {
  if (t.total === t.before) return { text: "No change", tone: "grey" };
  if (t.before === 0) return { text: "New", tone: "green" };
  const pct = Math.round((100 * (t.total - t.before)) / t.before);
  if (pct === 0) return { text: "No change", tone: "grey" };
  return pct > 0 ? { text: `Up ${pct}%`, tone: "green" } : { text: `Down ${-pct}%`, tone: "amber" };
}

export type Dashboard = {
  counts: { users: number; pro: number; live: number; suspended: number };
  newest: AccountRow[];
  payments: PaymentSummary | null;
  team: AdminRecord[] | null;
  history: HistoryEntry[] | null;
  trends: Trend[] | null;
  /** Devices with the app, and whether people are being invited to get it. */
  app: { count: InstallCount; inviting: boolean } | null;
  attention: Attention[];
};

export async function getDashboard(admin: AdminRecord, now: Date = new Date()): Promise<Dashboard> {
  const accounts = await listAccounts();
  const [attention, payments, team, history, trends, app] = await Promise.all([
    getAttention(admin),
    paymentsFor(can(admin.role, "payments.view")),
    teamFor(can(admin.role, "team.manage")),
    can(admin.role, "history.view")
      ? adminAccounts()
          .history({ page: 0, pageSize: 6 })
          .then((h) => h.rows)
      : null,
    can(admin.role, "stats.view") ? getTrends(accounts, now) : null,
    can(admin.role, "stats.view")
      ? Promise.all([installs().count(), currentSettings()]).then(([count, s]) => ({
          count,
          inviting: s.features.install,
        }))
      : null,
  ]);
  return {
    counts: {
      users: accounts.length,
      pro: accounts.filter((a) => a.plan === "pro").length,
      live: accounts.filter((a) => a.status === "live" || a.status === "changes").length,
      suspended: accounts.filter((a) => a.status === "suspended").length,
    },
    newest: accounts.slice(0, 5),
    payments,
    team,
    history,
    trends,
    app,
    attention,
  };
}

async function getTrends(accounts: AccountRow[], now: Date): Promise<Trend[]> {
  const [views, daily] = await Promise.all([
    viewsBySlug(
      accounts.map((a) => a.slug),
      14,
      now,
    ),
    adminStoreOf().daily(14, now),
  ]);
  const pageViews = Array.from({ length: 14 }, (_, i) => [...views.values()].reduce((n, v) => n + (v[i] ?? 0), 0));
  return [
    trend("Page views", pageViews),
    trend("New users", daily.signups),
    trend("Enquiries sent", daily.enquiries),
    trend("First publishes", daily.published),
  ];
}
