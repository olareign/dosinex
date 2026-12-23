import { describe, expect, it } from "vitest";
import { AnswerInput, PageInput, pageNameFrom, PasteInput, PracticeInput } from "./contracts.js";

describe("pageNameFrom", () => {
  it.each([
    ["tobi-ade", "tobi-ade"],
    ["https://dosinex.com/tobi-ade", "tobi-ade"],
    ["dosinex.com/tobi-ade/cv?x=1", "tobi-ade"],
    ["Tobi-Ade.dosinex.com", "tobi-ade"],
    ["https://www.dosinex.com/tobi-ade", "tobi-ade"],
  ])("reads %s", (address, name) => expect(pageNameFrom(address)).toBe(name));
  it.each([
    "https://example.com/tobi-ade",
    "http://169.254.169.254/latest",
    "https://dosinex.com.evil.io/tobi",
    "https://evil.io/dosinex.com/tobi",
    "https://dosinex.com@evil.io/tobi",
    "file:///etc/passwd",
    "https://dosinex.com/",
    "a b",
    "../x",
    "",
  ])("refuses %s", (address) => expect(pageNameFrom(address)).toBeNull());
});

describe("inputs", () => {
  it("says what to do about a short paste, a missing tick and an empty answer", () => {
    expect(PasteInput.safeParse({ text: "hi" }).error?.issues[0]?.message).toMatch(/too short/);
    expect(PageInput.safeParse({ address: "tobi", aboutMe: false }).error?.issues[0]?.message).toMatch(/Tick the box/);
    expect(AnswerInput.safeParse({ key: "k".repeat(10), text: "um", how: "typed" }).success).toBe(false);
  });
  it("allows only 3, 5 or 8 questions", () => {
    const base = { key: "k".repeat(10), jobTitle: "Engineer" };
    expect(PracticeInput.parse({ ...base, count: "8" }).count).toBe(8);
    expect(PracticeInput.safeParse({ ...base, count: 50 }).success).toBe(false);
  });
});
