import { z } from "zod";

/* Sharing the hours of a 30-day pass: what the owner, the guest and the admin send and see. */

/** The only pass whose hours can be shared. The shorter ones have few to give away. */
export const SHARE_DAYS = 30;
/** People one owner can share with at a time: four on one pass, with the owner. */
export const SHARE_PLACES = 3;
/** How long a link waits to be used. */
export const SHARE_LINK_HOURS = 48;
/** Invitations by email one owner can send in a day. */
export const SHARE_EMAILS_A_DAY = 10;

const Hours = z.number("Choose how many hours").int("Give whole hours").min(1, "Give at least 1 hour").max(500);
const Name = z
  .string()
  .trim()
  .min(2, "Type their name, so you can tell people apart")
  .max(60, "At most 60 characters")
  .regex(/^[\p{L}\p{M}\p{N} .'’-]+$/u, "Use letters, numbers and spaces only");
export const ShareHoursInput = z.object({ key: z.string().min(8).max(80), name: Name, hours: Hours });
export type ShareHoursInput = z.infer<typeof ShareHoursInput>;
export const ChangeHoursInput = z.object({ hours: Hours });
export const ShareEmailInput = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "That email is too long")
    .pipe(z.email("Enter a full email address, such as name@example.com")),
});
export const SHARE_TOKEN = /^[A-Za-z0-9_-]{32}$/;
export const ShareTokenInput = z.object({ token: z.string().regex(SHARE_TOKEN) });

/** waiting: the link was not used yet. expired: it was never used in time, so it holds no hours. */
export type ShareState = "waiting" | "on" | "expired";
export type SharedPerson = {
  id: string;
  name: string;
  /** From 0. It stays the same while they are there, and picks their colour. */
  place: number;
  state: ShareState;
  seconds: number;
  usedSeconds: number;
  /** They are on a call with these hours right now. */
  busy: boolean;
  /** When the link stops working. Only while it waits. */
  linkEndsAt: string | null;
};
export type HoursFromSomeone = {
  id: string;
  by: string;
  seconds: number;
  usedSeconds: number;
  endsAt: string;
  calls: { id: string; title: string; seconds: number; at: string }[];
};
export type SharedHours = {
  /** Null when this person has no running 30-day pass, or sharing is switched off. */
  owner: {
    endsAt: string;
    seconds: number;
    /** What the owner used themselves. */
    ownSeconds: number;
    /** Used by people the owner does not share with any more. */
    pastSeconds: number;
    leftSeconds: number;
    /** Whole hours that can be given now. */
    canGive: number;
    places: number;
    /** Invitations can be sent by email. */
    emails: boolean;
    people: SharedPerson[];
  } | null;
  /** Hours others gave to this person. */
  from: HoursFromSomeone[];
};
/** The token makes the link: `<Recall>/join/<token>`. */
export type ShareLink = { person: SharedPerson; token: string };

/** What someone who opens a link sees. Anything but `open` can only say why, and never whose link it was. */
export type ShareInvite =
  | { state: "open"; by: string; hours: number; linkEndsAt: string; endsAt: string; demo: boolean }
  | { state: "used" | "gone" };

// ── For the admin dashboard ─────────────────────────────────────────────────

export const SHARE_SORTS = ["newest", "ending", "hours"] as const;
export const SharesQuery = z.object({
  search: z.string().trim().max(100).default("").catch(""),
  state: z.enum(["running", "ended"]).optional().catch(undefined),
  sort: z.enum(SHARE_SORTS).default("newest").catch("newest"),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10).catch(10),
});
export type RecallShare = {
  passId: string;
  owner: { id: string; name: string; email: string } | null;
  endsAt: string;
  running: boolean;
  sharedSeconds: number;
  usedSeconds: number;
  /** How many places are taken now. */
  places: number;
  people: {
    id: string;
    name: string;
    state: ShareState | "stopped";
    seconds: number;
    usedSeconds: number;
    /** Who opened the link. */
    guest: { id: string; name: string; email: string } | null;
  }[];
};
