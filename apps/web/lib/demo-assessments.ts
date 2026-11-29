import "server-only";
import { TEMPLATES, templateById } from "@/content/assessment-templates";
import type { AnswerValue, ItemInput } from "@/content/assessments";
import { finishAttempt } from "./hiring";
import { seedTaskAssessments } from "./demo-tasks";
import { hiring } from "./store";

/*
 * The demo's assessment library: one assessment from every curated template, plus one that uses every question type,
 * so each kind of assessment can be built, sent, taken and marked from the screens. Everything goes through the real
 * stores and the real scoring (`finishAttempt`), like the rest of the demo.
 *
 * Who is where, so every state shows:
 * - Tolu (the demo professional) has an open invitation to each one, to take them from the professional side.
 * - Ngozi submitted the accounting check (choices marked automatically, written answers waiting for the recruiter).
 * - Chidi is part-way through the site engineering check.
 * - Zainab accepted the question-types tour but has not started; Musa declined the accounting check.
 * - "Role check" stays a draft, to try building and scheduling.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Every question type the builder offers, one each, in a short tour. */
export const QUESTION_TYPES_TOUR: ItemInput[] = [
  {
    section: "Choose",
    kind: "single",
    prompt: "A customer pays twice by mistake. What do you do first?",
    options: ["Ignore it", "Confirm both payments and refund the second", "Ask them to pay again", "Close the account"],
    answerKey: { options: [1] },
    guide: [],
    points: 2,
  },
  {
    section: "Choose",
    kind: "multi",
    prompt: "Which of these belong in a project status update? Pick all that apply.",
    options: ["What changed since last time", "Risks and blockers", "Your salary", "What happens next"],
    answerKey: { options: [0, 1, 3] },
    guide: [],
    points: 3,
  },
  {
    section: "Choose",
    kind: "truefalse",
    prompt: "A backup that has never been restored can be trusted.",
    options: [],
    answerKey: { truth: false },
    guide: [],
    points: 1,
  },
  {
    section: "Fill in",
    kind: "gap",
    prompt: "The capital of Nigeria is ____.",
    options: [],
    answerKey: { accept: ["Abuja"] },
    guide: [],
    points: 1,
  },
  {
    section: "Fill in",
    kind: "number",
    prompt: "An invoice is ₦40,000 plus 7.5% VAT. What is the total in naira?",
    options: [],
    answerKey: { value: 43000, tolerance: 0 },
    guide: [],
    points: 2,
  },
  {
    section: "Write",
    kind: "short",
    prompt: "In one sentence, what does 'done' mean for a task you hand over?",
    options: [],
    answerKey: null,
    guide: [],
    points: 2,
  },
  {
    section: "Write",
    kind: "long",
    prompt: "Describe a mistake you made at work, what you did about it, and what changed afterwards.",
    options: [],
    answerKey: null,
    guide: [
      { text: "Owns the mistake plainly", points: 3 },
      { text: "Says what they did to fix it", points: 4 },
      { text: "Shows what changed afterwards", points: 3 },
    ],
    points: 10,
  },
  {
    section: "Tasks",
    kind: "file",
    prompt: "Upload a one-page plan for your first week in this role (PDF, Word or an image).",
    options: [],
    answerKey: null,
    guide: [
      { text: "Clear priorities", points: 5 },
      { text: "Realistic for one week", points: 5 },
    ],
    points: 10,
  },
  {
    section: "Tasks",
    kind: "review",
    prompt: "Read the short brief below and list the three biggest problems with it, most important first.",
    options: [],
    answerKey: null,
    guide: [
      { text: "Finds the missing deadline and owner", points: 5 },
      { text: "Orders the problems by impact", points: 5 },
    ],
    points: 10,
  },
  {
    section: "Tasks",
    kind: "code",
    prompt: "Write add(a, b) that returns the sum of two numbers. Run the tests before you move on.",
    options: [],
    answerKey: null,
    guide: [],
    points: 5,
    config: {
      fn: "add",
      langs: ["javascript", "typescript", "python"],
      starter: {},
      tests: [
        { name: "Small numbers", args: "[2, 3]", expected: "5", hidden: false, points: 1 },
        { name: "Negatives", args: "[-4, 1]", expected: "-3", hidden: true, points: 1 },
      ],
      timeoutMs: 2000,
    },
  },
  {
    section: "Tasks",
    kind: "frontend",
    prompt: "Make the heading say your name and turn the button green.",
    options: [],
    answerKey: null,
    guide: [{ text: "Both changes are done", points: 5 }],
    points: 5,
    config: { html: "<h1>Hello</h1>\n<button>Save</button>\n", css: "button { padding: 12px 20px; }\n", js: "" },
  },
  {
    section: "Tasks",
    kind: "design",
    prompt: "Design a phone screen that shows a person their account balance and one button to add money.",
    options: [],
    answerKey: null,
    guide: [{ text: "The balance is the first thing you see", points: 5 }],
    points: 5,
    config: { mode: "studio", device: "phone", maxFrames: 2 },
  },
  {
    section: "Tasks",
    kind: "system",
    prompt: "Draw how a photo upload gets from the app into storage, with a worker that makes a thumbnail.",
    options: [],
    answerKey: null,
    guide: [{ text: "Upload, storage and the worker are joined sensibly", points: 5 }],
    points: 5,
    config: {
      parts: [],
      rules: [
        { kind: "has", part: "storage", min: 1 },
        { kind: "has", part: "worker", min: 1 },
      ],
    },
  },
  {
    section: "Tasks",
    kind: "recording",
    prompt: "In under a minute, introduce yourself as you would to a new team.",
    options: [],
    answerKey: null,
    guide: [{ text: "Clear and friendly", points: 5 }],
    points: 5,
    config: { media: "video", maxSeconds: 60, retakes: 2 },
  },
];

/** A plausible answer for a question: right by default, wrong when `wrong` is set, none for an upload. */
function answerFor(it: ItemInput, wrong: boolean): AnswerValue | null {
  const key = it.answerKey;
  switch (it.kind) {
    case "single":
    case "multi": {
      const right = key && "options" in key ? key.options : [0];
      if (!wrong) return { choice: right };
      const other = it.options.findIndex((_, i) => !right.includes(i));
      return { choice: [Math.max(0, other)] };
    }
    case "truefalse":
      return { truth: key && "truth" in key ? key.truth !== wrong : true };
    case "number":
      return { number: key && "value" in key ? key.value + (wrong ? 1000 : 0) : 0 };
    case "gap":
      return { text: wrong ? "Lagos" : key && "accept" in key ? key.accept[0]! : "" };
    case "file":
    case "code":
    case "frontend":
    case "design":
    case "system":
    case "recording":
      return null;
    default:
      return {
        text: "I would first make sure I understood what was asked, agree the deadline and the owner, and then write down the steps in order. When I made a similar mistake before, I told my manager the same day, fixed the record, and added a check so it could not happen again.",
      };
  }
}

type Roles = { backend: string; finance: string; roads: string; trainee: string };

export async function seedAssessmentLibrary(r: string, roles: Roles, P: (key: string) => string, now: Date) {
  const opens = new Date(now.getTime() - DAY_MS);
  const closes = new Date(now.getTime() + 7 * DAY_MS);
  const roleFor: Record<string, string> = {
    accountant: roles.finance,
    "civil-engineer": roles.roads,
    nurse: roles.trainee,
    teacher: roles.trainee,
    sales: roles.trainee,
    administrator: roles.trainee,
  };

  /** Creates the assessment with its questions; returns the item ids in order. */
  const create = async (role: string, title: string, minutes: number, items: ItemInput[], ago: number) => {
    const id = crypto.randomUUID();
    const total = items.reduce((s, it) => s + it.points, 0);
    await hiring().createAssessment(
      r,
      role,
      {
        id,
        title,
        instructions: "Answer in your own words.",
        timeLimitMin: minutes,
        passMark: Math.round(total * 0.6),
        onePerScreen: true,
      },
      new Date(now.getTime() - ago * DAY_MS),
    );
    const ids = items.map(() => crypto.randomUUID());
    for (const [k, it] of items.entries()) await hiring().putItem(r, id, { ...it, id: ids[k]!, position: k });
    return { id, ids };
  };
  const send = async (assessmentId: string, keys: string[]) => {
    const ids = keys.map(() => crypto.randomUUID());
    await hiring().schedule(r, assessmentId, {
      opensAt: opens.toISOString(),
      closesAt: closes.toISOString(),
      message: "This is part of our shortlist. It works on a phone and saves as you go.",
      reminderHours: 24,
      slugs: keys.map(P),
      ids,
      since: new Date(0),
      limit: 1000,
      now: new Date(now.getTime() - 2 * DAY_MS),
    });
    return Object.fromEntries(keys.map((k, i) => [k, ids[i]!])) as Record<string, string>;
  };
  /** Starts an attempt and answers every question it can, a few of them wrong. */
  const take = async (key: string, invite: string, itemIds: string[], items: ItemInput[], startedAt: Date) => {
    await hiring().respond(P(key), invite, true, startedAt);
    await hiring().start(P(key), invite, startedAt);
    await hiring().logEvent(invite, "started", "", startedAt);
    for (const [k, it] of items.entries()) {
      const value = answerFor(it, k % 4 === 3);
      if (value)
        await hiring().saveAnswer(invite, itemIds[k]!, value, new Date(startedAt.getTime() + (k + 1) * 60_000));
    }
  };

  // One assessment from every curated template (the general "Role check" stays a draft below).
  // The task templates (coding, design, system design, recordings) get their own story in demo-tasks.ts.
  const TASK_TEMPLATES = new Set(["software-developer", "frontend-developer", "product-designer", "customer-support"]);
  for (const t of TEMPLATES) {
    if (t.id === "general" || TASK_TEMPLATES.has(t.id)) continue;
    const role = roleFor[t.id] ?? roles.trainee;
    const { id, ids } = await create(role, t.title, t.timeLimitMin, t.items, 3);
    if (t.id === "accountant") {
      const inv = await send(id, ["tolu", "ngozi", "musa"]);
      const started = new Date(now.getTime() - 20 * 60 * 60 * 1000);
      await take("ngozi", inv.ngozi!, ids, t.items, started);
      await finishAttempt(inv.ngozi!, false, new Date(started.getTime() + 35 * 60_000));
      await hiring().respond(P("musa"), inv.musa!, false, new Date(now.getTime() - DAY_MS));
    } else if (t.id === "civil-engineer") {
      const inv = await send(id, ["tolu", "chidi"]);
      // Part-way through: started ten minutes ago, half answered.
      const started = new Date(now.getTime() - 10 * 60_000);
      await take(
        "chidi",
        inv.chidi!,
        ids.slice(0, Math.ceil(ids.length / 2)),
        t.items.slice(0, Math.ceil(ids.length / 2)),
        started,
      );
    } else {
      await send(id, ["tolu"]);
    }
  }

  // Every question type in one short tour.
  const tour = await create(roles.backend, "Question types tour", 20, QUESTION_TYPES_TOUR, 2);
  const tourInv = await send(tour.id, ["tolu", "zainab"]);
  await hiring().respond(P("zainab"), tourInv.zainab!, true, new Date(now.getTime() - 6 * 60 * 60 * 1000));

  // A draft to build and schedule from.
  const general = templateById("general")!;
  await create(roles.backend, general.title, general.timeLimitMin, general.items, 1);

  await seedTaskAssessments(r, roles, P, now);
}
