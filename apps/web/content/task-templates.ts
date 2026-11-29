import type { ItemInput } from "./assessments";

/*
 * Templates that use the task kinds (canvas B5): coding, front-end, design, system design and recorded answers. Each
 * is a working example: the tests pass for a correct answer and the guides say what earns points. Recruiters edit
 * them like any other template.
 */

const guide = (lines: [string, number][]) => lines.map(([text, points]) => ({ text, points }));
const base = { options: [] as string[], answerKey: null };

export const DEV_ITEMS: ItemInput[] = [
  {
    ...base,
    section: "Knowledge",
    kind: "single",
    prompt:
      "Two requests to debit the same wallet arrive at the same moment and both succeed, leaving a negative balance. What is the best fix?",
    options: [
      "Add a retry when the balance is negative",
      "Lock the wallet row (or use a conditional update) inside the transaction",
      "Check the balance in the browser first",
      "Run the requests on a faster server",
    ],
    answerKey: { options: [1] },
    guide: [],
    points: 4,
  },
  {
    ...base,
    section: "Coding",
    kind: "code",
    prompt:
      "Write totalWithVat(amount, ratePercent). It returns the amount plus VAT at ratePercent, rounded to the nearest whole naira. For example totalWithVat(40000, 7.5) is 43000.",
    guide: [],
    points: 10,
    config: {
      fn: "totalWithVat",
      langs: ["javascript", "typescript", "python"],
      starter: {},
      tests: [
        { name: "Standard VAT", args: "[40000, 7.5]", expected: "43000", hidden: false, points: 2 },
        { name: "Zero amount", args: "[0, 7.5]", expected: "0", hidden: false, points: 1 },
        { name: "Rounds to the nearest naira", args: "[999, 7.5]", expected: "1074", hidden: true, points: 3 },
        { name: "No VAT", args: "[2500, 0]", expected: "2500", hidden: true, points: 2 },
        { name: "Large amount", args: "[12500000, 7.5]", expected: "13437500", hidden: true, points: 2 },
      ],
      timeoutMs: 2000,
    },
  },
  {
    ...base,
    section: "Coding",
    kind: "code",
    prompt:
      'Write countByStatus(orders). orders is a list like [{ "id": 1, "status": "paid" }]. Return an object with how many orders have each status, e.g. { "paid": 2, "failed": 1 }. An empty list gives {}.',
    guide: [],
    points: 10,
    config: {
      fn: "countByStatus",
      langs: ["javascript", "python"],
      starter: {
        python:
          "def countByStatus(orders):\n    # orders is a list of dicts with 'id' and 'status'\n    counts = {}\n    return counts\n",
      },
      tests: [
        {
          name: "Mixed statuses",
          args: '[[{"id":1,"status":"paid"},{"id":2,"status":"paid"},{"id":3,"status":"failed"}]]',
          expected: '{"paid":2,"failed":1}',
          hidden: false,
          points: 3,
        },
        { name: "Empty list", args: "[[]]", expected: "{}", hidden: false, points: 2 },
        {
          name: "One status only",
          args: '[[{"id":7,"status":"refunded"},{"id":8,"status":"refunded"}]]',
          expected: '{"refunded":2}',
          hidden: true,
          points: 5,
        },
      ],
      timeoutMs: 2000,
    },
  },
  {
    ...base,
    section: "Design",
    kind: "system",
    prompt:
      "Design the backend for a shop app that takes orders and emails a receipt. Orders must never be lost, and the receipt email can arrive a little later. Draw the parts and how they call each other, and name each one.",
    guide: guide([
      ["Orders saved before anything slow happens", 4],
      ["Email sent from a queue by a worker, with retries", 4],
      ["Clear names and arrows", 2],
    ]),
    points: 10,
    config: {
      parts: [],
      rules: [
        { kind: "has", part: "queue", min: 1 },
        { kind: "has", part: "worker", min: 1 },
        { kind: "no-edge", from: "client", to: "database" },
        { kind: "path", from: "client", to: "database" },
      ],
    },
  },
];

export const FRONTEND_ITEMS: ItemInput[] = [
  {
    ...base,
    section: "Build",
    kind: "frontend",
    prompt:
      "Build a plan card: the plan name, the price per month, three features with ticks, and a full-width button. It must look right at phone width and the button must be easy to tap. Start from the files given.",
    guide: guide([
      ["All the content is there and readable", 3],
      ["Works at phone width, button at least 44px tall", 4],
      ["Tidy, consistent spacing", 3],
    ]),
    points: 10,
    config: {
      html: '<article class="card">\n  <h2>Plus</h2>\n  <!-- price, features and button here -->\n</article>\n',
      css: ".card {\n  font-family: system-ui, sans-serif;\n  max-width: 340px;\n  margin: 24px auto;\n  padding: 20px;\n  border: 1px solid #e2e8f0;\n  border-radius: 16px;\n}\n",
      js: "",
    },
  },
  {
    ...base,
    section: "Coding",
    kind: "code",
    prompt:
      'Write formatNaira(kobo). It takes an amount in kobo (a whole number) and returns it as naira text with commas and two decimals, e.g. formatNaira(125000) is "₦1,250.00".',
    guide: [],
    points: 10,
    config: {
      fn: "formatNaira",
      langs: ["javascript", "typescript"],
      starter: {},
      tests: [
        { name: "Thousands", args: "[125000]", expected: '"₦1,250.00"', hidden: false, points: 3 },
        { name: "Zero", args: "[0]", expected: '"₦0.00"', hidden: false, points: 2 },
        { name: "Under one naira", args: "[99]", expected: '"₦0.99"', hidden: true, points: 2 },
        { name: "Millions", args: "[100000000]", expected: '"₦1,000,000.00"', hidden: true, points: 3 },
      ],
      timeoutMs: 2000,
    },
  },
];

export const DESIGN_ITEMS: ItemInput[] = [
  {
    ...base,
    section: "Design",
    kind: "design",
    prompt:
      "Design the sign-in screen for a savings app on a phone: email, password, a sign-in button and a “Forgot password” link. Make a second screen for “Forgot password” and link the two so we can click through.",
    guide: guide([
      ["Clear order: what to do first is obvious", 4],
      ["Comfortable to use with a thumb", 3],
      ["The two screens are linked", 3],
    ]),
    points: 10,
    config: { mode: "studio", device: "phone", maxFrames: 3 },
  },
  {
    ...base,
    section: "Critique",
    kind: "design",
    prompt:
      "Here is a checkout screen. Pin the three biggest problems you see, most important first, and say how you would fix each one.",
    guide: guide([
      ["Finds the real problems (not taste)", 5],
      ["Orders them by impact", 2],
      ["Each fix is concrete", 3],
    ]),
    points: 10,
    config: { mode: "critique", device: "phone", maxFrames: 1 },
  },
  {
    ...base,
    section: "Talk",
    kind: "recording",
    prompt:
      "In about a minute, tell us about a design you changed after watching someone use it. What did you see, and what did you change?",
    guide: guide([
      ["A real example, told clearly", 5],
      ["Says what changed and why", 5],
    ]),
    points: 10,
    config: { media: "audio", maxSeconds: 90, retakes: 2 },
  },
];

export const SUPPORT_ITEMS: ItemInput[] = [
  {
    ...base,
    section: "Judgement",
    kind: "single",
    prompt: "A customer says a transfer left their account but never arrived. What do you do first?",
    options: [
      "Tell them to wait 48 hours",
      "Get the reference, check its status, and tell them what you found and when you will update them",
      "Refund it straight away",
      "Pass them to another team",
    ],
    answerKey: { options: [1] },
    guide: [],
    points: 4,
  },
  {
    ...base,
    section: "Talk",
    kind: "recording",
    prompt:
      "Record a short video as if you are answering this customer: “I have called three times and nobody has fixed my failed transfer. I want my money now.” Speak to them the way you would on a video call.",
    guide: guide([
      ["Calm and kind, owns the problem", 4],
      ["Says exactly what happens next and when", 4],
      ["Clear and easy to follow", 2],
    ]),
    points: 10,
    config: { media: "video", maxSeconds: 120, retakes: 2 },
  },
  {
    ...base,
    section: "Write",
    kind: "long",
    prompt: "Write the follow-up message you send this customer after the call.",
    guide: guide([
      ["Summarises what was agreed", 4],
      ["Gives a reference and a time", 4],
      ["Plain, friendly words", 2],
    ]),
    points: 10,
  },
];
