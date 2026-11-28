import { z } from "zod";

/*
 * Roles, pipelines and assessments: the shapes and the rules, with no database or network in here so every rule can
 * be tested on its own. See docs/assessments.md (Phase A) and docs/recruiter-workspace.md.
 */

// ── Pipeline ───────────────────────────────────────────────────────────────

export const STAGES = ["saved", "contacted", "replied", "interviewing", "offer", "hired", "not_a_fit"] as const;
export const Stage = z.enum(STAGES);
export type Stage = z.infer<typeof Stage>;

export const STAGE_LABEL: Record<Stage, string> = {
  saved: "Saved",
  contacted: "Contacted",
  replied: "Replied",
  interviewing: "Interviewing",
  offer: "Offer",
  hired: "Hired",
  not_a_fit: "Not a fit",
};

/** The board shows these; Hired and Not a fit leave the board and stay in the list. */
export const BOARD_STAGES: readonly Stage[] = ["saved", "contacted", "replied", "interviewing", "offer"];

export const RoleInput = z.object({
  title: z.string().trim().min(2, "Name the role, e.g. Finance manager").max(120, "At most 120 characters"),
  place: z.string().trim().max(80, "At most 80 characters").default(""),
  brief: z.string().trim().max(600, "Keep the brief under 600 characters").default(""),
});
export type RoleInput = z.infer<typeof RoleInput>;

// ── Questions ──────────────────────────────────────────────────────────────

export const ITEM_KINDS = ["single", "multi", "truefalse", "gap", "number", "short", "long", "file", "review"] as const;
export const ItemKind = z.enum(ITEM_KINDS);
export type ItemKind = z.infer<typeof ItemKind>;

export const KIND_LABEL: Record<ItemKind, string> = {
  single: "Single choice",
  multi: "Multiple choice",
  truefalse: "True / false",
  gap: "Fill in the gap",
  number: "Number",
  short: "Short answer",
  long: "Long answer",
  file: "File task",
  review: "Document review",
};

/** Kinds the computer marks on its own. Short answers are marked only when they match an accepted answer exactly. */
export const AUTO_KINDS: readonly ItemKind[] = ["single", "multi", "truefalse", "gap", "number"];
export const isAutoKind = (k: ItemKind): boolean => AUTO_KINDS.includes(k);
export const hasOptions = (k: ItemKind): boolean => k === "single" || k === "multi";

const Text = (max: number) => z.string().trim().max(max);

export const GuideLine = z.object({ text: Text(200).min(1), points: z.number().int().min(0).max(100) });
export type GuideLine = z.infer<typeof GuideLine>;

/**
 * The answer key, by kind: the correct option indexes for choices, true/false, accepted texts for a gap or short
 * answer, a number with a tolerance. Open kinds have no key; they have a scoring guide instead.
 */
export const AnswerKey = z.union([
  z.object({ options: z.array(z.number().int().min(0).max(9)).min(1).max(10) }),
  z.object({ truth: z.boolean() }),
  z.object({ accept: z.array(Text(120).min(1)).min(1).max(10) }),
  z.object({ value: z.number(), tolerance: z.number().min(0).default(0) }),
]);
export type AnswerKey = z.infer<typeof AnswerKey>;

export const ItemInput = z
  .object({
    section: Text(80).default(""),
    kind: ItemKind,
    prompt: Text(2000).min(3, "Write the question"),
    options: z.array(Text(300).min(1)).max(10).default([]),
    answerKey: AnswerKey.nullable().default(null),
    guide: z.array(GuideLine).max(8).default([]),
    points: z.number().int().min(0).max(100).default(1),
  })
  .superRefine((it, ctx) => {
    const issue = (message: string, path: string) => ctx.addIssue({ code: "custom", message, path: [path] });
    if (hasOptions(it.kind)) {
      if (it.options.length < 2) issue("Give at least two options", "options");
      const key = it.answerKey && "options" in it.answerKey ? it.answerKey.options : null;
      if (!key?.length) issue("Mark the correct option", "answerKey");
      else if (key.some((i) => i >= it.options.length))
        issue("The correct option must be one of the options", "answerKey");
      else if (it.kind === "single" && key.length !== 1)
        issue("A single-choice question has one correct option", "answerKey");
    }
    if (it.kind === "truefalse" && !(it.answerKey && "truth" in it.answerKey))
      issue("Choose true or false", "answerKey");
    if (it.kind === "gap" && !(it.answerKey && "accept" in it.answerKey))
      issue("Give the accepted answer", "answerKey");
    if (it.kind === "number" && !(it.answerKey && "value" in it.answerKey))
      issue("Give the correct number", "answerKey");
    if (!isAutoKind(it.kind) && it.kind !== "short" && it.guide.length === 0)
      issue("Add at least one line to the scoring guide", "guide");
  });
export type ItemInput = z.infer<typeof ItemInput>;
export type Item = ItemInput & { id: string; position: number };

/** What a candidate's answer looks like, by kind. Files are stored separately and referenced by id. */
export const AnswerValue = z.union([
  z.object({ choice: z.array(z.number().int().min(0).max(9)).max(10) }),
  z.object({ truth: z.boolean() }),
  z.object({ text: z.string().max(20000) }),
  z.object({ number: z.number().nullable() }),
  z.object({ fileId: z.string().uuid().nullable() }),
]);
export type AnswerValue = z.infer<typeof AnswerValue>;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * The automatic mark for an answer, or null when a person must mark it. Multiple choice is all-or-nothing: partial
 * credit for guessing would reward ticking everything.
 */
export function autoMark(item: Pick<Item, "kind" | "answerKey" | "points">, answer: AnswerValue | null): number | null {
  const key = item.answerKey;
  if (!answer) return isAutoKind(item.kind) ? 0 : null;
  switch (item.kind) {
    case "single":
    case "multi": {
      if (!key || !("options" in key) || !("choice" in answer)) return 0;
      const want = [...key.options].sort().join(",");
      const got = [...new Set(answer.choice)].sort().join(",");
      return want === got ? item.points : 0;
    }
    case "truefalse":
      return key && "truth" in key && "truth" in answer && answer.truth === key.truth ? item.points : 0;
    case "gap":
      return key && "accept" in key && "text" in answer && key.accept.some((a) => norm(a) === norm(answer.text))
        ? item.points
        : 0;
    case "number":
      return key &&
        "value" in key &&
        "number" in answer &&
        answer.number !== null &&
        Math.abs(answer.number - key.value) <= key.tolerance
        ? item.points
        : 0;
    case "short":
      // Marked automatically only on an exact accepted answer; anything else waits for the recruiter.
      return key && "accept" in key && "text" in answer && key.accept.some((a) => norm(a) === norm(answer.text))
        ? item.points
        : null;
    default:
      return null;
  }
}

/** Is there anything in this answer at all? Used for "11 of 12 answered". */
export function isAnswered(a: AnswerValue | null | undefined): boolean {
  if (!a) return false;
  if ("choice" in a) return a.choice.length > 0;
  if ("truth" in a) return true;
  if ("text" in a) return a.text.trim().length > 0;
  if ("number" in a) return a.number !== null;
  return a.fileId !== null;
}

export const wordCount = (s: string): number => (s.trim() ? s.trim().split(/\s+/).length : 0);

// ── Marks and totals ───────────────────────────────────────────────────────

export type MarkSource = "auto" | "ai" | "recruiter";
export type Mark = {
  itemId: string;
  points: number;
  source: MarkSource;
  at: string;
  comment?: string;
  quote?: string;
  confidence?: string;
};

/**
 * The mark that counts for each item: the newest recruiter mark, else the automatic one. AI suggestions are shown
 * beside the answer but never count until the recruiter confirms a mark.
 */
export function countingMarks(marks: readonly Mark[]): Map<string, Mark> {
  const out = new Map<string, Mark>();
  for (const m of [...marks].sort((a, b) => a.at.localeCompare(b.at))) {
    if (m.source === "ai") continue;
    const prev = out.get(m.itemId);
    if (!prev || m.source === "recruiter" || prev.source !== "recruiter") out.set(m.itemId, m);
  }
  return out;
}

export function latestSuggestion(marks: readonly Mark[], itemId: string): Mark | null {
  const ai = marks.filter((m) => m.itemId === itemId && m.source === "ai").sort((a, b) => b.at.localeCompare(a.at));
  return ai[0] ?? null;
}

export type Score = { confirmed: number; max: number; waiting: number; complete: boolean };

export function score(items: readonly Pick<Item, "id" | "points">[], marks: readonly Mark[]): Score {
  const counting = countingMarks(marks);
  let confirmed = 0;
  let waiting = 0;
  for (const it of items) {
    const m = counting.get(it.id);
    if (m) confirmed += m.points;
    else waiting += 1;
  }
  const max = items.reduce((s, it) => s + it.points, 0);
  return { confirmed: Math.round(confirmed * 100) / 100, max, waiting, complete: waiting === 0 };
}

// ── Time and status ────────────────────────────────────────────────────────

export const INVITE_STATUSES = ["invited", "accepted", "declined", "in_progress", "submitted"] as const;
export type StoredStatus = (typeof INVITE_STATUSES)[number];
export type InviteStatus = StoredStatus | "expired";

export const STATUS_LABEL: Record<InviteStatus, string> = {
  invited: "Not started",
  accepted: "Accepted",
  declined: "Declined",
  in_progress: "In progress",
  submitted: "Submitted",
  expired: "Expired",
};

/** A few seconds after the deadline are still accepted, so an answer typed in the last second is not lost in transit. */
export const GRACE_MS = 30_000;

/** When an attempt must end: the time limit (plus any extra time given) from the start. */
export function attemptDeadline(startedAt: string, timeLimitMin: number, extraMinutes: number): Date {
  return new Date(new Date(startedAt).getTime() + (timeLimitMin + extraMinutes) * 60_000);
}

/**
 * The status as people should see it. Expiry is worked out when read, not by a timer: an invitation nobody started
 * expires when the window closes; an attempt expires when its own deadline passes (it then counts as submitted).
 */
export function effectiveStatus(
  inv: { status: StoredStatus; startedAt?: string | null; extraMinutes: number },
  a: { closesAt: string | null; timeLimitMin: number },
  now: Date,
): InviteStatus {
  if (inv.status === "in_progress" && inv.startedAt) {
    const end = attemptDeadline(inv.startedAt, a.timeLimitMin, inv.extraMinutes).getTime() + GRACE_MS;
    return now.getTime() > end ? "submitted" : "in_progress";
  }
  if ((inv.status === "invited" || inv.status === "accepted") && a.closesAt && now > new Date(a.closesAt))
    return "expired";
  return inv.status;
}

export const Schedule = z
  .object({
    opensAt: z.string().datetime({ offset: true }),
    closesAt: z.string().datetime({ offset: true }),
  })
  .refine((s) => new Date(s.closesAt) > new Date(s.opensAt), {
    message: "It must close after it opens",
    path: ["closesAt"],
  });

// ── Allowance ──────────────────────────────────────────────────────────────

/** Candidates a recruiter can send assessments to per month (docs/assessments.md, Pricing). */
export const ALLOWANCE = { trial: 5, paid: 10 } as const;

/**
 * The allowance period: a paid month runs back from its end; a trial counts from the account's start.
 */
export function allowanceWindow(
  r: { createdAt: string; trialUntil: string; paidUntil?: string },
  now: Date,
): {
  from: Date;
  limit: number;
  resetsAt: Date | null;
} {
  if (r.paidUntil && new Date(r.paidUntil) > now) {
    const end = new Date(r.paidUntil);
    return { from: new Date(end.getTime() - 30 * 86_400_000), limit: ALLOWANCE.paid, resetsAt: end };
  }
  return { from: new Date(r.createdAt), limit: ALLOWANCE.trial, resetsAt: null };
}

// ── Integrity ──────────────────────────────────────────────────────────────

export const EVENT_KINDS = [
  "started",
  "blur",
  "fullscreen_exit",
  "paste",
  "large_input",
  "offline",
  "submitted",
  "auto_submitted",
] as const;
export const EventKind = z.enum(EVENT_KINDS);
export type EventKind = z.infer<typeof EventKind>;

/** Events that count towards the "times recorded" warning. */
export const FOUL_KINDS: readonly EventKind[] = ["blur", "fullscreen_exit", "paste", "large_input"];
/** On this many recorded events the recruiter is told straight away. Never an automatic fail. */
export const ALERT_AT = 3;

export const EVENT_TEXT: Record<EventKind, string> = {
  started: "Started",
  blur: "Left the assessment window",
  fullscreen_exit: "Left full screen",
  paste: "Tried to paste",
  large_input: "Typed a large block of text at once",
  offline: "Lost the connection",
  submitted: "Submitted",
  auto_submitted: "Time ran out; answers were submitted automatically",
};
