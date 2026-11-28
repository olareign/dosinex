import { describe, expect, it } from "vitest";
import { ItemInput } from "./assessments";
import { parsePlainQuestions, templateFor, TEMPLATES } from "./assessment-templates";

describe("profession templates", () => {
  it("only contain questions the builder accepts", () => {
    for (const t of TEMPLATES) {
      for (const it of t.items) expect(ItemInput.safeParse(it).success, `${t.id}: ${it.prompt}`).toBe(true);
    }
  });

  it("picks a template from the role and falls back to general", () => {
    expect(templateFor("Chartered accountant, IFRS").id).toBe("accountant");
    expect(templateFor("Registered nurse, ICU").id).toBe("nurse");
    expect(templateFor("Astronaut").id).toBe("general");
  });
});

describe("plain import", () => {
  it("reads options and the starred correct one", () => {
    const [q] = parsePlainQuestions(
      "Which statement shows cash flows?\n- Profit or loss\n* - Cash flows\n- Financial position",
    );
    expect(q).toMatchObject({
      kind: "single",
      prompt: "Which statement shows cash flows?",
      options: ["Profit or loss", "Cash flows", "Financial position"],
      answerKey: { options: [1] },
    });
  });

  it("makes multiple choice when several are starred, and a long answer when there are no options", () => {
    const [m, l] = parsePlainQuestions("Pick two\n* A) Red\n* B) Blue\nC) Green\n\nExplain your approach.");
    expect(m).toMatchObject({ kind: "multi", answerKey: { options: [0, 1] } });
    expect(l).toMatchObject({ kind: "long", prompt: "Explain your approach." });
  });

  it("ignores empty input", () => {
    expect(parsePlainQuestions("  \n\n ")).toEqual([]);
  });
});
