import { iso, type Db } from "./db.js";
import { button, escapeHtml, h1, layout, p, type EmailContent } from "./email-layout.js";

/*
 * The "your assessment closes soon" reminder. The web app's cron route and the API's hourly job both use this, so the
 * rule for who is due and the words they get are written once.
 */

export type ReminderDue = {
  inviteId: string;
  slug: string;
  title: string;
  closesAt: string;
  recruiterName: string;
  company: string;
};

/** Pages under this prefix belong to the demo; nobody real is behind them, so they are never emailed. */
export const DEMO_SLUG_PREFIX = "demo-";
export const isDemoSlug = (slug: string): boolean => slug.startsWith(DEMO_SLUG_PREFIX);

/**
 * People due a reminder: invited or accepted, not started, in a window that closes within the assessment's reminder
 * hours. Each is claimed (reminded_at set) in the same statement that finds it, so two workers or a retry never
 * remind the same person twice.
 */
export async function claimReminders(db: Db, now: Date): Promise<ReminderDue[]> {
  const rows = await db.query<{
    id: string;
    slug: string;
    title: string;
    closes_at: unknown;
    name: string;
    company: string;
  }>(
    `update assessment_invites i set reminded_at = $1
       from assessments a, recruiters rc
      where a.id = i.assessment_id and rc.email = a.recruiter_email
        and i.reminded_at is null and i.status in ('invited', 'accepted')
        and a.reminder_hours > 0 and a.closes_at is not null
        and a.closes_at > $1 and a.closes_at - make_interval(hours => a.reminder_hours) <= $1
     returning i.id, i.slug, a.title, a.closes_at, rc.name, rc.company`,
    [now.toISOString()],
  );
  return rows.map((r) => ({
    inviteId: r.id,
    slug: r.slug,
    title: r.title,
    closesAt: iso(r.closes_at),
    recruiterName: r.name,
    company: r.company,
  }));
}

/**
 * A moment in the business time zone, e.g. "27 Oct 2026, 9:12 AM WAT". Screens show the reader's own zone; an email
 * cannot know it, so it says WAT.
 */
export function formatWhen(isoTime: string): string {
  const d = new Date(isoTime);
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Lagos",
  }).format(d);
  return `${date}, ${time} WAT`;
}

/** The reminder email itself. `link` is where the person opens their assessments. */
export function reminderEmail(d: ReminderDue, link: string): EmailContent {
  const closes = formatWhen(d.closesAt);
  return {
    subject: `Reminder: ${d.title} closes soon`,
    text: `${d.recruiterName} at ${d.company} is waiting for you to take ${d.title}. It closes ${closes}.\n\nOpen it here:\n${link}\n\nYou choose whether to take it.`,
    html: layout({
      origin: new URL(link).origin,
      preheader: `It closes ${closes}.`,
      body: [
        h1("Your assessment closes soon"),
        p(
          `${escapeHtml(d.recruiterName)} at ${escapeHtml(d.company)} is waiting for you to take <strong>${escapeHtml(d.title)}</strong>. It closes ${escapeHtml(closes)}.`,
        ),
        `<div style="margin:24px 0;">${button(link, "Open the assessment")}</div>`,
      ].join(""),
      footer: "You choose whether to take it. This is the only reminder you will get for it.",
    }),
  };
}
