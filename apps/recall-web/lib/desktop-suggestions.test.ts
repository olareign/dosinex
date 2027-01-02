import { describe, expect, it } from "vitest";
import { relatedSuggestions } from "./desktop-suggestions";

describe("desktop suggestions", () => {
  it("offers related roles supported by the selected CV", () => {
    const found = relatedSuggestions(
      "Backend engineer building software services",
      ["Software Engineering", "Finance"],
      ["Senior Backend Engineer", "Accountant", "Frontend Engineer"],
    );
    expect(found.fields).toContain("Backend Development");
    expect(found.roles).toContain("Senior Backend Engineer");
    expect(found.roles).toContain("Software Engineer");
    expect(found.roles).not.toContain("Frontend Engineer");
    expect(found.fields).not.toContain("Finance");
    expect(found.topics).toContain("System design");
  });
  it("uses past calls when no CV is selected", () => {
    expect(relatedSuggestions("", [], ["Product Manager"]).roles).toContain("Product Manager");
  });
  it("does not invent a field without evidence", () => {
    expect(relatedSuggestions("Volunteer at a community garden", ["Finance"], ["Accountant"]).fields).toEqual([]);
  });
});
