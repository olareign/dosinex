import { z } from "zod";
import { SPEED_NAME, SPEEDS, type Speed } from "./call.js";
import type { InstallCount } from "./install.js";
import { saySpace, VIDEO_LONGEST_MINUTES, type VideoPlan } from "./video.js";
import {
  FREE_PRACTICES,
  SCREENSHOT_MINUTES,
  FREE_VIDEO,
  type PassDays,
  type PassTier,
  PASS_DAYS,
  PASS_SHIPPED,
  PAYMENT_STATUS,
  type PassPayment,
} from "./pass.js";

/*
 * The one description of what passes between the Dosinex admin dashboard and Recall's API. Admins see names, status
 * and counts. Nothing a person wrote, said or saved is in here, so it cannot reach the dashboard.
 */

export const LIMIT_KEYS = ["sort", "practice", "answer", "cue", "call"] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];
export const LIMIT_LABEL: Record<LimitKey, string> = {
  sort: "Memory sorting",
  practice: "Practices",
  answer: "Answers with feedback",
  cue: "Cue cards",
  call: "Live calls",
};

export const RECALL_FEATURES = [
  "claude",
  "practice",
  "live",
  "cues",
  "cvs",
  "speaking",
  "recorder",
  "backdrops",
  "screenshots",
  "online",
  "desktop",
  "hiddenCard",
  "connect",
  "demo",
  "emails",
  "install",
  "welcome",
  "callCvs",
  "passes",
  "sharing",
  "shareEmails",
] as const;
export type RecallFeature = (typeof RECALL_FEATURES)[number];
/** `on` and `off` say what people get either way. `needs` is a feature that has to be on for this one to do anything. */
export const RECALL_FEATURE_LABEL: Record<
  RecallFeature,
  { label: string; on: string; off: string; needs?: RecallFeature }
> = {
  claude: {
    label: "Claude",
    on: "Writes answers, questions and feedback",
    off: "Recall uses its own simple questions and feedback",
  },
  practice: {
    label: "Practice",
    on: "Mock interviews with questions and feedback",
    off: "People can read old practices but not start one",
  },
  live: {
    label: "Live calls",
    on: "Hear a call and get answers during it",
    off: "People can read old remarks but not start a call",
  },
  cues: {
    label: "Cue cards",
    on: "Turn a story into a few words to remember",
    off: "Saved cards stay, and no new ones are made",
  },
  cvs: {
    label: "CVs from Dosinex",
    on: "Bring in a CV made in Dosinex",
    off: "CVs already shared stay, and no new ones come in",
  },
  speaking: {
    label: "Speaking answers aloud",
    on: "Say an answer instead of typing it",
    off: "People type their answers",
    needs: "practice",
  },
  recorder: {
    label: "Video recorder",
    on: "Record a video with a script to follow",
    off: "People can open saved videos but not record one",
  },
  backdrops: {
    label: "Video backgrounds",
    on: "Change what is behind the person",
    off: "People record with their own room behind them",
    needs: "recorder",
  },
  screenshots: {
    label: "Screenshots on a call",
    on: "Send a picture of the screen and get the answer",
    off: "People type a question that is on the screen",
    needs: "live",
  },
  online: {
    label: "Keeping videos online",
    on: "Keep a copy that opens on any device",
    off: "Online copies stay and can be opened, and no new ones are kept",
  },
  callCvs: {
    label: "A CV for each call",
    on: "Upload CVs and choose which one the answers follow",
    off: "Nobody can choose one. CVs already uploaded can still be deleted",
    needs: "live",
  },
  desktop: {
    label: "Desktop app",
    on: "Hears a call in any app and shows a card above it",
    off: "It cannot be downloaded or updated. The app still opens Recall, but shows no card",
  },
  hiddenCard: {
    label: "Hidden cue card",
    on: "The desktop app can keep the card out of a shared screen after consent is confirmed",
    off: "Everybody sees the card when the whole screen is shared",
    needs: "desktop",
  },
  connect: {
    label: "Direct connection to AI apps",
    on: "Claude and others can send career history here",
    off: "People copy the prompt, and connected apps stop working",
  },
  demo: { label: "Public demo", on: "Anyone can look around without signing up", off: "The demo button is hidden" },
  emails: {
    label: "Emails to people",
    on: "A welcome, receipts and pass reminders",
    off: "Nobody gets a welcome, a receipt or a reminder that a pass is ending",
  },
  install: {
    label: "Invitation to get the app",
    on: "Suggests the desktop app on computers and the home screen on phones",
    off: "Nobody is invited. “Get the app” stays in the menu",
  },
  welcome: {
    label: "Walkthrough for new people",
    on: "Someone new is shown around once, and anyone can ask to see it again",
    off: "Nobody is shown around",
  },
  passes: {
    label: "Selling passes",
    on: "People buy a pass for real calls",
    off: "Nobody can buy, and nobody needs a pass",
  },
  sharing: {
    label: "Sharing a 30-day pass",
    on: "An owner gives hours to up to 3 people by link",
    off: "Nobody can share more. What is shared goes on",
    needs: "passes",
  },
  shareEmails: {
    label: "Sharing by email",
    on: "An owner can also send the link by email",
    off: "Owners copy the link and send it themselves",
    needs: "sharing",
  },
};
/** How the switches are sorted in the dashboard. Every feature is in exactly one group. */
export const RECALL_FEATURE_GROUPS: { title: string; about: string; features: RecallFeature[] }[] = [
  {
    title: "Live calls",
    about: "Help while an interview is going on.",
    features: ["live", "callCvs", "screenshots", "desktop", "hiddenCard"],
  },
  { title: "Practice", about: "Getting ready before an interview.", features: ["practice", "speaking"] },
  { title: "Video", about: "Recording a video of yourself.", features: ["recorder", "backdrops", "online"] },
  {
    title: "Memory and cues",
    about: "What Recall knows, and the cards made from it.",
    features: ["cues", "cvs"],
  },
  { title: "AI", about: "What writes the answers, and the AI apps people use.", features: ["claude", "connect"] },
  {
    title: "Visitors and payments",
    about: "Joining, paying and hearing from Recall.",
    features: ["demo", "install", "welcome", "emails", "passes", "sharing", "shareEmails"],
  },
];
/** Switched on, and so is whatever it needs. */
export const featureWorks = (on: Record<RecallFeature, boolean>, name: RecallFeature): boolean => {
  const { needs } = RECALL_FEATURE_LABEL[name];
  return on[name] && (!needs || featureWorks(on, needs));
};

const whole = (min: number, max: number) => {
  const say = `Use a whole number from ${min.toLocaleString("en")} to ${max.toLocaleString("en")}`;
  return z.number({ error: say }).int(say).min(min, say).max(max, say);
};
/** With defaults, so settings and dashboards from before these existed still work. */
const video = (d: VideoPlan) => ({
  videoMinutes: whole(1, VIDEO_LONGEST_MINUTES).default(d.videoMinutes),
  videoDownloads: whole(0, 1000).default(d.videoDownloads),
  videoSpaceMb: whole(50, 20_000).default(d.videoSpaceMb),
});
const pass = <D extends PassDays>(days: D) =>
  z.object({
    days: z.literal(days),
    // With defaults, so settings saved before these existed still work.
    onSale: z.boolean().default(PASS_SHIPPED[days].onSale),
    liveHours: whole(1, 500).default(PASS_SHIPPED[days].liveHours),
    practices: whole(1, 500).default(PASS_SHIPPED[days].practices),
    freeScreenshots: whole(0, 10_000).default(PASS_SHIPPED[days].freeScreenshots),
    ...video(PASS_SHIPPED[days]),
    usdCents: z
      .number({ error: "Use an amount from $1 to $1,000" })
      .int()
      .min(100, "Use an amount from $1 to $1,000")
      .max(100_000, "Use an amount from $1 to $1,000"),
    ngnKobo: z
      .number({ error: "Use an amount from ₦100 to ₦1,000,000" })
      .int()
      .min(10_000, "Use an amount from ₦100 to ₦1,000,000")
      .max(100_000_000, "Use an amount from ₦100 to ₦1,000,000"),
  });

const PASS = [pass(1), pass(7), pass(30)] as const;
/** Settings saved while there was a 90-day pass still hold it. It is left out, so they go on working. */
const Passes = z.preprocess(
  (all) => (Array.isArray(all) ? all.filter((p) => (p as { days?: unknown } | null)?.days !== 90) : all),
  z
    .tuple(PASS)
    .refine((all) => all.some((p) => p.onSale), "Keep at least one pass on sale, or switch off Selling passes"),
);
const ONE_PASS = z.discriminatedUnion("days", PASS);
export type Pass = z.infer<typeof ONE_PASS>;
/** The passes people can buy. Fills in what an older API leaves out. */
export function passesOnSale(passes: readonly unknown[]): Pass[] {
  return passes.flatMap((p) => ONE_PASS.safeParse(p).data ?? []).filter((p) => p.onSale);
}

/** What each AI costs, in dollars for a million tokens: read, read again from its memory, and written. */
export const AI_PRICE = {
  "claude-sonnet-5": { input: 2, again: 0.1, output: 10 },
  "claude-opus-5-5": { input: 4, again: 0.2, output: 20 },
  "claude-opus-5-6": { input: 4, again: 0.2, output: 20 },
  // Its price for prompts up to 100,000 tokens. Nothing Recall sends is longer.
  "claude-haiku-5-5": { input: 0.1, again: 0.01, output: 0.5 },
} as const;
/** `fast`: the same AI writing faster, at twice the price. */
export type AnswerModel = { model: string; fast?: boolean };
export const ANSWER_CHOICES = ["mixed", "balanced", "expert", "fast", "light"] as const;
export type AnswerChoice = (typeof ANSWER_CHOICES)[number];
/** Who writes the answers on a live call, and what an admin should know before choosing. Only admins ever see this. */
export const ANSWER_CHOICE: Record<
  AnswerChoice,
  {
    label: string;
    about: string;
    /** How long until the first words, measured with `MEASURE_AI` on 28 December 2026. */
    start: string;
    /** What the person on the call will notice. */
    reply: string;
    good: string;
    watch: string;
    questions: AnswerModel;
    screens: AnswerModel;
  }
> = {
  mixed: {
    label: "Automatic (recommended)",
    about: "Sonnet 5.6 answers what is said. Opus 5.6 takes over by itself for screenshots and code.",
    start: "Starts in about 1.5 seconds",
    reply:
      "Most spoken questions start within 1 to 3 seconds. Screenshots and code take longer and are thought through more.",
    good: "Interviews that mix talking with technical exercises. This suits most people.",
    watch: "A hard technical question that is only spoken is still answered by Sonnet 5.6.",
    questions: { model: "claude-sonnet-5-6" },
    screens: { model: "claude-opus-5-6" },
  },
  balanced: {
    label: "Balanced",
    about: "Sonnet 5.6 for everything. Good answers at a low cost.",
    start: "Starts in about 1.5 seconds",
    reply: "The same quick answers as Automatic when someone speaks. Screenshots are answered by Sonnet 5.6 too.",
    good: "Meetings, and interviews with little or no code.",
    watch: "More likely than Opus 5.6 to slip on a hard coding exercise.",
    questions: { model: "claude-sonnet-5-6" },
    screens: { model: "claude-sonnet-5-6" },
  },
  expert: {
    label: "Expert",
    about: "Opus 5.6 for everything, also for what is said.",
    start: "Starts in about 1.4 seconds",
    reply:
      "The most careful answers. They start about as soon as Automatic, and the last line can arrive a little later.",
    good: "Senior technical interviews, where the best answer is worth the price.",
    watch: "Costs almost twice as much an hour as Automatic.",
    questions: { model: "claude-opus-5-6" },
    screens: { model: "claude-opus-5-6" },
  },
  fast: {
    label: "Expert, fast writing",
    about: "Opus 5.5 in its fast mode. Strong answers that finish sooner. The dearest choice.",
    start: "Not open on this account yet",
    reply: "Until fast mode is open on your AI account, Sonnet 5.6 answers instead, a moment later.",
    good: "Technical interviews, when the cost matters less.",
    watch:
      "The AI service refuses it for now. Ask Anthropic to open fast mode first. It costs twice as much as Expert.",
    questions: { model: "claude-opus-5-5", fast: true },
    screens: { model: "claude-opus-5-5", fast: true },
  },
  light: {
    label: "Light",
    about: "Haiku 5.5 for everything. The quickest and cheapest, with simpler answers.",
    start: "Starts in about 0.8 seconds",
    reply: "Answers come soonest, and are plainer and less exact.",
    good: "Everyday meetings, and keeping costs down.",
    watch: "In our test it made up details of past work. Not for interviews.",
    questions: { model: "claude-haiku-5-5" },
    screens: { model: "claude-haiku-5-5" },
  },
};
const MODEL_NAME: Record<string, string> = {
  "claude-sonnet-5-6": "Sonnet 5.6",
  "claude-sonnet-5-5": "Sonnet 5.5",
  "claude-opus-5-6": "Opus 5.6",
  "claude-opus-5-5": "Opus 5.5",
  "claude-haiku-5-5": "Haiku 5.5",
};
export const modelName = ({ model, fast }: AnswerModel) => `${MODEL_NAME[model] ?? model}${fast ? ", fast" : ""}`;

/** An admin asks a choice one question, to see what people on calls would get. */
export const TryAnswerInput = z.object({
  choice: z.enum(ANSWER_CHOICES),
  question: z.string().trim().min(8, "Type a whole question.").max(300, "Keep it under 300 letters."),
});
export type TryAnswerInput = z.infer<typeof TryAnswerInput>;
/** `firstMs`: until the first sentence could be read. `costMicros`: millionths of a dollar. */
export type TriedAnswer = { say: string; model: string; firstMs: number; allMs: number; costMicros: number };

export { SPEED_NAME, SPEEDS, type Speed };
/** What the card says under each name. Plain words about the wait and the care, nothing about the technology. */
export const SPEED_ABOUT: Record<Speed, string> = {
  fast: "Shortest wait. Good for quick, spoken questions.",
  balanced: "Thinks a little longer before it answers.",
  deep: "Thinks longest, for hard technical questions.",
};
/**
 * How hard the AI thinks before it answers, lowest first. The AI itself stays the admin's one choice: a speed only
 * changes how long it thinks, so every speed costs about the same per hour of a pass.
 */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];
export const EFFORT_NAME: Record<Effort, string> = {
  low: "Low, as calls have always run",
  medium: "Medium",
  high: "High",
  xhigh: "Very high",
  max: "Highest",
};
/** The most an answer may write, thinking included, when an admin sets a cap. */
export const SPEED_CAP = { least: 1000, most: 8000 } as const;
const OneSpeed = z.object({
  effort: z.enum(EFFORTS),
  /** Null: the usual limit, 4,000 for what is said and 8,000 for screenshots and code. */
  cap: z
    .number({
      error: `Use a number from ${SPEED_CAP.least.toLocaleString("en")} to ${SPEED_CAP.most.toLocaleString("en")}`,
    })
    .int()
    .min(
      SPEED_CAP.least,
      `Use a number from ${SPEED_CAP.least.toLocaleString("en")} to ${SPEED_CAP.most.toLocaleString("en")}`,
    )
    .max(
      SPEED_CAP.most,
      `Use a number from ${SPEED_CAP.least.toLocaleString("en")} to ${SPEED_CAP.most.toLocaleString("en")}`,
    )
    .nullable(),
});
export type OneSpeed = z.infer<typeof OneSpeed>;
const rank = (e: Effort) => EFFORTS.indexOf(e);
/** Whether the card offers speeds, where a call starts, and how hard each speed thinks. */
export const SpeedSettings = z
  .object({ shown: z.boolean(), start: z.enum(SPEEDS), fast: OneSpeed, balanced: OneSpeed, deep: OneSpeed })
  // Each name must mean what it says: Balanced thinks more than Fast, and Deep more than Balanced.
  .refine((s) => rank(s.fast.effort) < rank(s.balanced.effort) && rank(s.balanced.effort) < rank(s.deep.effort), {
    path: ["deep"],
    message: "Give each speed more thinking than the one before it: Fast, then Balanced, then Deep.",
  });
export type SpeedSettings = z.infer<typeof SpeedSettings>;
export const DEFAULT_SPEEDS: SpeedSettings = {
  shown: true,
  // Fast is how every call ran before speeds, so a call starts the same as before.
  start: "fast",
  fast: { effort: "low", cap: null },
  balanced: { effort: "medium", cap: null },
  deep: { effort: "high", cap: null },
};
/** The fields of work offered on the desktop card. People can still type their own. */
export const DEFAULT_FIELDS = [
  "General",
  "AI engineer",
  "Frontend",
  "Backend engineer",
  "Full-stack",
  "Cloud and DevOps",
  "Data and ML",
  "Mobile",
  "Product and design",
];
export const FIELDS_MOST = 30;
export const FieldList = z
  .array(z.string().trim().min(2, "Give each field at least two letters").max(40, "Keep each field under 40 letters"))
  .min(1, "Keep at least one field")
  .max(FIELDS_MOST, `Keep it to ${FIELDS_MOST} fields`)
  .refine((all) => new Set(all.map((f) => f.toLowerCase())).size === all.length, "Each field can be listed once");
/** How hard this answer thinks: the speed picked on the card while speeds are shown, else as calls always ran. */
export function speedFor(settings: Pick<RecallSettings, "speeds">, speed: Speed | undefined): OneSpeed {
  return settings.speeds.shown && speed ? settings.speeds[speed] : DEFAULT_SPEEDS.fast;
}

/** What one AI costs. Null for one that is not listed. */
export const priceOf = (model: string) =>
  Object.entries(AI_PRICE).find(([name]) => model.startsWith(name))?.[1] ?? null;
/** About fifty answers in an hour of talking, one in eleven of them a screenshot. */
const ANSWERS_AN_HOUR = 50;
const SCREENS = 0.09;
/** About what one answer costs, in cents. */
export function answerCents({ model, fast }: AnswerModel): number {
  const p = priceOf(model)!;
  // A usual answer: 3,000 tokens it already knows, 900 new ones, and 450 written.
  return ((3000 * p.again + 900 * p.input + 450 * p.output) * (fast ? 2 : 1)) / 10_000;
}
/** About what an hour of live answers costs, in cents. Listening is paid for apart from this. */
export function answerCentsAnHour(choice: AnswerChoice): number {
  const { questions, screens } = ANSWER_CHOICE[choice];
  return ANSWERS_AN_HOUR * (answerCents(questions) * (1 - SCREENS) + answerCents(screens) * SCREENS);
}

export const RecallSettings = z.object({
  passes: Passes,
  /** Only for adding up totals in the dashboard. */
  nairaPerDollar: whole(100, 100_000),
  limits: z.object({
    sort: whole(1, 1000),
    practice: whole(1, 1000),
    answer: whole(1, 1000),
    cue: whole(1, 1000),
    // With a default, so a dashboard from before live calls can still save.
    call: whole(1, 1000).default(8),
  }),
  features: z.object({
    claude: z.boolean(),
    practice: z.boolean(),
    live: z.boolean().default(true),
    cues: z.boolean(),
    cvs: z.boolean(),
    speaking: z.boolean(),
    recorder: z.boolean().default(true),
    /** On when missing, so an older dashboard that does not know it can still save. */
    backdrops: z.boolean().default(true),
    screenshots: z.boolean().default(true),
    online: z.boolean().default(true),
    /** Off until the owner opens it. The default lets an older dashboard save without knowing about it. */
    desktop: z.boolean().default(false),
    /** On when missing, so an older dashboard that does not know it can still save. */
    hiddenCard: z.boolean().default(true),
    /** Off when missing, so an older dashboard that does not know it can still save. */
    connect: z.boolean().default(false),
    demo: z.boolean(),
    /** On when missing, so an older dashboard that does not know it can still save. */
    emails: z.boolean().default(true),
    install: z.boolean().default(true),
    /** On when missing, so an older dashboard that does not know it can still save. */
    welcome: z.boolean().default(true),
    callCvs: z.boolean().default(true),
    // Off until a test payment has passed.
    passes: z.boolean().default(false),
    // On when missing, so an older dashboard that does not know them can still save.
    sharing: z.boolean().default(true),
    shareEmails: z.boolean().default(true),
  }),
  /** Practices everyone gets without a pass. */
  freePractices: z.number({ error: "Use a whole number from 0 to 50" }).int().min(0).max(50).default(FREE_PRACTICES),
  /** Live time each screenshot takes once the free ones in a pass are used. */
  screenshotMinutes: whole(0, 60).default(SCREENSHOT_MINUTES),
  /** Video for people without a pass. */
  freeVideo: z.object(video(FREE_VIDEO)).default(FREE_VIDEO),
  /** How many videos one person may keep online at a time, however small they are. */
  onlineVideos: whole(1, 200).default(20),
  /** Who writes the answers on live calls. With a default, so an older dashboard can still save. */
  answers: z.enum(ANSWER_CHOICES).default("mixed"),
  /** The speeds on the desktop card. With a default, so an older dashboard can still save. */
  speeds: SpeedSettings.default(DEFAULT_SPEEDS),
  /** The fields of work on the desktop card, in the order shown. */
  fields: FieldList.default(DEFAULT_FIELDS),
  /** What Claude may cost in a month, for everyone together. */
  monthlyCapCents: z
    .number({ error: "Use an amount from $1 to $10,000" })
    .int()
    .min(100, "Use an amount from $1 to $10,000")
    .max(1_000_000, "Use an amount from $1 to $10,000"),
});
export type RecallSettings = z.infer<typeof RecallSettings>;

export const DEFAULT_RECALL_SETTINGS: RecallSettings = {
  passes: [
    { days: 1, ...PASS_SHIPPED[1], usdCents: 400, ngnKobo: 500_000 },
    { days: 7, ...PASS_SHIPPED[7], usdCents: 1000, ngnKobo: 1_500_000 },
    { days: 30, ...PASS_SHIPPED[30], usdCents: 3500, ngnKobo: 5_500_000 },
  ],
  nairaPerDollar: 1150,
  limits: { sort: 20, practice: 15, answer: 120, cue: 60, call: 8 },
  features: {
    claude: true,
    practice: true,
    live: true,
    cues: true,
    cvs: true,
    speaking: true,
    recorder: true,
    backdrops: true,
    screenshots: true,
    online: true,
    desktop: false,
    hiddenCard: true,
    connect: false,
    demo: true,
    emails: true,
    install: true,
    welcome: true,
    callCvs: true,
    passes: false,
    sharing: true,
    shareEmails: true,
  },
  freePractices: FREE_PRACTICES,
  screenshotMinutes: SCREENSHOT_MINUTES,
  freeVideo: FREE_VIDEO,
  onlineVideos: 20,
  answers: "mixed",
  speeds: DEFAULT_SPEEDS,
  fields: DEFAULT_FIELDS,
  monthlyCapCents: 2000,
};

const money = (n: number) => (n / 100).toLocaleString("en", { minimumFractionDigits: n % 100 ? 2 : 0 });
/** Each change in one plain line, for the confirmation and for admin history. */
export function describeRecallChanges(a: RecallSettings, b: RecallSettings): string[] {
  const out: string[] = [];
  const add = (label: string, from: string, to: string) => from !== to && out.push(`${label}: ${from} to ${to}`);
  const addVideo = (name: string, was: VideoPlan, now: VideoPlan) => {
    add(`${name}, longest video`, `${was.videoMinutes} min`, `${now.videoMinutes} min`);
    add(`${name}, videos to download`, String(was.videoDownloads), String(now.videoDownloads));
    add(`${name}, online space`, saySpace(was.videoSpaceMb), saySpace(now.videoSpaceMb));
  };
  b.passes.forEach((p, i) => {
    const was = a.passes[i]!;
    const name = `${p.days}-day pass`;
    add(name, `$${money(was.usdCents)}`, `$${money(p.usdCents)}`);
    add(name, `₦${money(was.ngnKobo)}`, `₦${money(p.ngnKobo)}`);
    add(`${name}, live hours`, String(was.liveHours), String(p.liveHours));
    add(`${name}, practices`, String(was.practices), String(p.practices));
    add(`${name}, free screenshots`, String(was.freeScreenshots), String(p.freeScreenshots));
    addVideo(name, was, p);
    add(name, was.onSale ? "on sale" : "not on sale", p.onSale ? "on sale" : "not on sale");
  });
  add("Naira to one dollar", a.nairaPerDollar.toLocaleString("en"), b.nairaPerDollar.toLocaleString("en"));
  for (const k of LIMIT_KEYS) add(`${LIMIT_LABEL[k]} a day`, String(a.limits[k]), String(b.limits[k]));
  add("Minutes for an extra screenshot", String(a.screenshotMinutes), String(b.screenshotMinutes));
  add("Free practices", String(a.freePractices), String(b.freePractices));
  addVideo("Without a pass", a.freeVideo, b.freeVideo);
  add("Online videos for each person", String(a.onlineVideos), String(b.onlineVideos));
  for (const f of RECALL_FEATURES)
    add(RECALL_FEATURE_LABEL[f].label, a.features[f] ? "on" : "off", b.features[f] ? "on" : "off");
  add("AI for live answers", ANSWER_CHOICE[a.answers].label, ANSWER_CHOICE[b.answers].label);
  add("Speeds on the card", a.speeds.shown ? "Shown" : "Hidden", b.speeds.shown ? "Shown" : "Hidden");
  add("Speed a call starts on", SPEED_NAME[a.speeds.start], SPEED_NAME[b.speeds.start]);
  const capOf = (c: number | null) =>
    c === null ? "usual limit" : `${c.toLocaleString("en")} words of thinking and answer`;
  for (const speed of SPEEDS) {
    add(`${SPEED_NAME[speed]} thinking`, EFFORT_NAME[a.speeds[speed].effort], EFFORT_NAME[b.speeds[speed].effort]);
    add(`${SPEED_NAME[speed]} limit`, capOf(a.speeds[speed].cap), capOf(b.speeds[speed].cap));
  }
  const added = b.fields.filter((f) => !a.fields.includes(f));
  const gone = a.fields.filter((f) => !b.fields.includes(f));
  if (added.length) out.push(`Fields of work added: ${added.join(", ")}`);
  if (gone.length) out.push(`Fields of work removed: ${gone.join(", ")}`);
  if (!added.length && !gone.length && a.fields.join("|") !== b.fields.join("|"))
    out.push("Fields of work put in a new order");
  add("Monthly Claude limit", `$${money(a.monthlyCapCents)}`, `$${money(b.monthlyCapCents)}`);
  return out;
}
export const SaveSettingsInput = z.object({ settings: RecallSettings, version: z.number().int().min(0) });
export type SavedSettings = { settings: RecallSettings; version: number };

export const PERSON_STATUS = ["free", "member", "removed"] as const;
export type PersonStatus = (typeof PERSON_STATUS)[number];
/** People by the pass they have now. */
export const PASS_FILTER = ["bronze", "silver", "gold", "given"] as const;
export const PeopleQuery = z.object({
  search: z.string().trim().max(100).default("").catch(""),
  status: z.enum(PERSON_STATUS).optional().catch(undefined),
  pass: z.enum(PASS_FILTER).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10).catch(10),
});
export const PersonId = z.uuid();
export const InviteInput = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "That email is too long.")
    .pipe(z.email("Enter a full email address, such as you@company.com.")),
});
/** free: everything without a pass. removed: shut out, with what they saved kept. */
export const AccessInput = z.object({ to: z.enum(["free", "removed"]) });
export type AccessTo = z.infer<typeof AccessInput>["to"];

export type RecallPerson = {
  id: string;
  email: string;
  name: string;
  status: PersonStatus;
  lastSeenAt: string | null;
  practicesThisWeek: number;
  /** The pass they have now. Both are missing from an older API. */
  tier?: PassTier | null;
  given?: boolean;
};
/** A pass that runs now, bought or given. */
export type RunningPass = {
  id: string;
  days: PassDays;
  given: boolean;
  note: string;
  startedAt: string;
  endsAt: string;
  liveSeconds: number;
  /** By them and by the people they share with. */
  usedSeconds: number;
  practices: number;
  practicesUsed: number;
  /** Free screenshots, by everyone on the pass. Null or missing: not counted on this pass. */
  screenshots?: number | null;
  screenshotsUsed?: number;
};
/** A pass from an admin: the colour and video of a real one, with its own length, hours and practices. */
export const GivePassInput = z.object({
  /** One for each time the box is opened, so pressing twice gives one pass. */
  key: z.string().min(8).max(80),
  days: z.union([z.literal(1), z.literal(7), z.literal(30)], "Choose Bronze, Silver or Gold"),
  lasts: whole(1, 365),
  liveHours: whole(1, 500),
  practices: whole(0, 500),
  note: z.string().trim().max(200, "Use 200 characters or fewer").default(""),
});
export type GivePassInput = z.infer<typeof GivePassInput>;
export type RecallPersonDetail = RecallPerson & {
  addedAt: string;
  /** False until they first open Recall. */
  joined: boolean;
  memoryItems: number;
  /** CVs they uploaded. Missing from an API older than keeping them. */
  savedCvs?: number;
  cueCards: number;
  /** Videos they keep online. Admins see how many and how big, never the videos or their names. */
  onlineVideos: { count: number; bytes: number };
  /** Different videos downloaded so far. Missing from an older API. */
  videoDownloads?: number;
  usedToday: Record<LimitKey, number>;
  limits: Record<LimitKey, number>;
  /** Millionths of a dollar. */
  costThisMonth: number;
  /** When their pass ends, if they have one now. */
  passEndsAt: string | null;
  /** The one that ends first at the front. Missing from an older API. */
  passes?: RunningPass[];
  /** Something they pasted or uploaded could not be sorted. */
  sortingFailed: boolean;
};

export const RANGES = [7, 30, 84] as const;
export type Range = (typeof RANGES)[number];
export const RangeQuery = z.object({
  days: z.coerce
    .number()
    .pipe(z.union([z.literal(7), z.literal(30), z.literal(84)]))
    .default(30)
    .catch(30),
});
export const AI_TASKS = ["feedback", "questions", "help", "remarks", "cues", "sort"] as const;
export type AiTask = (typeof AI_TASKS)[number];
export const AI_TASK_LABEL: Record<AiTask, string> = {
  feedback: "Feedback on answers",
  questions: "Practice questions",
  help: "Help during calls",
  remarks: "Remarks after calls",
  cues: "Cue cards",
  sort: "Sorting memory",
};
/** All money is in millionths of a dollar. Days are UTC, oldest first, and the last one is `today`. */
export type RecallSummary = {
  days: Range;
  today: string;
  people: Record<PersonStatus, number>;
  activePeople: number;
  answers: { byDay: number[]; before: number };
  practices: { total: number; before: number };
  cost: { byDay: number[]; before: number; byTask: Record<AiTask, number> };
  month: { cost: number; cap: number };
  highestCost: { id: string; name: string; email: string; practicesThisWeek: number; cost: number }[];
  sortingFailed: { id: string; name: string; email: string }[];
  claude: { state: "on" | "off" | "limit" | "no_key"; lastAt: string | null };
  cvs: { on: boolean; lastAt: string | null };
  /** Everyone's online videos together. `ready` is false until storage is connected. */
  storage: { ready: boolean; videos: number; bytes: number };
  /** Emails that did not go out and wait for someone to look. */
  failedEmails: number;
  /** Online listening turned people away in the last day. Missing from an API older than this. */
  listening?: ListeningTrouble | null;
  /** Devices with the app. Missing from an API older than the count. */
  installs?: InstallCount;
};
/** The numbers in the dashboard's menu. */
export type RecallCounts = {
  failedEmails: number;
  /** Online listening turned people away in the last day. Missing from an API older than this. */
  listening?: ListeningTrouble | null;
};
/** `why` is the listening service's own word for it, such as "quota_exceeded". */
export type ListeningTrouble = { why: string; people: number; lastAt: string };

// ── Passes sold ─────────────────────────────────────────────────────────────
/** Money is in kobo. Days are UTC, oldest first, and the last one is `today`. */
export type RecallIncome = {
  days: Range;
  today: string;
  byDay: number[];
  before: number;
  buyers: number;
  /** People with a pass that has not run out. */
  activePasses: number;
  byPass: Record<PassDays, { sold: number; kobo: number }>;
  selling: boolean;
};
export const PaymentsQuery = z.object({
  search: z.string().trim().max(100).default("").catch(""),
  status: z.enum(PAYMENT_STATUS).optional().catch(undefined),
  days: z.coerce
    .number()
    .refine((n) => (PASS_DAYS as readonly number[]).includes(n))
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10).catch(10),
});
/** `person` is null once the account is closed. */
export type RecallPayment = PassPayment & { person: { id: string; name: string; email: string } | null };
/** A payment the Owners have not heard of yet. */
export type PassSold = { reference: string; payer: string; days: PassDays; amountKobo: number; paidAt: string };

// ── Emails to people ────────────────────────────────────────────────────────
export const EMAIL_KINDS = ["welcome", "receipt", "ending", "shared"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];
export const EMAIL_KIND_LABEL: Record<EmailKind, string> = {
  welcome: "Welcome",
  receipt: "Receipt",
  ending: "Pass ending soon",
  shared: "Shared hours invite",
};
export const EMAIL_STATES = ["waiting", "sent", "failed"] as const;
export type EmailState = (typeof EMAIL_STATES)[number];
/** refused: the email service said no. off: email is switched off. unsure: no answer, so it may have arrived. */
export type EmailWhy = "refused" | "off" | "unsure";
export const EmailsQuery = z.object({
  search: z.string().trim().max(100).default("").catch(""),
  state: z.enum(EMAIL_STATES).optional().catch(undefined),
  kind: z.enum(EMAIL_KINDS).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10).catch(10),
});
export type RecallEmail = {
  id: string;
  kind: EmailKind;
  state: EmailState;
  why: EmailWhy | null;
  createdAt: string;
  /** When it went out, or when we stopped trying. */
  doneAt: string | null;
  /** For an invite: the address the person sent it to. */
  to?: string;
  person: { id: string; name: string; email: string };
};
