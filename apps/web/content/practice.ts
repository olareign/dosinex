import { TEMPLATES } from "./assessment-templates";
import { autoMark, isAutoKind, type AnswerValue, type ItemInput } from "./assessments";

/*
 * Practice tests (canvas C4): short sets a person takes on their own to warm up. Only questions the computer marks,
 * so the result is instant; nothing is timed, recorded or shown to anyone else, and practice never earns a badge.
 */

export type PracticeSet = { id: string; title: string; field: string; items: (ItemInput & { id: string })[] };

const WORKPLACE: ItemInput[] = [
  {
    section: "",
    kind: "single",
    prompt: "A task you own will miss its deadline. When do you tell the person waiting for it?",
    options: ["After the deadline passes", "As soon as you know", "Only if they ask", "At the next weekly meeting"],
    answerKey: { options: [1] },
    guide: [],
    points: 1,
  },
  {
    section: "",
    kind: "multi",
    prompt: "Which of these make an email easy to act on? Pick all that apply.",
    options: [
      "A subject that says what is needed",
      "The ask in the first two lines",
      "Five attachments",
      "A date it is needed by",
    ],
    answerKey: { options: [0, 1, 3] },
    guide: [],
    points: 1,
  },
  {
    section: "",
    kind: "truefalse",
    prompt: "Sharing a password with a colleague is fine if they promise not to tell anyone.",
    options: [],
    answerKey: { truth: false },
    guide: [],
    points: 1,
  },
  {
    section: "",
    kind: "number",
    prompt:
      "A meeting starts at 14:30 and runs for 95 minutes. At what hour (24-hour clock) does it end? Give the hour only.",
    options: [],
    answerKey: { value: 16, tolerance: 0 },
    guide: [],
    points: 1,
  },
  {
    section: "",
    kind: "gap",
    prompt: "Replying to everyone on a thread is called reply ____.",
    options: [],
    answerKey: { accept: ["all"] },
    guide: [],
    points: 1,
  },
];

const withIds = (id: string, items: ItemInput[]) => items.map((it, k) => ({ ...it, id: `${id}-${k + 1}` }));

export const PRACTICE: PracticeSet[] = [
  { id: "workplace", title: "Everyday work", field: "Any role", items: withIds("workplace", WORKPLACE) },
  ...TEMPLATES.filter((t) => t.id !== "general")
    .map((t) => ({
      id: t.id,
      title: t.title.replace(/ check$/i, ""),
      field: t.title,
      items: withIds(
        t.id,
        t.items.filter((i) => isAutoKind(i.kind)),
      ),
    }))
    .filter((s) => s.items.length >= 2),
];

export const practiceById = (id: string): PracticeSet | undefined => PRACTICE.find((s) => s.id === id);

/** Marks a practice attempt: each question right or wrong, and the total. Unknown question ids are ignored. */
export function markPractice(set: PracticeSet, answers: Record<string, AnswerValue | undefined>) {
  const rows = set.items.map((it) => {
    const pts = autoMark(it, answers[it.id] ?? null) ?? 0;
    return { id: it.id, right: pts >= it.points && it.points > 0, points: pts, max: it.points };
  });
  const score = rows.reduce((s, r) => s + r.points, 0);
  const max = rows.reduce((s, r) => s + r.max, 0);
  return { rows, score: Math.round(score * 100) / 100, max };
}

/** The right answer in words, shown after a practice attempt. */
export function rightAnswer(it: ItemInput): string {
  const k = it.answerKey;
  if (!k) return "";
  if ("options" in k) return k.options.map((i) => it.options[i] ?? "").join("; ");
  if ("truth" in k) return k.truth ? "True" : "False";
  if ("accept" in k) return k.accept[0] ?? "";
  return k.tolerance ? `${k.value} (± ${k.tolerance})` : String(k.value);
}
