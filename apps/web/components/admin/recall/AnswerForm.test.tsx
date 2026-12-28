import { DEFAULT_RECALL_SETTINGS } from "@dosinex/recall/admin";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AnswerForm } from "./AnswerForm";
import { fromDraft, toDraft } from "./SettingsForm";

vi.mock("@/app/(platform)/admin/recall-actions", () => ({ saveRecallSettingsAction: vi.fn() }));

describe("AI for live answers", () => {
  const html = renderToStaticMarkup(
    <AnswerForm saved={{ ...DEFAULT_RECALL_SETTINGS, answers: "expert" }} version={1} />,
  );
  it("offers five choices with their cost, and marks the one in use", () => {
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html).toMatch(/checked="" value="expert"|value="expert" checked=""/);
    expect(html).toContain("$0.36");
    expect(html).toContain("A full Bronze pass");
  });
  it("keeps the choice when prices or features are saved on the other page", () => {
    const saved = { ...DEFAULT_RECALL_SETTINGS, answers: "light" as const };
    expect(fromDraft(saved, toDraft(saved)).data?.answers).toBe("light");
  });
});
