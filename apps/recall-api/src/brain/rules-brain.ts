import {
  type CallHelp,
  type CueCard,
  coveredIn,
  DID,
  type ItemKind,
  mayBeQuestion,
  type Part,
  PART_SIGNS as IS,
  type Remarks,
  type CodeLanguage,
  type CodeText,
  SAMPLE_ANSWER,
  SAMPLE_CODE,
  sentences,
} from "@dosinex/recall";
import type {
  Brain,
  FeedbackInput,
  FeedbackResult,
  HelpAsk,
  KnownItem,
  NewQuestion,
  QuestionInput,
  RemarksAsk,
  SortedItem,
} from "./brain.js";

/*
 * Recall without an AI: it reads our own prompt's headings, asks good standing questions about kept items, and checks
 * an answer for the four parts of a story. Used by the demo, when there is no key, and when the AI is down.
 */

const SECTION: [RegExp, ItemKind][] = [
  [/\b(roles?|jobs?|experience|employment|work history)\b/i, "role"],
  [/\bprojects?\b/i, "project"],
  [/\b(skills?|tools?|technolog\w+|competenc\w+|certificat\w+)\b/i, "skill"],
  [/\b(decisions?|problems?|stor(y|ies)|failures?|challenges?)\b/i, "story"],
  [/\b(working style|goals?|preferences?)\b/i, "preference"],
];
const sectionOf = (line: string) => SECTION.find(([re]) => re.test(line))?.[1];
const clean = (s: string) =>
  s
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
const field = (lines: string[], names: string) => {
  const re = new RegExp(`^[-*\\s]*(?:${names})\\s*:\\s*(.+)$`, "i");
  for (const l of lines) {
    const m = re.exec(clean(l));
    if (m && !/^not known\.?$/i.test(m[1]!)) return m[1]!.trim();
  }
  return "";
};

function sortHistory(text: string): SortedItem[] {
  const out: SortedItem[] = [];
  let kind: ItemKind | undefined;
  let title = "";
  let lines: string[] = [];
  const flush = () => {
    if (kind && title) {
      const source = field(lines, "source");
      const body = lines
        .map((l) => clean(l.replace(/^\s*[-*]\s+/, "")))
        .filter(
          (l) =>
            l && !/^(source|organi[sz]ation|company|employer|dates?|period)\s*:/i.test(l) && !/^not known\.?$/i.test(l),
        )
        .join("\n");
      if (body || kind === "skill" || field(lines, "organi[sz]ation|company|employer"))
        out.push({
          kind,
          title: title.slice(0, 200),
          body: body.slice(0, 4000),
          organisation: field(lines, "organi[sz]ation|company|employer").slice(0, 160),
          period: field(lines, "dates?|period").slice(0, 60),
          certainty: /infer|guess/i.test(source)
            ? "guess"
            : /told/i.test(source)
              ? "told"
              : /seen/i.test(source)
                ? "seen"
                : "guess",
        });
    }
    title = "";
    lines = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const head =
      /^\s*(#{1,6})\s+(.*)$/.exec(raw) ??
      (/^\s*(\d)\.\s+(\S.*)$/.exec(raw) && raw.length < 45 && sectionOf(raw) ? [raw, "#", raw] : null);
    if (head) {
      const section = head[1]!.length <= 2 ? sectionOf(head[2]!) : undefined;
      flush();
      if (section) kind = section;
      else title = clean(head[2]!.replace(/^\d+[.)]\s*/, ""));
      continue;
    }
    // Some assistants write "**Title**: text" bullets instead of headings.
    const bullet = kind && /^\s*[-*]\s+\*\*(.+?)\*\*\s*:?\s*(.*)$/.exec(raw);
    if (bullet && !/^(source|organi[sz]ation|company|dates?|period)\b/i.test(bullet[1]!)) {
      flush();
      title = clean(bullet[1]!.replace(/:$/, ""));
      lines = bullet[2] ? [bullet[2]] : [];
      continue;
    }
    lines.push(raw);
  }
  flush();
  return out;
}

const YEARS =
  /((?:[A-Z][a-z]{2,8}\.?\s+)?(?:19|20)\d{2})\s*(?:-|–|—|to)\s*((?:[A-Z][a-z]{2,8}\.?\s+)?(?:19|20)\d{2}|present|now|current|date)/i;
/** Whole lines only, so a job called "Project Manager" is not taken for the Projects heading. */
const CV_HEADING: [RegExp, ItemKind | "other"][] = [
  [/^(work |professional |relevant |career |employment )?(experience|history|employment)( history)?:?$/i, "role"],
  [/^(selected |key |personal |recent )?projects:?$/i, "project"],
  [
    /^(technical |key |core |professional )?(skills|competencies|tools|technologies|certifications?)( (and|&) (skills|tools|technologies|training))?:?$/i,
    "skill",
  ],
  [
    /^(education|training|references|languages|interests|hobbies|summary|profile|about( me)?|contact|awards|publications)( .{0,20})?:?$/i,
    "other",
  ],
];
function sortCv(text: string): SortedItem[] {
  const out: SortedItem[] = [];
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean);
  let section: ItemKind | "other" | undefined;
  let current: SortedItem | undefined;
  let before = "";
  for (const line of lines) {
    const heading = CV_HEADING.find(([re]) => re.test(line));
    if (heading) {
      section = heading[1];
      current = undefined;
      before = "";
      continue;
    }
    if (section === "skill") {
      for (const s of line.split(/[,;•|]/).map(clean))
        if (s.length >= 2 && s.length <= 60)
          out.push({ kind: "skill", title: s, body: "", organisation: "", period: "", certainty: "cv" });
      continue;
    }
    if (section !== "role" && section !== "project") continue;
    const dates = YEARS.exec(line);
    if (dates) {
      const rest = clean(line.replace(dates[0], "").replace(/[()|]+/g, " ")).replace(/^[,\-–\s]+|[,\-–\s]+$/g, "");
      const name = rest || before;
      // The title line was first taken for text under the job above it.
      if (!rest && current && before && current.body.endsWith(before))
        current.body = current.body.slice(0, -before.length).trim();
      const [title = "", organisation = ""] = name.split(/\s*(?:,| at | \| | – | - )\s*/);
      if (title) {
        current = {
          kind: section,
          title: title.slice(0, 200),
          body: "",
          organisation: organisation.slice(0, 160),
          period: `${dates[1]} to ${dates[2]}`,
          certainty: "cv",
        };
        out.push(current);
      }
    } else if (current) current.body = `${current.body}\n${line.replace(/^[•\-*]\s*/, "")}`.trim().slice(0, 4000);
    before = line;
  }
  return out;
}

/** Words a cue must not stop on: "half an hour together every" reads as if the rest went missing. */
const DANGLING =
  /(?:\s+(?:a|an|the|and|or|but|to|of|for|in|on|at|by|with|from|that|which|my|our|their|every|each|some|like|was|were|is|be|had|so))+$/i;
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
const overlap = (a: string, b: string) => {
  const wa = words(a);
  const wb = words(b);
  return wa.size ? [...wa].filter((w) => wb.has(w)).length / wa.size : 1;
};

const CHANGE: Record<Part, { title: string; detail: string; follow: string; say: string }> = {
  did: {
    title: "Say what you did yourself",
    detail:
      "Start a sentence with “I” and the action you took. The listener wants to know your part, not only the team's.",
    follow: "Which part of that did you do yourself?",
    say: "My own part was [what you did yourself]. I chose to do it that way because [your reason]. The rest of the team took care of [their part], and I kept them told by [how you did it].",
  },
  result: {
    title: "Finish with the result",
    detail: "Add one line on what happened in the end. A number helps if you have one.",
    follow: "What was the result, and how did you know it had worked?",
    say: "In the end, [what changed]. I knew it had worked because [what you saw or measured]. The people who felt the difference most were [who], and it has stayed that way since [when].",
  },
  problem: {
    title: "Say what was wrong first",
    detail: "One short sentence on the problem helps the rest make sense.",
    follow: "What was the problem you were trying to solve?",
    say: "The problem was [what was going wrong]. It mattered because [who it hurt, or what it cost]. We found out about it when [how it came up], and it could not wait because [why].",
  },
  after: {
    title: "Add what you learned",
    detail: "End with what you changed afterwards. It shows you got better because of it.",
    follow: "What would you do differently next time?",
    say: "Next time I would [the one thing you would change], and I would do it sooner. What this taught me is [what you learned]. Since then, I start work like this by [the habit you keep].",
  },
};

const WELL: Record<Part, { title: string; detail: string }> = {
  did: { title: "You said what you did yourself", detail: "Your own part was clear, not only the team's." },
  result: { title: "You said how it ended", detail: "A result makes a story easy to remember." },
  problem: { title: "You set the scene", detail: "It was clear what was wrong before you said what you did." },
  after: { title: "You said what you learned", detail: "It shows you got better because of it." },
};
/** Common kinds of question, and the kind of item that answers them. */
const SORTS: { asked: RegExp; item: RegExp }[] = [
  {
    asked: /\b(disagree\w*|conflict|pushed? back|said no|unpopular)\b/i,
    item: /\b(said no|disagree\w*|wanted to|pushed back)\b/i,
  },
  {
    asked: /\b(help(?:ed)?|mentor\w*|teach|taught|junior|support(?:ed)?)\b/i,
    item: /\b(helped|junior|mentor\w*|taught|teammate)\b/i,
  },
  {
    asked: /\b(wrong|broke\w*|fail\w*|mistake|problem|incident|outage|difficult|hardest|challeng\w*)\b/i,
    item: /^story\b.*\b(twice|broke\w*|fail\w*|crash\w*|restarted|wrong|mistake)\b/is,
  },
  { asked: /\b(proud|project|built|achievement|worked on)\b/i, item: /^project\b/i },
];

/** Marks the words of the cue cards inside the answer, so a glance is enough. */
const bold = (say: string, cards: CueCard[]) =>
  cards.slice(0, 3).reduce((s, { words }) => {
    const at = s.toLowerCase().indexOf(words.toLowerCase());
    return at < 0 ? s : `${s.slice(0, at)}**${s.slice(at, at + words.length)}**${s.slice(at + words.length)}`;
  }, say);
/** Bullets to glance at, and the whole answer under them. */
const listed = (points: string[], whole = "") => [...points.map((p) => `- ${p}`), whole].filter(Boolean).join("\n");
const APPROACH = ["What you would check first", "The steps you would take, in order", "How you would know it worked"];
const about = (i: KnownItem, n: number): string => {
  const at = i.organisation ? ` at ${i.organisation}` : "";
  if (i.kind === "story")
    return [
      `You mentioned “${i.title}”. Tell me what happened and what you did.`,
      `Take me back to “${i.title}”. What was going on, and how did you handle it?`,
      `I would like to hear about “${i.title}”. What was your part, and how did it end?`,
    ][n % 3]!;
  if (i.kind === "project") return `Walk me through “${i.title}”. What was your part in it?`;
  if (i.kind === "role") return `In your job as ${i.title}${at}, what are you most proud of?`;
  if (i.kind === "skill") return `Tell me about a time you used ${i.title} to solve a real problem.`;
  return `What helps you do your best work?`;
};

/**
 * A few of the item's own words for each part of a good answer, for the cue card: the first clause of the sentence that
 * says it, never a word that is not there. A part the item says nothing about is left out, and the card names the part.
 */
export function cuesOf(i: KnownItem): Partial<Record<Part, string>> {
  const lines = i.body
    .split(/(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const short = (l: string) =>
    l
      .split(/,|;| and | so | but /)[0]!
      .replace(/[.!?]+$/, "")
      .replace(/^I\s+/, "")
      .split(/\s+/)
      .slice(0, 7)
      .join(" ")
      .replace(/^./, (c) => c.toUpperCase());
  const used: string[] = [];
  const take = (l: string | undefined) => (l && !used.includes(l) ? (used.push(l), l) : undefined);
  const did = take(lines.find((l) => /\bI\b/.test(l)));
  const after = take(
    lines.find((l) => /\b(after\w*|since then|learn\w*|added|changed|now)\b/i.test(l) && !used.includes(l)),
  );
  const result = take(
    lines.find(
      (l) => /\b(by \w+ no|result|saved|nobody|no one|fell|rose|grew|on time|so that)\b/i.test(l) && !used.includes(l),
    ),
  );
  const problem = take(lines.find((l) => !used.includes(l)));
  return Object.fromEntries(
    Object.entries({ problem, did, result, after }).flatMap(([k, l]) => (l ? [[k, short(l)]] : [])),
  ) as Partial<Record<Part, string>>;
}

export class RulesBrain implements Brain {
  readonly writer = "rules" as const;

  async sort(text: string, as: "history" | "cv" | "job"): Promise<SortedItem[]> {
    // A job's topics are read by jobTopics in packages/recall when there is no AI.
    if (as === "job") return [];
    if (as === "cv") return sortCv(text);
    return sortHistory(text);
  }

  async questions({ jobTitle, company, jobText, focus, count, items }: QuestionInput): Promise<NewQuestion[]> {
    const relevant = (i: KnownItem) =>
      overlap(i.title, jobText) + (jobText.toLowerCase().includes(i.title.toLowerCase()) ? 1 : 0);
    const byFit = (kinds: string[]) =>
      items
        .filter((i) => kinds.includes(i.kind))
        .sort((a, b) => relevant(b) - relevant(a) || b.body.length - a.body.length);
    const own = (
      focus === "technical"
        ? [...byFit(["skill"]), ...byFit(["project"])]
        : [
            ...byFit(["story"]),
            ...byFit(["project"]),
            ...byFit(["role"]),
            ...(focus === "mixed" ? byFit(["skill"]) : []),
          ]
    ).map((i, n): NewQuestion => ({ text: about(i, n), itemId: i.id, approach: [], say: "", cues: cuesOf(i) }));

    const known = items
      .map((i) => `${i.title} ${i.body}`)
      .join(" ")
      .toLowerCase();
    const terms = [
      ...new Set([...jobText.matchAll(/(?<=[a-z,;(]\s)([A-Z][A-Za-z0-9+#.]*[A-Za-z0-9+#])/g)].map((m) => m[1]!)),
    ].filter((t) => t.length > 1 && !known.includes(t.toLowerCase()) && t !== company);
    const where = company || "this company";
    const open = (text: string, say: string, approach = APPROACH): NewQuestion => ({
      text,
      itemId: null,
      approach,
      say,
    });
    const fromJob = terms
      .slice(0, 3)
      .map((t) =>
        open(
          `The job mentions ${t}. How would you approach work that uses it?`,
          `I would start with how the team uses ${t} today and what usually goes wrong with it. Then I would take one small, real task, ask for an early review, and write down what I learn. I would know I was ready when I could change something on my own and explain why it is safe.`,
          [`How the team uses ${t} today`, "One small task, reviewed early", "How you would know you were ready"],
        ),
      );
    const standing = [
      open(
        `Why do you want to be a ${jobTitle} at ${where}?`,
        `What draws me to this is the work itself: I would like to spend my days on the problems a ${jobTitle} solves. From what I know of ${where}, those problems matter to the people you serve. I also want to keep getting better at it, next to people who care about doing it well.`,
        [
          "Name one thing about the work that interests you.",
          "Connect it to something you have really done.",
          "Say what you want to get better at.",
        ],
      ),
      ...(focus === "technical"
        ? [
            open(
              "How do you find the cause when something you built stops working?",
              "First I would find out who is affected and whether undoing the last change stops it. Then I would make the fault happen again, change one thing at a time, and follow the evidence and not my first guess. When it is fixed I would add a check, so the same fault cannot come back quietly.",
              [
                "Stop the harm first",
                "Make it happen again, change one thing at a time",
                "Add a check so it stays fixed",
              ],
            ),
            open(
              "How do you decide whether a piece of work is good enough to release?",
              "I would ask what happens if it is wrong, and who would notice. If it can be undone quickly, I would release it small and watch it. If it touches money or people's data, I would want it tested, reviewed, and a way back agreed before it goes out.",
              [
                "What happens if it is wrong",
                "Release small when it can be undone",
                "Tests, a review and a way back when it cannot",
              ],
            ),
            open(
              "How would you explain a technical choice to someone who is not technical?",
              "I would start with what it means for them: what gets faster, cheaper or safer, and what it costs. Then I would give the two real options in everyday words, and say which one I would pick and why. At the end I would ask them to tell me what they heard, because that shows me what I left unclear.",
              ["What it means for them", "Two options in everyday words, and your pick", "Ask what they heard"],
            ),
          ]
        : [
            open(
              "Tell me about a time you disagreed with someone at work.",
              `I would ask what they are worried about before I say what I think, and repeat it back so they know I heard it. Then I would bring the facts we both trust, and suggest a small test if we still do not agree. Once it is decided, I would back the decision fully.`,
              ["Hear their worry first", "Facts you both trust, or a small test", "Back the decision once it is made"],
            ),
            open(
              "Tell me about something that did not go to plan.",
              `I would tell the people who depend on it early, with what I know and when I will know more. Then I would cut the work down to the part that matters most and finish that. Afterwards I would look at what we missed at the start, and change how we plan the next one.`,
              ["Tell people early", "Save the part that matters most", "Change how the next one is planned"],
            ),
            open(
              "Tell me about a time you had to learn something quickly.",
              `I would pick the one task I need it for and learn only what that task needs. I would find someone who knows it well, show them my first try, and ask what they would do differently. Then I would do it a second time on my own to be sure it stuck.`,
              ["Learn for one real task", "Show a first try to someone who knows", "Do it again on your own"],
            ),
          ]),
      open(
        "What would you do in your first month here?",
        "I would spend the first days listening: to the team, and to the people who use what we make. Then I would take one small thing that has been bothering people and finish it, so I learn how work gets done here. By the end of the month I would like to have shown you what I found and what I would work on next.",
        [
          "Say who you would listen to first.",
          "Pick one small thing you could finish.",
          "Say how you would check it helped.",
        ],
      ),
      open(
        "How do you choose what to do first when everything is urgent?",
        "I would ask what happens to each one if it waits until tomorrow. Whatever hurts a customer or blocks other people goes first. Then I would say out loud what is going to wait, and check with the person who asked for it, so nobody is surprised.",
        ["What happens if each one waits", "Customers and blocked people first", "Say what will wait, and to whom"],
      ),
      open(
        "Tell me about a time you helped someone else do better work.",
        `I would ask them to walk me through how they do it now, because the hard part is often not where I expect it. Then I would work on one real piece with them and let them hold the pen. After that I would step back, and look in again a week later.`,
        ["Ask how they do it now", "One real piece together, in their hands", "Step back, then look in again"],
      ),
      open(
        "What feedback have you had that changed how you work?",
        `I would ask for one example, so I know exactly what to change. Then I would pick one thing to do differently and tell the person I am trying it. A few weeks later I would ask them whether they can see the difference.`,
        ["Ask for one example", "Change one thing, and say so", "Ask later whether it shows"],
      ),
    ];
    // Mostly the person's own work, with at least one question that comes from the job.
    const outside = [...fromJob, ...standing];
    const mine = own.slice(0, Math.max(0, count - (focus === "stories" ? 1 : Math.ceil(count / 3))));
    return [...mine, ...outside.slice(0, count - mine.length)];
  }

  async feedback({ answer, item }: FeedbackInput): Promise<FeedbackResult> {
    const covered = coveredIn(answer);
    const missing = (["did", "result", "problem", "after"] as Part[]).filter((p) => !covered.includes(p));
    const all = sentences(answer);
    const strongest = all
      .filter((s) => DID.test(s))
      .sort((a, b) => Number(/\d/.test(b)) - Number(/\d/.test(a)))
      .slice(0, 2);
    const leftOut = item
      ? sentences(item.body)
          .filter((s) => s.length > 15 && overlap(s, answer) < 0.4)
          .slice(0, 2)
      : [];
    const first = missing[0];
    const change = first
      ? { title: CHANGE[first].title, detail: CHANGE[first].detail }
      : all[0] && !DID.test(all[0]) && all.length > 4
        ? {
            title: "Get to what you did sooner",
            detail: "Your action comes after the background. Try saying it in the first or second sentence.",
          }
        : {
            title: "Say it once more, a little shorter",
            detail: "Everything is there. A shorter version will be easier to remember.",
          };
    return {
      headline:
        missing.length === 0
          ? "You covered every part"
          : covered.length >= 2
            ? `Good start. ${CHANGE[first!].title.toLowerCase().replace(/^./, (c) => c.toUpperCase())}`
            : "You have the beginning of a story",
      covered,
      keep: strongest.length
        ? { title: "You were clear on your own part", detail: "You said what you did, not only what the team did." }
        : { title: "You gave it a go", detail: "The first try is the hardest. The next one builds on it." },
      change,
      better: "",
      leftOut,
      strongest,
      followUp: first ? CHANGE[first].follow : null,
      followUpSay: first ? CHANGE[first].say : "",
    };
  }

  async cues(_title: string, text: string): Promise<CueCard[]> {
    const LABEL: Record<Part, string> = {
      problem: "What happened",
      did: "What you did",
      result: "The result",
      after: "What changed after",
    };
    const cards: CueCard[] = [];
    for (const s of sentences(text)) {
      const plain = s.replace(/[.!?]+$/, "").trim();
      const part: Part = IS.after.test(s)
        ? "after"
        : /\d+\s*%|has not happened|result|in the end/i.test(s)
          ? "result"
          : DID.test(s)
            ? "did"
            : cards.length
              ? "did"
              : "problem";
      const short = plain.replace(/^(?:and|then|so|but|i also|i|we|also)\s+/i, "");
      const pieces = (short.split(/,\s+|\s+(?:and|so|but|because)\s+/)[0] ?? short)
        .split(/\s+/)
        .slice(0, 7)
        .join(" ")
        .replace(DANGLING, "");
      const headline = (pieces.charAt(0).toUpperCase() + pieces.slice(1)).slice(0, 80);
      const same = cards.find((c) => c.label === LABEL[part]);
      const rest = plain.length > pieces.length + 12 ? [plain.slice(0, 140)] : [];
      if (!same) cards.push({ label: LABEL[part], words: headline, details: rest });
      else if (same.details.length < 3) same.details.push(plain.slice(0, 140));
    }
    return cards.slice(0, 4);
  }

  /** Rules cannot write code. Only the sample exercise is known in every language. */
  async recode({ text }: CodeText, language: CodeLanguage): Promise<string | null> {
    return Object.values(SAMPLE_CODE).includes(text) ? SAMPLE_CODE[language] : null;
  }

  async help(ask: HelpAsk): Promise<CallHelp | null> {
    // Rules cannot look at a picture. The sample call always shows the same exercise, so its answer is known.
    if (ask.picture) return ask.sample ? { ...SAMPLE_ANSWER, points: [], basis: "screen", item: null } : null;
    const theirs = ask.lines.filter((l) => l.who !== "me");
    const question =
      [...theirs].reverse().find((l) => mayBeQuestion(l.text))?.text ?? (ask.asked ? theirs.at(-1)?.text : "");
    if (!question) return null;
    const sort = SORTS.find((s) => s.asked.test(question));
    const best = ask.items
      .filter((i) => i.body && i.kind !== "preference")
      .map((i) => ({
        i,
        fit: overlap(question, `${i.title} ${i.body}`) + (sort?.item.test(`${i.kind} ${i.title} ${i.body}`) ? 0.4 : 0),
      }))
      .sort((a, b) => b.fit - a.fit || b.i.body.length - a.i.body.length)[0];
    // "Have you worked with Kafka?" is about Kafka. Another story would be the wrong reminder.
    const names = [...question.matchAll(/(?<=[a-z,] )[A-Z][A-Za-z0-9+#.]*[A-Za-z0-9+#]/g)].map((m) =>
      m[0].toLowerCase(),
    );
    const story = best ? `${best.i.title} ${best.i.body} ${best.i.organisation}`.toLowerCase() : "";
    const unknown = names.length > 0 && !names.some((n) => story.includes(n));
    if (!best || best.fit < 0.35 || unknown) {
      const lines = (ask.cv ?? "")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 20)
        .map((l) => ({ l, fit: overlap(question, l) }))
        .filter((x) => x.fit >= 0.35)
        .sort((a, b) => b.fit - a.fit)
        .slice(0, 3)
        .map((x) => x.l);
      if (lines.length)
        return {
          question,
          basis: "cv",
          item: null,
          points: [],
          say: listed(lines.map((l) => l.slice(0, 230))),
        };
      return {
        question,
        basis: "none",
        item: null,
        points: [],
        say: listed(
          [
            "I'd find out **what a good result looks like**.",
            "Then I'd take **the smallest useful step**.",
            "I'd **check it** before going on.",
          ],
          "I'd start by making sure I understand the problem: what a good result looks like, and who depends on it. Then I'd take the smallest useful step and check it with someone who knows the subject, because a mistake is cheap to put right that early. Once that holds up, I'd go on one step at a time and keep everyone told.",
        ),
      };
    }
    const cards = await this.cues(best.i.title, best.i.body);
    return {
      question,
      basis: "memory",
      item: { id: best.i.id, title: best.i.title },
      points: [],
      say: listed(
        cards.slice(0, 3).map((c) => `**${c.words}**`),
        bold(
          sentences(best.i.body)
            .slice(0, 6)
            .map((t) => t.trim().slice(0, 230))
            .join(" "),
          cards,
        ),
      ),
    };
  }

  async remarks({ lines }: RemarksAsk): Promise<Remarks> {
    const talks: { question: string; answer: string }[] = [];
    for (const l of lines)
      if (l.who !== "me" && mayBeQuestion(l.text)) talks.push({ question: l.text, answer: "" });
      else if (l.who !== "them" && talks.length) talks.at(-1)!.answer += ` ${l.text}`;
    const seen = talks.slice(0, 12).map((t) => ({ ...t, covered: coveredIn(t.answer) }));
    const answered = seen.filter((t) => t.answer.trim());
    const share = (p: Part) => answered.filter((t) => t.covered.includes(p)).length / (answered.length || 1);
    const order: Part[] = ["did", "result", "problem", "after"];
    return {
      headline: !answered.length
        ? "Not enough of your answers was heard to say how they went"
        : answered.every((t) => t.covered.length >= 3)
          ? "Your answers told whole stories"
          : "You answered, and a few stories stopped before the end",
      well: answered.length
        ? order
            .filter((p) => share(p) >= 0.5)
            .slice(0, 2)
            .map((p) => WELL[p])
        : [],
      improve: answered.length
        ? order
            .filter((p) => share(p) < 0.5)
            .slice(0, 2)
            .map((p) => ({ title: CHANGE[p].title, detail: CHANGE[p].detail }))
        : [],
      questions: seen.map((t) => {
        const missing = order.find((p) => !t.covered.includes(p));
        return {
          question: t.question.slice(0, 300),
          note: !t.answer.trim()
            ? "No answer was heard."
            : missing
              ? `Next time: ${CHANGE[missing].title.charAt(0).toLowerCase()}${CHANGE[missing].title.slice(1)}.`
              : "You covered every part.",
          again: t.covered.length < 3,
        };
      }),
    };
  }
}
