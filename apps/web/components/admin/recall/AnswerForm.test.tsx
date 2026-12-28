import { DEFAULT_RECALL_SETTINGS } from "@dosinex/recall/admin";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AnswerForm } from "./AnswerForm";
import { fromDraft, toDraft } from "./SettingsForm";

vi.mock("@/app/(platform)/admin/recall-actions", () => ({
  saveRecallSettingsAction: vi.fn(),
  tryRecallAnswerAction: vi.fn(),
}));

describe("AI for live answers", () => {
  const html = renderToStaticMarkup(
    <AnswerForm saved={{ ...DEFAULT_RECALL_SETTINGS, answers: "expert" }} version={1} />,
  );
  it("offers five choices with their cost, and marks the one in use", () => {
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html).toMatch(/checked="" value="expert"|value="expert" checked=""/);
    expect(html).toContain("$0.36");
    expect(html).toContain("for a full Bronze pass");
  });
  it("says what the marked one does, what to watch out for, and lets the admin try it", () => {
    expect(html).toContain("What people notice");
    expect(html).toContain("Watch out for");
    expect(html).toContain("Opus 5.6");
    expect(html).toContain("Question to try");
  });
  it("keeps the choice when prices or features are saved on the other page", () => {
    const saved = { ...DEFAULT_RECALL_SETTINGS, answers: "light" as const };
    expect(fromDraft(saved, toDraft(saved)).data?.answers).toBe("light");
  });
});
