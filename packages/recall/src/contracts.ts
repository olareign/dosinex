import type { VideoPlan } from "./video.js";
import type { Pass } from "./admin.js";
import { z } from "zod";
import type { CallHelp, CallSummary, PlannedCall } from "./call.js";
import type { PlanNow } from "./pass.js";

/* The one description of every request and answer between Recall's web app and its API. */

export const ITEM_KINDS = ["role", "project", "skill", "story", "preference"] as const;
export const ItemKind = z.enum(ITEM_KINDS);
export type ItemKind = z.infer<typeof ItemKind>;
export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
  role: "Job",
  project: "Project",
  skill: "Skill or training",
  story: "Story",
  preference: "How I work",
};
export const ItemState = z.enum(["waiting", "kept", "removed"]);
export type ItemState = z.infer<typeof ItemState>;
export type Origin = "paste" | "file" | "cv" | "dosinex" | "page" | "typed" | "app";
/** told: the person said it. seen: the AI saw it in their work. guess: the AI worked it out. cv: from a CV. */
export type Certainty = "told" | "seen" | "guess" | "cv";

export type Item = {
  id: string;
  kind: ItemKind;
  title: string;
  body: string;
  organisation: string;
  period: string;
  origin: Origin;
  originLabel: string;
  certainty: Certainty;
  checkReason: string | null;
  state: ItemState;
  edited: boolean;
  hasCue: boolean;
  createdAt: string;
};

const trimmed = (min: number, max: number, empty: string) =>
  z
    .string()
    .trim()
    .min(min, empty)
    .max(max, `At most ${max.toLocaleString("en")} characters`);

export const PASTE_MIN = 80;
export const PASTE_MAX = 60_000;
export const FILE_MAX_BYTES = 3 * 1024 * 1024;

export const PasteInput = z.object({
  text: trimmed(PASTE_MIN, PASTE_MAX, "Paste the whole answer. This is too short to use."),
  source: z.enum(["ChatGPT", "Claude", "Codex", "Another AI app"]).default("Another AI app"),
});
export const FileInput = z.object({
  name: z.string().trim().min(1).max(200),
  /** The file itself, base64. */
  data: z
    .string()
    .min(1, "Choose a file")
    .max(Math.ceil((FILE_MAX_BYTES * 4) / 3) + 8, "That file is bigger than 3 MB"),
  as: z.enum(["history", "cv"]),
});
/** How many uploaded CVs a person keeps. */
export const CV_MOST = 5;
/** A CV to keep for calls. `learn`: also sort it into memory. */
export const CvInput = FileInput.omit({ as: true }).extend({
  learn: z.boolean().default(false),
  /** The one that makes room when the list is full. The person was shown which one it is, and agreed. */
  replaces: z.uuid().optional(),
});
/** `next`: the one a new call starts with, which is the CV of the last call, or else the newest. */
export type SavedCv = { id: string; name: string; createdAt: string; next?: boolean };
/** A script to read aloud. Its words come back; nothing is kept. */
export const ScriptFileInput = FileInput.omit({ as: true });
export type ScriptText = { text: string };
/** About seven minutes of reading, a little more than the longest video. */
export const SCRIPT_MAX = 6000;
export const ItemInput = z.object({
  kind: ItemKind,
  title: trimmed(1, 200, "Add a title"),
  body: z.string().trim().max(4000, "At most 4,000 characters").default(""),
  organisation: z.string().trim().max(160, "At most 160 characters").default(""),
  period: z.string().trim().max(60, "At most 60 characters").default(""),
});
export type ItemInput = z.infer<typeof ItemInput>;
export const KeepInput = z.object({ ids: z.array(z.uuid()).min(1, "Choose at least one item").max(50) });
export const ItemStateInput = z.object({ state: ItemState });
export const ItemQuery = z.object({
  state: ItemState.optional().catch(undefined),
  kind: ItemKind.optional().catch(undefined),
  search: z.string().trim().max(100).default("").catch(""),
  page: z.coerce.number().int().min(1).max(1000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10).catch(10),
});
export type Page<T> = { items: T[]; total: number; page: number; pageSize: number; totalPages: number };
export type MemoryCounts = { waiting: number; kept: number; all: number };

export type ImportRecord = {
  id: string;
  kind: "paste" | "file" | "cv" | "dosinex" | "page" | "app";
  label: string;
  status: "queued" | "sorting" | "ready" | "failed";
  problem: string | null;
  itemCount: number;
  createdAt: string;
};
/** `repeated`: the same text was sent before, so nothing new was made. */
export type ImportResult = { import: ImportRecord; repeated: boolean };
/** `learned` is null when the CV was only kept for calls. */
export type CvSaved = { cv: SavedCv; learned: ImportResult | null };

// ── AI apps that send career memory themselves ──────────────────────────────

/** An app the person allowed to send career memory. It can never read what is stored. */
export type Connection = {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** The newest history it sent. `items` is how many were found, once `state` is "ready". */
  sent: { state: "sorting" | "ready" | "failed"; items: number; at: string } | null;
};
/** `address` is what a person gives their AI app. Null when there is none to give, as in the demo. */
export type Connections = { open: boolean; address: string | null; connections: Connection[] };
/** An AI app asking to be let in. `returnsTo` is where the person's browser goes afterwards. */
export type ConnectAsk = { name: string; returnsTo: string; onThisComputer: boolean };
export const ConnectAskId = z.string().regex(/^[\w-]{20,64}$/);
export const ConnectAnswer = z.object({ allow: z.boolean() });
export type ConnectGo = { go: string };
export const MAX_CONNECTIONS = 10;

// ── CVs shared from Dosinex ─────────────────────────────────────────────────

export type DosinexCv = {
  id: string;
  name: string;
  jobTitle: string;
  jobCompany: string;
  updatedAt: string;
  shared: boolean;
  /** Changed on Dosinex since it was shared. */
  changed: boolean;
};
export type DosinexCvs = { reachable: boolean; page: { slug: string; name: string } | null; cvs: DosinexCv[] };
export const ShareInput = z.object({ ids: z.array(z.string().min(1).max(64)).min(1, "Tick at least one CV").max(11) });
export const PageInput = z.object({
  address: trimmed(1, 200, "Type your page address"),
  aboutMe: z.literal(true, { error: "Tick the box to confirm this page is about you" }),
});
export type Share = {
  id: string;
  kind: "main" | "version" | "page";
  label: string;
  jobTitle: string;
  jobCompany: string;
  itemCount: number;
  createdAt: string;
};
export type ShareResult = { added: number; alreadyKnown: number };

/** What Dosinex sends for one CV: career facts only, never contact or private details. */
export const CvFacts = z.object({
  id: z.string(),
  label: z.string(),
  jobTitle: z.string(),
  jobCompany: z.string(),
  headline: z.string(),
  summary: z.string(),
  skills: z.array(z.string()),
  roles: z.array(
    z.object({
      id: z.string(),
      role: z.string(),
      company: z.string(),
      from: z.string(),
      to: z.string(),
      notes: z.string(),
    }),
  ),
  projects: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      role: z.string(),
      from: z.string(),
      to: z.string(),
      notes: z.string(),
    }),
  ),
  certifications: z.array(z.object({ id: z.string(), title: z.string(), issuer: z.string(), year: z.string() })),
  education: z.array(
    z.object({ id: z.string(), qualification: z.string(), institution: z.string(), from: z.string(), to: z.string() }),
  ),
});
export type CvFacts = z.infer<typeof CvFacts>;
export const CvList = z.object({
  page: z.object({ slug: z.string(), name: z.string() }).nullable(),
  cvs: z.array(
    z.object({ id: z.string(), name: z.string(), jobTitle: z.string(), jobCompany: z.string(), updatedAt: z.string() }),
  ),
});
export type CvList = z.infer<typeof CvList>;

const DOSINEX_HOSTS = /^(?:www\.)?dosinex\.com$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The page name inside a Dosinex address, or null when it is not one. The address itself is never opened. */
export function pageNameFrom(address: string): string | null {
  const text = address.trim().toLowerCase();
  if (SLUG.test(text) && text.length >= 3 && text.length <= 40) return text;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.username || url.password || url.port) return null;
  const sub = /^([a-z0-9-]+)\.dosinex\.com$/.exec(url.hostname)?.[1];
  const name = sub && sub !== "www" ? sub : DOSINEX_HOSTS.test(url.hostname) ? url.pathname.split("/")[1] : undefined;
  return name && SLUG.test(name) && name.length >= 3 && name.length <= 40 ? name : null;
}

// ── Practice ────────────────────────────────────────────────────────────────

export const FOCUS = { mixed: "Mixed", stories: "My stories", technical: "Technical" } as const;
export const PracticeInput = z.object({
  key: z.string().min(8).max(80),
  jobTitle: trimmed(2, 160, "Type the job title"),
  company: z.string().trim().max(160, "At most 160 characters").default(""),
  jobText: z.string().trim().max(20_000, "At most 20,000 characters").default(""),
  count: z.coerce
    .number()
    .int()
    .pipe(z.union([z.literal(3), z.literal(5), z.literal(8)]))
    .default(5),
  focus: z.enum(["mixed", "stories", "technical"]).default("mixed"),
});
export type PracticeInput = z.infer<typeof PracticeInput>;

export const ANSWER_MAX = 12_000;
export const AnswerInput = z.object({
  key: z.string().min(8).max(80),
  text: trimmed(15, ANSWER_MAX, "Say or type a little more, so there is something to work with"),
  seconds: z.coerce.number().int().min(0).max(3600).default(0),
  how: z.enum(["spoken", "typed"]),
  /** Off: the interviewer keeps to the set questions and asks no follow-up. */
  followUp: z.boolean().default(true),
});
export type AnswerInput = z.infer<typeof AnswerInput>;

/** The four parts of a story. */
export const PARTS = ["problem", "did", "result", "after"] as const;
export type Part = (typeof PARTS)[number];
export const PART_LABEL: Record<Part, string> = {
  problem: "What went wrong or was needed",
  did: "What you did yourself",
  result: "The result",
  after: "What you changed or learned",
};

export const Feedback = z.object({
  headline: z.string(),
  covered: z.array(z.enum(PARTS)),
  keep: z.object({ title: z.string(), detail: z.string() }),
  change: z.object({ title: z.string(), detail: z.string() }),
  /** The same answer told better, from their own facts only. Answers from before this was added have none. */
  better: z.string().default(""),
  /** Things in the person's kept memory that would have helped. */
  leftOut: z.array(z.string()),
  /** The strongest words, copied exactly from the answer. */
  strongest: z.array(z.string()),
});
export type Feedback = z.infer<typeof Feedback>;
export type Writer = "ai" | "rules";
/** One line of the reply while feedback is being written: finished pieces first, then the whole practice or a problem. */
export type FeedbackLine = { part: Partial<Feedback> } | { done: Practice } | { problem: Problem };
/** How the browser reaches the online listener. `null` means: listen on this device instead. */
export type ListenPass = { address: string } | null;
/** What the online listener says when it will not listen for us at all, however often it is asked. */
export const NOT_OURS: readonly string[] = ["quota_exceeded", "auth_error", "unaccepted_terms", "invalid_request"];

export type Answer = {
  id: string;
  attempt: number;
  text: string;
  seconds: number;
  how: "spoken" | "typed";
  feedback: Feedback | null;
  feedbackBy: Writer | null;
  saved: boolean;
  createdAt: string;
};
export type Question = {
  id: string;
  text: string;
  followUp: boolean;
  /** The kept item this question is about; null means "Not in your memory or CV". */
  item: { id: string; title: string } | null;
  /** How the person could approach it when their memory has nothing for it. */
  approach: string[];
  /** For a question about a kept item: a few of its words for each part of a good answer, for the cue card. */
  cues: Partial<Record<Part, string>>;
  /** What they could say: their own kept words when it is about an item, a full suggested answer when it is not. */
  say: string;
  answers: Answer[];
};
export type PracticeSummary = {
  id: string;
  jobTitle: string;
  company: string;
  questionCount: number;
  answeredCount: number;
  finished: boolean;
  createdAt: string;
};
export type Practice = PracticeSummary & { jobText: string; writtenBy: Writer; questions: Question[]; hints: string[] };

// ── Cues ────────────────────────────────────────────────────────────────────

export const CueCard = z.object({
  label: trimmed(1, 40, "Add a label"),
  words: trimmed(1, 80, "Add a few words"),
  details: z.array(z.string().trim().min(1).max(140)).max(4),
});
export type CueCard = z.infer<typeof CueCard>;
export const CueInput = z.object({
  title: trimmed(1, 200, "Add a title"),
  cards: z.array(CueCard).min(1, "Keep at least one cue").max(5),
});
export type CueInput = z.infer<typeof CueInput>;
export const CueFrom = z.object({ itemId: z.uuid({ error: "Choose an item" }) });
export const BASIS_LABEL = { memory: "From your memory", none: "Not in your memory or CV" } as const;
export type Cue = {
  id: string;
  title: string;
  question: string;
  basis: keyof typeof BASIS_LABEL;
  cards: CueCard[];
  story: string;
  updatedAt: string;
};

// ── Account and home ────────────────────────────────────────────────────────

export type Me = {
  /** Their own Recall account, so the browser can keep their videos apart from someone else’s. */
  id: string;
  name: string;
  email: string;
  isDemo: boolean;
  ai: boolean;
  /** Speech is turned into words online and questions are read in a natural voice. Otherwise both happen on the device. */
  voice: boolean;
  /** A video can be kept online too. Always false in the demo, which keeps everything on the device. */
  online: boolean;
  plan: PlanNow;
  /** What is switched on right now. The API refuses the rest. */
  features: {
    practice: boolean;
    live: boolean;
    cues: boolean;
    cvs: boolean;
    speaking: boolean;
    recorder: boolean;
    /** Changing what is behind the person in a video. */
    backdrops: boolean;
    /** Sending a picture of the screen during a call. */
    screenshots: boolean;
    /** The desktop app may take part in calls. */
    desktop: boolean;
    /** The desktop app may keep the card out of a shared screen. */
    hiddenCard: boolean;
    connect: boolean;
    /** Choosing a CV for each call. Missing from an API that is one release behind. */
    callCvs?: boolean;
    /** The invitation to get the app. */
    install: boolean;
    /** The walkthrough for someone new. Missing from an API that is one release behind. */
    welcome?: boolean;
  };
  /** The speeds the desktop card offers, and the one a call starts on. Null while the admin hides them. */
  speeds?: { start: "fast" | "balanced" | "deep" } | null;
  /** The fields of work the desktop card offers. */
  fields?: string[];
};
/** What the front page may offer before anyone signs in. */
/** What anyone may know before signing in. */
export type OpenDoor = {
  demo: boolean;
  connect: boolean;
  /** Only the ones on sale. */
  passes: Pass[];
  selling: boolean;
  /** The hours of a 30-day pass can be shared. Missing from an API older than saying so. */
  sharing?: boolean;
  /** Practices without a pass. Missing from an API older than the setting. */
  freePractices?: number;
  /** Video without a pass. Missing from the same older ones. */
  freeVideo?: VideoPlan;
  /** Visitors may be invited to get the app. */
  install: boolean;
  /** Which downloads are offered. Missing from an API older than them. */
  desktop?: boolean;
};
export type SessionStart = { token: string; expiresAt: string };

const Email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "That email is too long")
  .pipe(z.email("Type your email like name@example.com"));
/** The same rule as Dosinex, which keeps the password. */
export const PASSWORD_MIN = 10;
export const PasswordSignIn = z.object({
  email: Email,
  password: z.string().min(1, "Type your password").max(128, "At most 128 characters"),
});
const SignUpCode = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Type the 6 numbers from the email");
export const PasswordSignUp = z.object({
  name: z.string().trim().min(2, "Type your name").max(120, "At most 120 characters"),
  email: Email,
  password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`).max(128, "At most 128 characters"),
  agree: z.literal(true, "Tick the box to agree to the terms and privacy policy"),
  /** From the email, when the email already has a Dosinex account and the password is not that one. */
  code: SignUpCode.optional(),
});
/** The code alone, for the step that asks for it. */
export const ConfirmSignUp = z.object({ code: SignUpCode });
export type PasswordSignUp = z.infer<typeof PasswordSignUp>;
export const ForgotPassword = z.object({ email: Email });
export const NewPassword = z.object({
  password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`).max(128, "At most 128 characters"),
});
export type Home = {
  /** The next call they wrote down. */
  next: PlannedCall | null;
  /** A call they started a short while ago and have not ended. */
  open: { id: string; title: string } | null;
  /** Questions on real calls, and how many were answered from their own work. */
  helped: { questions: number; known: number; seconds: number };
  /** Help they got before, or their own cues, to show what a call looks like. */
  shows: CallHelp[];
  recentCalls: CallSummary[];
  /** Questions they have nothing for yet. */
  gaps: string[];
  practices: number;
  stories: number;
  saved: number;
  toCheck: number;
  /** Average parts covered in each of the last twelve finished practices, oldest first. */
  parts: { practiceId: string; average: number; jobTitle: string; createdAt: string }[];
  /** Kept stories that already have cues. */
  storiesWithCues: number;
  /** Questions answered, and how many of those answers covered each part of the story. The latest try counts. */
  covered: { answers: number } & Record<Part, number>;
  /** When answers were given in the last 45 days, one per hour and practice. The reader's own time zone picks the day. */
  practisedAt: string[];
  recent: { practiceId: string; question: string; covered: number; saved: boolean; createdAt: string }[];
  /** Calls that have ended, and the remarks of the latest one that has some. */
  calls: number;
  lastCall: { id: string; title: string; headline: string; well: string; improve: string; createdAt: string } | null;
  attention: { kind: "check" | "cue" | "again" | "start"; title: string; detail: string; href: string }[];
};
/** Every failure the API answers with: words the person can act on, and the field it belongs to when there is one. */
export type Problem = {
  message: string;
  code: string;
  fields?: Record<string, string>;
};
