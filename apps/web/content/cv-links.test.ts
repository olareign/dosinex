import { describe, expect, it } from "vitest";
import { displayUrl, cvModel } from "./cv";
import { DEMO_PEOPLE } from "./demo-seed";
import { Site } from "./schemas";

describe("links on the CV", () => {
  it("carries a project's website and a certificate's file, and leaves them off when there are none", () => {
    const base = Site.parse({ ...DEMO_PEOPLE[0]!.site, updatedAt: "2026-01-01T00:00:00.000Z" });
    const site = {
      ...base,
      projects: [
        { ...base.projects[0]!, websiteUrl: "https://www.example.com/pay/" },
        { ...base.projects[0]!, id: "other", title: "No link", websiteUrl: undefined },
      ],
      certifications: [{ ...base.certifications[0]!, fileUrl: "https://files.example.com/cert.pdf" }],
    };
    const cv = cvModel(site, "https://dosinex.com/x");
    expect(cv.projects[0]!.url).toBe("https://www.example.com/pay/");
    expect(cv.projects[1]!.url).toBeUndefined();
    expect(cv.certifications[0]!.fileUrl).toBe("https://files.example.com/cert.pdf");
  });

  it("prints a website without the scheme, www or trailing slash", () => {
    expect(displayUrl("https://www.example.com/pay/")).toBe("example.com/pay");
  });
});
