import type { ItemInput } from "./assessments";
import { DESIGN_ITEMS, DEV_ITEMS, FRONTEND_ITEMS, SUPPORT_ITEMS } from "./task-templates";

/*
 * Starting points by profession (ASM-06). Short on purpose: a recruiter edits them or asks the assistant for more.
 * They are also the plain fallback when AI drafting is off or over its daily limit. Nothing here claims to be a
 * validated test; the recruiter owns what they send.
 */

export type Template = {
  id: string;
  label: string;
  match: RegExp;
  title: string;
  timeLimitMin: number;
  items: ItemInput[];
};

const open = (section: string, prompt: string, points: number, guide: [string, number][]): ItemInput => ({
  section,
  kind: "long",
  prompt,
  options: [],
  answerKey: null,
  guide: guide.map(([text, p]) => ({ text, points: p })),
  points,
});
const one = (section: string, prompt: string, options: string[], correct: number, points = 5): ItemInput => ({
  section,
  kind: "single",
  prompt,
  options,
  answerKey: { options: [correct] },
  guide: [],
  points,
});

export const TEMPLATES: readonly Template[] = [
  {
    id: "accountant",
    label: "Accountant",
    match: /account|audit|finance|ifrs|tax|bookkeep/i,
    title: "Accounting and reporting check",
    timeLimitMin: 45,
    items: [
      one(
        "Knowledge",
        "Under IFRS 16, how is a five-year office lease shown at the start of the lease?",
        [
          "As a monthly operating expense",
          "As a right-of-use asset and a lease liability",
          "As a prepayment for the full term",
          "Only in the notes",
        ],
        1,
      ),
      one(
        "Knowledge",
        "Which statement shows how cash moved between operating, investing and financing activities?",
        [
          "Statement of financial position",
          "Statement of profit or loss",
          "Statement of cash flows",
          "Statement of changes in equity",
        ],
        2,
      ),
      {
        section: "Knowledge",
        kind: "truefalse",
        prompt: "Goodwill acquired in a business combination is amortised over ten years under IFRS.",
        options: [],
        answerKey: { truth: false },
        guide: [],
        points: 5,
      },
      open(
        "Written",
        "Last year's accounts were restated. Explain to the board what caused a restatement, how it changes the figures, and what must be disclosed.",
        15,
        [
          ["Names the error and the relevant standard", 5],
          ["Explains the effect on the figures", 5],
          ["Lists the disclosures required", 5],
        ],
      ),
      {
        section: "Task",
        kind: "file",
        prompt: "Prepare a bank reconciliation from the statements attached and upload your spreadsheet.",
        options: [],
        answerKey: null,
        guide: [
          { text: "Reconciles to the correct balance", points: 10 },
          { text: "Identifies timing differences", points: 5 },
          { text: "Clear and easy to follow", points: 5 },
        ],
        points: 20,
      },
    ],
  },
  {
    id: "civil-engineer",
    label: "Civil engineer",
    match: /civil|site engineer|road|structur|construction/i,
    title: "Site engineering check",
    timeLimitMin: 45,
    items: [
      one(
        "Knowledge",
        "Which test checks the compaction of a road subgrade on site?",
        ["Slump test", "Field density test", "Cube crushing test", "Sieve analysis"],
        1,
      ),
      one(
        "Knowledge",
        "Concrete cubes are usually tested for strength at how many days?",
        ["3", "7 and 28", "14", "60"],
        1,
      ),
      {
        section: "Knowledge",
        kind: "number",
        prompt: "A drain falls 0.6 m over 120 m. What is the gradient as a percentage?",
        options: [],
        answerKey: { value: 0.5, tolerance: 0.01 },
        guide: [],
        points: 5,
      },
      open(
        "Written",
        "A contractor wants to place asphalt during light rain to keep to schedule. What do you advise, and why?",
        15,
        [
          ["Identifies the quality risk", 5],
          ["Gives a clear decision", 5],
          ["Suggests a practical alternative", 5],
        ],
      ),
      {
        section: "Task",
        kind: "review",
        prompt: "Review the attached drawing and list the errors or omissions you find.",
        options: [],
        answerKey: null,
        guide: [
          { text: "Finds the main errors", points: 10 },
          { text: "Explains why each matters", points: 5 },
        ],
        points: 15,
      },
    ],
  },
  {
    id: "nurse",
    label: "Nurse or health worker",
    match: /nurs|midwi|health|clinic|patient/i,
    title: "Clinical judgement check",
    timeLimitMin: 30,
    items: [
      one(
        "Scenarios",
        "A patient's oxygen saturation drops from 96% to 88% after surgery. What do you do first?",
        [
          "Record it and check again in an hour",
          "Sit the patient up, give oxygen as prescribed and escalate",
          "Give pain relief",
          "Wait for the doctor's round",
        ],
        1,
      ),
      one(
        "Scenarios",
        "Before giving a medicine, which check comes first?",
        [
          "The ward stock level",
          "The right patient, against their ID band",
          "The time of the last meal",
          "The bed number",
        ],
        1,
      ),
      open("Written", "Describe how you hand over a deteriorating patient to the next shift.", 10, [
        ["Uses a structured handover (e.g. SBAR)", 5],
        ["Covers observations, actions and the plan", 5],
      ]),
    ],
  },
  {
    id: "teacher",
    label: "Teacher",
    match: /teach|tutor|lectur|educat|school/i,
    title: "Teaching practice check",
    timeLimitMin: 40,
    items: [
      open("Written", "A third of your class failed the last test. What do you change in the next two weeks?", 10, [
        ["Finds out why", 4],
        ["Plans specific changes", 4],
        ["Checks if it worked", 2],
      ]),
      {
        section: "Task",
        kind: "file",
        prompt: "Upload a one-lesson plan for a topic of your choice, with objectives and how you will check learning.",
        options: [],
        answerKey: null,
        guide: [
          { text: "Clear, measurable objectives", points: 5 },
          { text: "Activities match the objectives", points: 5 },
          { text: "Checks for understanding", points: 5 },
        ],
        points: 15,
      },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    match: /sales|business develop|account manag|retail/i,
    title: "Sales judgement check",
    timeLimitMin: 30,
    items: [
      one(
        "Knowledge",
        "A prospect says the price is too high. What is the best first response?",
        ["Offer a discount", "Ask what they are comparing it with", "End the call", "Repeat the features"],
        1,
      ),
      open("Written", "Write the first email you would send to a new lead who downloaded a price list.", 10, [
        ["Personal and relevant", 4],
        ["Clear next step", 4],
        ["Short and readable", 2],
      ]),
    ],
  },
  {
    id: "administrator",
    label: "Administrator",
    match: /admin|office|secretar|assistant|operations/i,
    title: "Office and organisation check",
    timeLimitMin: 30,
    items: [
      one(
        "Knowledge",
        "Two senior managers want the same meeting room at the same time. What do you do?",
        [
          "Give it to whoever asked first and tell the other",
          "Cancel both",
          "Ignore it",
          "Book a different room without telling them",
        ],
        0,
      ),
      {
        section: "Task",
        kind: "file",
        prompt: "Turn the attached notes into a one-page memo and upload it.",
        options: [],
        answerKey: null,
        guide: [
          { text: "Clear structure", points: 5 },
          { text: "Accurate and complete", points: 5 },
        ],
        points: 10,
      },
    ],
  },
  {
    id: "software-developer",
    label: "Software developer",
    match: /backend|software|developer|engineer.*(node|python|java)|node\.?js|api/i,
    title: "Software developer check",
    timeLimitMin: 60,
    items: DEV_ITEMS,
  },
  {
    id: "frontend-developer",
    label: "Front-end developer",
    match: /front.?end|react|web developer|javascript|ui developer/i,
    title: "Front-end developer check",
    timeLimitMin: 50,
    items: FRONTEND_ITEMS,
  },
  {
    id: "product-designer",
    label: "Product designer",
    match: /design|ux|ui\b|figma|product designer/i,
    title: "Product design check",
    timeLimitMin: 50,
    items: DESIGN_ITEMS,
  },
  {
    id: "customer-support",
    label: "Customer support",
    match: /support|customer|call cent|service rep|helpdesk/i,
    title: "Customer support check",
    timeLimitMin: 30,
    items: SUPPORT_ITEMS,
  },
  {
    id: "general",
    label: "General",
    match: /.*/,
    title: "Role check",
    timeLimitMin: 30,
    items: [
      open(
        "Written",
        "Describe a piece of work you are proud of that is relevant to this role. What did you do, and what changed because of it?",
        10,
        [
          ["Specific about their own part", 4],
          ["Shows a result", 4],
          ["Relevant to the role", 2],
        ],
      ),
      open("Written", "What would you do in your first month in this role?", 10, [
        ["Realistic priorities", 5],
        ["Shows understanding of the role", 5],
      ]),
    ],
  },
];

export function templateFor(text: string): Template {
  return TEMPLATES.find((t) => t.id !== "general" && t.match.test(text)) ?? TEMPLATES.find((t) => t.id === "general")!;
}

export const templateById = (id: string): Template | undefined => TEMPLATES.find((t) => t.id === id);

/**
 * Plain import: questions separated by a blank line. The first line is the question; lines starting with "-", "*",
 * "A)" or "a." are options, and a "*" before an option marks it correct. No options means a long answer.
 */
export function parsePlainQuestions(text: string): ItemInput[] {
  const blocks = text
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((b) =>
      b
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((b) => b.length > 0)
    .slice(0, 40);
  return blocks.map((lines) => {
    const [prompt, ...rest] = lines;
    const opts = rest
      .map((l) => /^(\*)?\s*(?:[-•]|[A-Ja-j][).]|\d+[).])?\s*(\*)?\s*(.+)$/.exec(l))
      .filter((m): m is RegExpExecArray => Boolean(m))
      .map((m) => ({ text: m[3]!.replace(/\s*\*$/, "").trim(), correct: Boolean(m[1] || m[2]) || /\*$/.test(m[3]!) }));
    if (opts.length >= 2) {
      const correct = opts.map((o, i) => (o.correct ? i : -1)).filter((i) => i >= 0);
      return {
        section: "",
        kind: correct.length > 1 ? "multi" : "single",
        prompt: prompt!.replace(/^\d+[).]\s*/, ""),
        options: opts.map((o) => o.text).slice(0, 10),
        answerKey: correct.length ? { options: correct } : null,
        guide: [],
        points: 5,
      } as ItemInput;
    }
    return {
      section: "",
      kind: "long",
      prompt: prompt!.replace(/^\d+[).]\s*/, ""),
      options: [],
      answerKey: null,
      guide: [{ text: "Answers the question fully and accurately", points: 5 }],
      points: 5,
    } as ItemInput;
  });
}
