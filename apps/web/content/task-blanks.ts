import type { ItemInput } from "./assessments";

/*
 * What a new task question starts with in the builder: a working example the recruiter edits, so a coding task already
 * has a function and tests, a system design already has a rule, and so on. Empty prompts on purpose: the recruiter
 * writes the question.
 */

const base = { section: "", prompt: "", options: [] as string[], answerKey: null };

export const TASK_BLANK = {
  code: (): ItemInput => ({
    ...base,
    kind: "code",
    guide: [],
    points: 10,
    config: {
      fn: "solve",
      langs: ["javascript", "typescript", "python"],
      starter: {},
      tests: [
        { name: "Example", args: "[2, 3]", expected: "5", hidden: false, points: 1 },
        { name: "Hidden check", args: "[-1, 1]", expected: "0", hidden: true, points: 1 },
      ],
      timeoutMs: 2000,
    },
  }),
  frontend: (): ItemInput => ({
    ...base,
    kind: "frontend",
    guide: [
      { text: "Matches the brief", points: 5 },
      { text: "Works at phone width", points: 5 },
    ],
    points: 10,
    config: {
      html: "<main>\n  <h1>Hello</h1>\n</main>\n",
      css: "main { font-family: system-ui; padding: 16px; }\n",
      js: "",
    },
  }),
  design: (): ItemInput => ({
    ...base,
    kind: "design",
    guide: [
      { text: "Clear hierarchy", points: 5 },
      { text: "Easy to use on a phone", points: 5 },
    ],
    points: 10,
    config: { mode: "studio", device: "phone", maxFrames: 3 },
  }),
  system: (): ItemInput => ({
    ...base,
    kind: "system",
    guide: [
      { text: "Every part has a clear job", points: 5 },
      { text: "Handles more traffic without a rebuild", points: 5 },
    ],
    points: 10,
    config: { parts: [], rules: [{ kind: "no-edge", from: "client", to: "database" }] },
  }),
  recording: (): ItemInput => ({
    ...base,
    kind: "recording",
    guide: [
      { text: "Answers the question", points: 5 },
      { text: "Clear and easy to follow", points: 5 },
    ],
    points: 10,
    config: { media: "video", maxSeconds: 90, retakes: 2 },
  }),
};
