import { BRAND_TOKENS as T, button, type EmailContent, escapeHtml, h1, layout, p } from "@dosinex/shared";
import { z } from "zod";

/*
 * The emails Recall's people get: welcome, receipt, and "your pass ends soon". Recall sends figures and dates, and the
 * words are written here, in the same frame as every other Dosinex email.
 */

const base = { id: z.uuid(), name: z.string().trim().max(120) };
const days = z.union([z.literal(1), z.literal(7), z.literal(30)]);
export const Letter = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("welcome") }),
  z.object({
    ...base,
    kind: z.literal("receipt"),
    reference: z.string().regex(/^rcl_[a-z0-9]{32}$/),
    days,
    amountKobo: z.number().int().positive(),
    paidAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    practices: z.number().int().min(0),
    liveHours: z.number().int().min(0),
  }),
  z.object({ ...base, kind: z.literal("ending"), endsAt: z.iso.datetime() }),
  z.object({
    ...base,
    kind: z.literal("code"),
    code: z.string().regex(/^\d{6}$/),
    minutes: z.number().int().min(1).max(60),
  }),
  z.object({
    ...base,
    kind: z.literal("shared"),
    // Names only: this goes to an address someone typed, so it must not be a way to send them anything else.
    by: z
      .string()
      .regex(/^[\p{L}\p{M}'’-]{1,40}$/u)
      .catch("Someone"),
    hours: z.number().int().min(1).max(500),
    linkEndsAt: z.iso.datetime(),
    token: z.string().regex(/^[A-Za-z0-9_-]{32}$/),
  }),
]);
export type Letter = z.infer<typeof Letter>;

const LOGO = { name: "Dosinex Recall", file: "recall-email.png", width: 91, height: 40 };

/** People use Recall from anywhere, and an email cannot know their time zone, so it says UTC. */
export function utc(iso: string): string {
  const d = new Date(iso);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(d);
  const day = part({ day: "numeric", month: "short", year: "numeric" }).replace("Sept", "Sep");
  const time = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(d);
  return `${day}, ${time.replace(/\s/g, " ")} UTC`;
}
const naira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString("en", { minimumFractionDigits: kobo % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** One is "1 practice"; more are "3 practices". */
const some = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

type Parts = {
  subject: string;
  preheader: string;
  title: string;
  /** Plain sentences, one for each paragraph. */
  say: string[];
  rows?: [string, string][];
  /** Missing when the person carries on where they were. */
  action?: { label: string; path: string };
  footer: string;
};

function parts(l: Letter): Parts {
  switch (l.kind) {
    case "welcome":
      return {
        subject: "Welcome to Recall",
        preheader: "Add what you have done, practise once, then take Recall into the real call.",
        title: "Welcome to Recall",
        say: [
          "Recall helps you talk about your own work when it counts. Three things to do first:",
          "1. Add what you have done. Bring in your CV, or paste what your AI app already knows about you.",
          "2. Practise once. Answer a few questions out loud and see what to improve.",
          "3. Open Recall on your next call. It hears the question and shows you what to say.",
        ],
        action: { label: "Start with your work", path: "/memory/add" },
        footer: "You get this once, because this email was used to open Recall. Not you? Ignore it.",
      };
    case "receipt":
      return {
        subject: `Your receipt for the ${l.days}-day pass`,
        preheader: `${naira(l.amountKobo)} paid. Your pass is on until ${utc(l.endsAt)}.`,
        title: "Your pass is on",
        say: ["Thank you. We received your payment, and you can use your pass now. This email is your receipt."],
        rows: [
          ["Pass", `Recall, ${l.days}-day pass`],
          ["Paid", naira(l.amountKobo)],
          ["Paid on", utc(l.paidAt)],
          ["Runs until", utc(l.endsAt)],
          ["Includes", `${some(l.liveHours, "hour")} of live calls and ${some(l.practices, "practice")}`],
          ["Reference", l.reference],
        ],
        action: { label: "See your receipt", path: `/plan/payments/${l.reference}` },
        footer: "The pass does not renew by itself. Nothing more is charged unless you buy another one.",
      };
    case "ending":
      return {
        subject: `Your Recall pass ends on ${utc(l.endsAt)}`,
        preheader: "Get another pass now and its days are added to the time you have left.",
        title: "Your pass ends soon",
        say: [
          `Your Recall pass ends on ${utc(l.endsAt)}.`,
          "If you have more calls coming up, get another pass now. Its days are added to the time you have left.",
          "What you saved stays yours either way.",
        ],
        action: { label: "See passes", path: "/plan" },
        footer: "The pass does not renew by itself, so nothing is charged unless you buy another one.",
      };
    case "code":
      return {
        subject: `${l.code} is your Recall code`,
        preheader: `Type it on Recall within ${l.minutes} minutes.`,
        title: "Your Recall code",
        say: [
          "Someone is creating a Recall account with this email, which already has a Dosinex account.",
          `If it is you, type this code on Recall within ${l.minutes} minutes. Both accounts are then linked, and your Dosinex password stays as it is.`,
        ],
        rows: [["Your code", l.code]],
        footer: "Not you? Ignore this email, and nothing changes. Never give the code to anyone.",
      };
    case "shared":
      return {
        subject: `${l.by} shared ${some(l.hours, "hour")} of Recall with you`,
        preheader: "Help beside you on interviews and calls. Already paid for.",
        title: `${l.by} shared Recall with you`,
        say: [
          `You have ${some(l.hours, "hour")} of live help on interviews and calls, from your own stories. ${l.by} has already paid for it.`,
          `The link works once, for one person, until ${utc(l.linkEndsAt)}. ${l.by} sees how many hours you use, never your calls.`,
        ],
        action: { label: `Accept ${some(l.hours, "hour")}`, path: `/join/${l.token}` },
        footer: `You got this because ${l.by} typed your email in Recall. Not expecting it? Ignore it, and nothing happens.`,
      };
  }
}

const table = (rows: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border:1px solid ${T.hairline};">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="width:32%;padding:10px 12px;border-bottom:1px solid ${T.hairline};background:${T.paperSunken};vertical-align:top;font-size:14px;color:${T.inkMuted};">${escapeHtml(k)}</td><td style="padding:10px 12px;border-bottom:1px solid ${T.hairline};font-size:15px;word-break:break-word;">${escapeHtml(v)}</td></tr>`,
    )
    .join("")}</table>`;

export function recallEmail(letter: Letter, home: string): EmailContent {
  const { subject, preheader, title, say, rows, action, footer } = parts(letter);
  const link = action && new URL(action.path, home).toString();
  const hello = letter.name ? `Hello ${letter.name.split(/\s+/)[0]},` : "Hello,";
  return {
    subject,
    html: layout({
      origin: new URL(home).origin,
      preheader,
      logo: LOGO,
      body: [
        h1(title),
        p(escapeHtml(hello)),
        ...say.map((s) => p(escapeHtml(s))),
        rows ? table(rows) : "",
        action && link ? `<div style="margin:24px 0 8px;">${button(link, action.label)}</div>` : "",
      ].join(""),
      footer: escapeHtml(footer),
    }),
    text: [
      hello,
      "",
      ...say.flatMap((s) => [s, ""]),
      ...(rows ? [...rows.map(([k, v]) => `${k}: ${v}`), ""] : []),
      ...(action ? [`${action.label}: ${link}`, ""] : []),
      footer,
    ].join("\n"),
  };
}
