import { describe, expect, it } from "vitest";
import { cvSections } from "./cv-sections";

const empty = {
  profile: { name: "", headline: "", summary: " ", location: "" },
  experiences: 0,
  projects: { total: 0, bare: 0 },
  education: 0,
  certifications: 0,
};

describe("cvSections", () => {
  it("counts nothing as done on a blank page", () => {
    const r = cvSections(empty);
    expect(r.done).toBe(0);
    expect(r.percent).toBe(0);
    expect(r.items.map((i) => i.state)).toEqual(["todo", "todo", "empty", "empty", "empty", "empty"]);
  });

  it("flags projects that have nothing to show and words the counts", () => {
    const r = cvSections({ ...empty, experiences: 1, education: 2, projects: { total: 3, bare: 1 } });
    const by = Object.fromEntries(r.items.map((i) => [i.id, i]));
    expect(by.experiences?.note).toBe("1 role");
    expect(by.education?.note).toBe("2 entries");
    expect(by.projects).toMatchObject({ state: "todo", note: "1 project with no photo or link" });
    expect(r.done).toBe(2);
    expect(r.percent).toBe(33);
  });
});
