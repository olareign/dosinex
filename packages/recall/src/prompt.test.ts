import { expect, it } from "vitest";
import { CAREER_PROMPT } from "./prompt.js";

it("asks for one box to copy, and holds no box marks of its own that would break it", () => {
  expect(CAREER_PROMPT).toContain("inside one code block");
  expect(CAREER_PROMPT).not.toContain("```");
  expect(CAREER_PROMPT.match(/^## \d\. /gm)).toHaveLength(5);
});
