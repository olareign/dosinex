import type { Lead } from "@/content/schemas";
import { BRAND_TOKENS as T, button, escapeHtml, h1, label, layout, MONO, p, type EmailContent } from "@dosinex/shared";

/*
 * Transactional email content. Pure functions: subject + HTML + plain text, unit-tested. The frame, button and colours
 * are shared with the API (packages/shared/src/email-layout.ts), so every email looks the same whoever sends it.
 */

// ── Password reset ──────────────────────────────────────────────────────────

function minutesLabel(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60} hour${minutes === 60 ? "" : "s"}` : `${minutes} minutes`;
}

export function passwordResetEmail({
  url,
  email,
  expiresInMinutes,
  recall,
}: {
  url: string;
  email: string;
  expiresInMinutes: number;
  /** For someone who asked on Recall. `frame` is the site the email's own pictures and links come from. */
  recall?: { frame: string };
}): EmailContent {
  const expiry = minutesLabel(expiresInMinutes);
  const subject = recall ? "Choose a new password for Dosinex Recall" : "Reset your Dosinex password";
  const same = "If you use one password for Recall and Dosinex, this changes it for both.";
  const html = layout({
    origin: recall?.frame ?? new URL(url).origin,
    preheader: `Choose a new password. The link expires in ${expiry}.`,
    body: [
      h1("Reset your password"),
      p(
        `Someone asked to reset the password for <strong>${escapeHtml(email)}</strong>. Use the button below to choose a new one. The link works once and expires in ${expiry}.${recall ? ` ${same}` : ""}`,
      ),
      `<div style="margin:24px 0;">${button(url, "Choose a new password")}</div>`,
      p(
        `If the button doesn't work, copy this link into your browser:<br><a href="${escapeHtml(url)}" style="color:${T.blueprint};word-break:break-all;font-family:${MONO};font-size:13px;">${escapeHtml(url)}</a>`,
        `font-size:14px;color:${T.inkMuted};`,
      ),
    ].join(""),
    footer: `Didn't ask for this? Ignore this email. Your password stays the same until the link is used.`,
  });
  const text = [
    subject,
    "",
    `Someone asked to reset the password for ${email}. Use this link to choose a new one. It works once and expires in ${expiry}:`,
    url,
    ...(recall ? ["", same] : []),
    "",
    "Didn't ask for this? Ignore this email. Your password stays the same until the link is used.",
  ].join("\n");
  return { subject, html, text };
}

export function passwordChangedEmail({
  email,
  changedAt,
  resetUrl,
  recall,
}: {
  email: string;
  changedAt: Date;
  /** Absolute link to the forgot-password page, for "this wasn't me". */
  resetUrl: string;
  /** Only their password for Recall changed. `frame` is the site the email's own pictures come from. */
  recall?: { frame: string };
}): EmailContent {
  const when = changedAt.toUTCString().replace(" GMT", " UTC");
  const product = recall ? "Recall" : "Dosinex";
  const subject = `Your ${product} password was changed`;
  const then = recall
    ? "Your Dosinex password is still the same."
    : "Every device was signed out, so you'll sign in again with the new password.";
  const html = layout({
    origin: recall?.frame ?? new URL(resetUrl).origin,
    preheader: "Your password was just changed. If that wasn't you, reset it now.",
    body: [
      h1("Your password was changed"),
      p(`The password for <strong>${escapeHtml(email)}</strong> was changed on ${escapeHtml(when)}. ${then}`),
      p(`If you made this change, there's nothing more to do.`),
      p(`<strong>If this wasn't you</strong>, someone else may have access. Reset your password now:`),
      `<div style="margin:24px 0;">${button(resetUrl, "Reset my password")}</div>`,
    ].join(""),
    footer: `You get this email whenever a ${product} password changes, so a change you didn't make never goes unnoticed.`,
  });
  const text = [
    subject,
    "",
    `The password for ${email} was changed on ${when}. ${then}`,
    "",
    "If you made this change, there's nothing more to do.",
    "",
    `If this wasn't you, someone else may have access. Reset your password now: ${resetUrl}`,
  ].join("\n");
  return { subject, html, text };
}

// ── New enquiry (to the engineer) ───────────────────────────────────────────

export function enquiryEmail({
  lead,
  firstName,
  slug,
  origin,
}: {
  lead: Pick<Lead, "name" | "email" | "company" | "message" | "createdAt">;
  firstName: string;
  slug: string;
  /** Absolute base URL, e.g. https://dosinex.com */
  origin: string;
}): EmailContent {
  const base = origin.replace(/\/$/, "");
  const inbox = `${base}/dashboard/leads`;
  const page = `${base}/${slug}`;
  const replyHref = `mailto:${lead.email}?subject=${encodeURIComponent("Re: your enquiry")}`;
  const received = new Date(lead.createdAt).toUTCString().replace(" GMT", " UTC");
  const rows: [string, string][] = [
    ["Name", lead.name],
    ["Email", lead.email],
    ...(lead.company ? ([["Company / project", lead.company]] as [string, string][]) : []),
    ["Received", received],
  ];
  const table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border:1px solid ${T.rule};">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="width:36%;padding:10px 12px;border-bottom:1px solid ${T.hairline};background:${T.paperSunken};vertical-align:top;">${label(k)}</td><td style="padding:10px 12px;border-bottom:1px solid ${T.hairline};font-size:15px;">${escapeHtml(v)}</td></tr>`,
    )
    .join("")}</table>`;
  const message = `<div style="margin:0 0 24px;padding:16px;border-left:3px solid ${T.hivisInk};background:${T.page};white-space:pre-wrap;font-size:15px;line-height:1.6;">${escapeHtml(lead.message)}</div>`;

  const subject = `New enquiry from ${lead.name}`;
  const html = layout({
    origin: base,
    preheader: `${lead.name}: ${lead.message.slice(0, 90)}`,
    body: [
      `<div style="margin:0 0 8px;">${label("Issued for enquiry")}</div>`,
      h1(`New enquiry from ${lead.name}`),
      p(`Hi ${escapeHtml(firstName)}, someone sent you an enquiry through your Dosinex page.`),
      table,
      message,
      `<div style="margin:0 0 16px;">${button(replyHref, `Reply to ${lead.name}`)}</div>`,
      p(
        `Replying to this email also reaches ${escapeHtml(lead.name)}. The enquiry is saved in your <a href="${escapeHtml(inbox)}" style="color:${T.blueprint};">Leads inbox</a>.`,
        `font-size:14px;color:${T.inkMuted};`,
      ),
    ].join(""),
    footer: `Sent because someone used the enquiry form on <a href="${escapeHtml(page)}" style="color:${T.inkMuted};">${escapeHtml(page.replace(/^https?:\/\//, ""))}</a>. Made with Dosinex.`,
  });
  const text = [
    `New enquiry from ${lead.name}`,
    "",
    `Hi ${firstName}, someone sent you an enquiry through your Dosinex page (${page}).`,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    lead.message,
    "",
    `Reply to this email to answer ${lead.name}. It's also in your Leads inbox: ${inbox}`,
  ].join("\n");
  return { subject, html, text };
}

// ── Admin accounts ──────────────────────────────────────────────────────────

export function adminInviteEmail({
  url,
  name,
  role,
  invitedBy,
}: {
  url: string;
  name: string;
  role: string;
  invitedBy: string;
}): EmailContent {
  const subject = "You're invited to help run Dosinex";
  const html = layout({
    origin: new URL(url).origin,
    preheader: `Set up your ${role} account. The link expires in 24 hours.`,
    body: [
      h1("Set up your admin account"),
      p(
        `Hi ${escapeHtml(name)}, ${escapeHtml(invitedBy)} invited you to the Dosinex admin console as <strong>${escapeHtml(role)}</strong>.`,
      ),
      p("You will choose a password and connect an authenticator app on your phone. It takes about three minutes."),
      `<div style="margin:24px 0;">${button(url, "Set up my account")}</div>`,
      p(
        `If the button doesn't work, copy this link into your browser:<br><a href="${escapeHtml(url)}" style="color:${T.blueprint};word-break:break-all;font-family:${MONO};font-size:13px;">${escapeHtml(url)}</a>`,
        `font-size:14px;color:${T.inkMuted};`,
      ),
    ].join(""),
    footer: "The link works once and expires in 24 hours. Not expecting this? Ignore it and nothing happens.",
  });
  const text = [
    "Set up your admin account",
    "",
    `Hi ${name}, ${invitedBy} invited you to the Dosinex admin console as ${role}.`,
    "You will choose a password and connect an authenticator app on your phone. Open this link to start:",
    url,
    "",
    "The link works once and expires in 24 hours. Not expecting this? Ignore it and nothing happens.",
  ].join("\n");
  return { subject, html, text };
}

export function adminResetEmail({ url }: { url: string }): EmailContent {
  const subject = "Reset your Dosinex admin password";
  const html = layout({
    origin: new URL(url).origin,
    preheader: "Choose a new admin password. The link expires in 1 hour.",
    body: [
      h1("Reset your admin password"),
      p(
        "Someone asked to reset the password for your Dosinex admin account. You will still need your authenticator code.",
      ),
      `<div style="margin:24px 0;">${button(url, "Choose a new password")}</div>`,
      p(
        `If the button doesn't work, copy this link into your browser:<br><a href="${escapeHtml(url)}" style="color:${T.blueprint};word-break:break-all;font-family:${MONO};font-size:13px;">${escapeHtml(url)}</a>`,
        `font-size:14px;color:${T.inkMuted};`,
      ),
    ].join(""),
    footer: "Didn't ask for this? Ignore it and tell an Owner. Your password stays the same until the link is used.",
  });
  const text = [
    "Reset your Dosinex admin password",
    "",
    "Someone asked to reset the password for your admin account. Open this link to choose a new one. It works once, for one hour:",
    url,
    "",
    "You will still need your authenticator code.",
    "Didn't ask for this? Ignore it and tell an Owner. Your password stays the same until the link is used.",
  ].join("\n");
  return { subject, html, text };
}

// ── Plans ───────────────────────────────────────────────────────────────────

/** Sent by an Owner to themselves, to see that the Gmail backup works. */
export function gmailTestEmail(origin: string): EmailContent {
  const subject = "Your Gmail backup works";
  const line = "This test came through Gmail. When Resend reaches its daily limit, emails will go out this way.";
  const footer = "You asked for this test on the Emails page of the Dosinex admin.";
  return {
    subject,
    html: layout({ origin, preheader: line, body: h1(subject) + p(line), footer }),
    text: [subject, "", line, "", footer].join("\n"),
  };
}

export function planEndingEmail({
  name,
  plan,
  trial,
  until,
  link,
}: {
  name: string;
  /** "Pro plan", "Recruiter plan" or "free trial". */
  plan: string;
  trial: boolean;
  /** Already formatted, e.g. "8 Jan 2027, 5:00 PM WAT". */
  until: string;
  link: string;
}): EmailContent {
  const ends = `your ${plan} ends on ${until}.`;
  const next = trial
    ? "Choose a plan to carry on without a break."
    : "Renew now and the new days are added to the time you have left.";
  const action = trial ? "Choose a plan" : "Renew";
  const why = "Nothing is charged unless you pay again yourself.";
  return {
    subject: `Your ${plan} ends on ${until}`,
    html: layout({
      origin: new URL(link).origin,
      preheader: next,
      body: [
        h1(`Your ${plan} is about to end`),
        p(`Hello ${escapeHtml(name)}, ${escapeHtml(ends)}`),
        p(next),
        `<div style="margin:24px 0;">${button(link, action)}</div>`,
      ].join(""),
      footer: why,
    }),
    text: [`Hello ${name}, ${ends}`, "", next, "", `${action}:`, link, "", why].join("\n"),
  };
}

/** To each Owner, when a payment has been confirmed. */
export function paidNoticeEmail({
  payer,
  product,
  amount,
  paidAt,
  reference,
  link,
}: {
  payer: string;
  product: string;
  amount: string;
  paidAt: string;
  reference: string;
  link: string;
}): EmailContent {
  const said = `${payer} paid ${amount} for ${product} on ${paidAt}.`;
  const state = "Paystack confirmed it and their plan is already on.";
  return {
    subject: `${amount} received: ${product}`,
    html: layout({
      origin: new URL(link).origin,
      preheader: said,
      body: [
        h1(`${amount} received`),
        p(escapeHtml(said)),
        p(state),
        p(`Reference: ${escapeHtml(reference)}`),
        `<div style="margin:24px 0;">${button(link, "See payments")}</div>`,
      ].join(""),
      footer: "Sent to every Owner of Dosinex.",
    }),
    text: [said, state, "", `Reference: ${reference}`, "", "See payments:", link].join("\n"),
  };
}

// ── Assessments ─────────────────────────────────────────────────────────────

export function assessmentInviteEmail({
  link,
  recruiter,
  company,
  title,
  minutes,
  closes,
  note,
}: {
  link: string;
  recruiter: string;
  company: string;
  title: string;
  minutes: number;
  /** Already formatted, e.g. "8 Jan 2027, 5:00 PM WAT"; empty when there is no closing time. */
  closes: string;
  /** What the recruiter wrote, if anything. */
  note?: string;
}): EmailContent {
  const before = closes ? ` before ${closes}` : "";
  const privacy = "You choose whether to take it. Your phone and email are never shared with them.";
  const html = layout({
    origin: new URL(link).origin,
    preheader: `${title}, ${minutes} minutes. Accept or decline${before}.`,
    body: [
      h1("You're invited to an assessment"),
      p(
        `${escapeHtml(recruiter)} at ${escapeHtml(company)} invited you to take <strong>${escapeHtml(title)}</strong> (${minutes} minutes).`,
      ),
      note
        ? `<div style="margin:0 0 16px;padding:16px;border-left:3px solid ${T.blueprint};background:${T.page};white-space:pre-wrap;font-size:15px;line-height:1.6;">${escapeHtml(note)}</div>`
        : "",
      p(`Open it${escapeHtml(before)} to accept or decline.`),
      `<div style="margin:24px 0;">${button(link, "See the assessment")}</div>`,
    ].join(""),
    footer: privacy,
  });
  const text = [
    `${recruiter} at ${company} invited you to an assessment: ${title} (${minutes} minutes).`,
    ...(note ? ["", `${recruiter} wrote:`, note] : []),
    "",
    `Open it${before} to accept or decline:`,
    link,
    "",
    privacy,
  ].join("\n");
  return { subject: `${company} invited you to an assessment`, html, text };
}

/** To the recruiter: enough happened during one attempt to be worth a look. It never says who, or that they cheated. */
export function integrityAlertEmail({
  link,
  title,
  count,
}: {
  link: string;
  title: string;
  count: number;
}): EmailContent {
  const html = layout({
    origin: new URL(link).origin,
    preheader: `${count} events were recorded during ${title}.`,
    body: [
      h1("Something to look at"),
      p(`${count} events have been recorded for one person taking <strong>${escapeHtml(title)}</strong>.`),
      p("This is not an automatic fail. See what happened, and when, before you decide."),
      `<div style="margin:24px 0;">${button(link, "See the timeline")}</div>`,
    ].join(""),
    footer: "Sent once per person, after the third recorded event.",
  });
  const text = [
    `${count} events have been recorded for one person taking ${title}. This is not an automatic fail; see the timeline before deciding:`,
    link,
  ].join("\n");
  return { subject: `Integrity notes on ${title}`, html, text };
}
