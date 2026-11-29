import { describe, expect, it } from "vitest";
import { AnswerValue, countingMarks, disagreements, isAnswered, ItemInput, score, type Mark } from "./assessments";
import { codeMark, starterFor, visibleTests, type TestCase } from "./code-task";
import { blankScene, designAnswered, tidyLinks } from "./design-scene";
import { checkRules, flowWaves, mapAnswered, reachable, type SystemMap } from "./system-design";
import { TASK_BLANK } from "./task-blanks";

const tests: TestCase[] = [
  { name: "a", args: "[1]", expected: "1", hidden: false, points: 1 },
  { name: "b", args: "[2]", expected: "2", hidden: true, points: 3 },
];

describe("coding questions", () => {
  it("shares the points by test weight", () => {
    const r = (pass: boolean[]) =>
      tests.map((t, i) => ({ name: t.name, pass: pass[i]!, got: "", error: "", ms: 1, hidden: t.hidden }));
    expect(codeMark(10, tests, r([true, true]))).toBe(10);
    expect(codeMark(10, tests, r([true, false]))).toBe(2.5);
    expect(codeMark(10, tests, r([false, false]))).toBe(0);
  });
  it("needs every test when all weigh nothing", () => {
    const zero = tests.map((t) => ({ ...t, points: 0 }));
    expect(codeMark(5, zero, [{ name: "a", pass: true, got: "", error: "", ms: 1, hidden: false }])).toBe(0);
  });
  it("never shows hidden tests and gives a stub per language", () => {
    expect(visibleTests({ fn: "f", langs: ["python"], starter: {}, tests, timeoutMs: 100 }).map((t) => t.name)).toEqual(
      ["a"],
    );
    expect(starterFor({ fn: "solve", starter: {} }, "python")).toContain("def solve(");
    expect(starterFor({ fn: "solve", starter: { javascript: "// mine" } }, "javascript")).toBe("// mine");
  });
  it("refuses broken settings: no tests, bad JSON, a bad name, duplicate test names", () => {
    const blank = TASK_BLANK.code();
    const ok = { ...blank, prompt: "Write it" };
    expect(ItemInput.safeParse(ok).success).toBe(true);
    const cfg = ok.config as Record<string, unknown>;
    expect(ItemInput.safeParse({ ...ok, config: { ...cfg, tests: [] } }).success).toBe(false);
    expect(ItemInput.safeParse({ ...ok, config: { ...cfg, fn: "1bad" } }).success).toBe(false);
    expect(ItemInput.safeParse({ ...ok, config: { ...cfg, tests: [{ ...tests[0], args: "2, 3" }] } }).success).toBe(
      false,
    );
    expect(ItemInput.safeParse({ ...ok, config: { ...cfg, tests: [tests[0], tests[0]] } }).success).toBe(false);
  });
  it("accepts every task blank once it has a prompt", () => {
    for (const make of Object.values(TASK_BLANK))
      expect(ItemInput.safeParse({ ...make(), prompt: "Do the task" }).success).toBe(true);
  });
});

const MAP: SystemMap = {
  nodes: [
    { id: "c", part: "client", label: "", x: 100, y: 100 },
    { id: "g", part: "gateway", label: "", x: 300, y: 100 },
    { id: "d", part: "database", label: "", x: 500, y: 100 },
    { id: "q", part: "queue", label: "", x: 500, y: 300 },
  ],
  edges: [
    { id: "1", from: "c", to: "g", label: "" },
    { id: "2", from: "g", to: "d", label: "" },
    { id: "3", from: "g", to: "q", label: "" },
  ],
};

describe("system design", () => {
  it("checks parts, forbidden arrows and reachability", () => {
    const out = checkRules(MAP, [
      { kind: "has", part: "queue", min: 1 },
      { kind: "has", part: "cache", min: 1 },
      { kind: "no-edge", from: "client", to: "database" },
      { kind: "path", from: "client", to: "database" },
      { kind: "path", from: "database", to: "client" },
    ]);
    expect(out.map((r) => r.ok)).toEqual([true, false, true, true, false]);
    const direct = { ...MAP, edges: [...MAP.edges, { id: "4", from: "c", to: "d", label: "" }] };
    expect(checkRules(direct, [{ kind: "no-edge", from: "client", to: "database" }])[0]!.ok).toBe(false);
  });
  it("runs a flow wave by wave, fan-outs together, without looping", () => {
    const loop = { ...MAP, edges: [...MAP.edges, { id: "5", from: "d", to: "c", label: "" }] };
    expect(flowWaves(loop, "c").map((w) => w.nodes)).toEqual([["c"], ["g"], ["d", "q"]]);
    expect([...reachable(MAP, "d")]).toEqual(["d"]);
  });
  it("counts a map as answered once two parts are joined", () => {
    expect(mapAnswered(MAP)).toBe(true);
    expect(mapAnswered({ nodes: MAP.nodes.slice(0, 1), edges: [] })).toBe(false);
  });
});

describe("design answers", () => {
  it("drops links to screens that no longer exist", () => {
    const s = blankScene("phone");
    const shape = { id: "x", frame: "f1", kind: "button" as const, link: "gone" } as Parameters<
      typeof tidyLinks
    >[0]["shapes"][number];
    expect(tidyLinks({ ...s, shapes: [shape] }).shapes[0]!.link).toBe("");
    expect(designAnswered({ scene: s })).toBe(false);
    expect(designAnswered({ pins: [{ x: 0.1, y: 0.2, note: "Too small" }] })).toBe(true);
  });
});

describe("answers to task questions", () => {
  it("parses each kind of answer and knows when it is answered", () => {
    const cases: [unknown, boolean][] = [
      [{ code: "x", lang: "python" }, true],
      [{ code: " ", lang: "python" }, false],
      [{ files: { html: "<p>", css: "", js: "" } }, true],
      [{ map: MAP }, true],
      [{ mediaId: null, transcript: "", takes: 0 }, false],
      [{ mediaId: "6a1f5d1e-0c7b-4f2a-9a1b-2c3d4e5f6a7b", transcript: "", takes: 1 }, true],
    ];
    for (const [raw, answered] of cases) {
      const v = AnswerValue.safeParse(raw);
      expect(v.success, JSON.stringify(raw)).toBe(true);
      expect(isAnswered(v.success ? v.data : null)).toBe(answered);
    }
    expect(AnswerValue.safeParse({ code: "x", lang: "ruby" }).success).toBe(false);
  });
});

describe("several reviewers", () => {
  const at = (m: number) => new Date(Date.UTC(2026, 10, 29, 10, m)).toISOString();
  const items = [{ id: "q", points: 10 }];
  const m = (points: number, minute: number, by?: string, source: Mark["source"] = "recruiter"): Mark => ({
    itemId: "q",
    points,
    source,
    at: at(minute),
    ...(by ? { by } : {}),
  });

  it("counts the owner's mark, else the reviewers' average, else the automatic mark", () => {
    expect(countingMarks([m(3, 1, undefined, "auto")], "o@x.co").get("q")!.points).toBe(3);
    expect(
      countingMarks([m(3, 1, undefined, "auto"), m(6, 2, "a@x.co"), m(9, 3, "b@x.co")], "o@x.co").get("q")!.points,
    ).toBe(7.5);
    expect(countingMarks([m(6, 2, "a@x.co"), m(2, 3), m(9, 4, "b@x.co")], "o@x.co").get("q")!.points).toBe(2);
    // A reviewer's newer mark replaces their own older one.
    expect(countingMarks([m(1, 1, "a@x.co"), m(7, 2, "a@x.co")], "o@x.co").get("q")!.points).toBe(7);
    expect(score(items, [m(6, 2, "a@x.co"), m(8, 3, "b@x.co")], "o@x.co")).toMatchObject({
      confirmed: 7,
      complete: true,
    });
  });

  it("asks the owner to decide when reviewers differ by a fifth of the points, until the owner marks again", () => {
    expect(disagreements(items, [m(4, 1), m(9, 2, "a@x.co")], "o@x.co").get("q")).toBe(5);
    expect(disagreements(items, [m(4, 1), m(9, 2, "a@x.co"), m(6, 3)], "o@x.co").size).toBe(0);
    expect(disagreements(items, [m(6, 1, "a@x.co"), m(7, 2, "b@x.co")], "o@x.co").size).toBe(0);
    expect(disagreements(items, [m(2, 1, "a@x.co"), m(8, 2, "b@x.co")], "o@x.co").get("q")).toBe(6);
    // One mark alone is never a disagreement.
    expect(disagreements(items, [m(2, 1, "a@x.co")], "o@x.co").size).toBe(0);
  });
});
