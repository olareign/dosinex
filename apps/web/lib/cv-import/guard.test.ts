import { describe, expect, it } from "vitest";
import { groundedIn, mergeCv, redact, type AiCv } from "./guard";
import type { ImportedCv } from "./parse";

const NOW = new Date("2026-12-06T00:00:00.000Z");

const SOURCE = `Engr. OKONKWO, Emeka J.
Structural Engineer, MNSE
Port Harcourt, Rivers State
CAREER OBJECTIVE
To deliver safe, economical structures for public and private clients.
PROFESSIONAL EXPERIENCE
Rivers State Ministry of Works, Port Harcourt
Senior Structural Engineer 2018 – Date
Designed 14 bridges and culverts.
ACADEMIC QUALIFICATIONS
B.Eng Civil Engineering – Rivers State University (2012)
B A C K E N D   E N G I N E E R`;

const rules = (over: Partial<ImportedCv> = {}): ImportedCv => ({
  name: "Emeka J. Okonkwo",
  headline: "Structural Engineer",
  email: "emeka@example.com",
  phone: "+2348031234567",
  location: "Port Harcourt, Rivers State",
  summary: "To deliver safe, economical structures for public and private clients.",
  yearsExperience: "8",
  experiences: [{ role: "Senior Structural Engineer", company: "", startYear: "2018", endYear: "", notes: "" }],
  education: [],
  certifications: [],
  ...over,
});

const ai = (over: Partial<AiCv> = {}): AiCv => ({
  name: "Emeka J. Okonkwo",
  headline: "Structural Engineer",
  location: "Port Harcourt, Rivers State",
  summary: "To deliver safe, economical structures for public and private clients.",
  experiences: [
    {
      role: "Senior Structural Engineer",
      company: "Rivers State Ministry of Works",
      startYear: "2018",
      endYear: "",
      notes: "Designed 14 bridges and culverts.",
    },
  ],
  education: [
    {
      qualification: "B.Eng Civil Engineering",
      institution: "Rivers State University",
      startYear: "",
      endYear: "2012",
    },
  ],
  certifications: [],
  ...over,
});

describe("redact", () => {
  it("takes out email addresses, phone numbers and links before anything leaves the server", () => {
    const out = redact(
      "ada@example.com | +234 803 555 0101 | 08031234567 | linkedin.com/in/ada | https://ada.dev/work\nAccountant",
    );
    expect(out).not.toMatch(/ada@|555|0803123|linkedin|ada\.dev/);
    expect(out).toContain("Accountant");
  });

  it("leaves dates and other numbers alone", () => {
    expect(redact("Site Engineer 2017 - 2021 | crew of 40 | 6.2 km")).toBe(
      "Site Engineer 2017 - 2021 | crew of 40 | 6.2 km",
    );
  });
});

describe("groundedIn", () => {
  const real = groundedIn(SOURCE);

  it("accepts what the CV says, however the AI tidied the spacing, capitals or order", () => {
    expect(real("Emeka J. Okonkwo")).toBe(true);
    expect(real("Rivers State Ministry of Works")).toBe(true);
    expect(real("BACKEND ENGINEER")).toBe(true);
    expect(real("Designed 14 bridges and culverts")).toBe(true);
  });

  it("refuses what the CV does not say", () => {
    expect(real("Julius Berger Nigeria")).toBe(false);
    expect(real("MSc Structural Engineering")).toBe(false);
    expect(real("Led a team of 200 engineers across West Africa on 40 bridges")).toBe(false);
    // Short made-up words hidden inside longer real ones ("art" in "structures") do not count.
    expect(real("Art Director")).toBe(false);
  });
});

describe("mergeCv", () => {
  it("keeps the AI's answer when the CV backs it up, and the contact details our own code read", () => {
    const out = mergeCv(rules(), ai(), SOURCE, NOW);
    expect(out.source).toBe("ai");
    expect(out.cv.experiences[0]).toMatchObject({ company: "Rivers State Ministry of Works", startYear: "2018" });
    expect(out.cv.email).toBe("emeka@example.com");
    expect(out.cv.phone).toBe("+2348031234567");
    expect(out.checks).toEqual([]);
  });

  it("drops anything the AI invented, and falls back to what the rules read", () => {
    const out = mergeCv(
      rules(),
      ai({
        headline: "Chief Bridge Designer, West Africa",
        experiences: [{ role: "Director", company: "Julius Berger", startYear: "2010", endYear: "2015", notes: "" }],
      }),
      SOURCE,
      NOW,
    );
    expect(out.cv.headline).toBe("Structural Engineer");
    expect(out.checks).toContain("headline");
    expect(out.cv.experiences).toEqual(rules().experiences);
  });

  it("never puts the person's name in the location box", () => {
    const out = mergeCv(rules({ location: "" }), ai({ location: "Okonkwo, Emeka J." }), SOURCE, NOW);
    expect(out.cv.location).toBe("");
    expect(out.checks).toContain("location");
  });

  it("cleans a name the AI copied with its title, and never uses the name as the headline", () => {
    const out = mergeCv(
      rules({ name: "", headline: "" }),
      ai({ name: "Engr. OKONKWO, Emeka J.", headline: "Emeka J. Okonkwo" }),
      SOURCE,
      NOW,
    );
    expect(out.cv.name).toBe("Emeka J. Okonkwo");
    expect(out.cv.headline).toBe("");
  });

  it("refuses years that are not real, puts reversed years in order and marks the entry", () => {
    const out = mergeCv(
      rules({ experiences: [] }),
      ai({
        experiences: [
          {
            role: "Senior Structural Engineer",
            company: "Rivers State Ministry of Works",
            startYear: "2018",
            endYear: "",
            notes: "",
          },
        ],
        education: [
          {
            qualification: "B.Eng Civil Engineering",
            institution: "Rivers State University",
            startYear: "2012",
            endYear: "1066",
          },
        ],
      }),
      SOURCE,
      NOW,
    );
    expect(out.cv.education[0]).toMatchObject({ startYear: "2012", endYear: "" });
    const swapped = mergeCv(
      rules({ experiences: [] }),
      ai({
        experiences: [
          {
            role: "Senior Structural Engineer",
            company: "Rivers State Ministry of Works",
            startYear: "2018",
            endYear: "2012",
            notes: "",
          },
        ],
      }),
      `${SOURCE}\n2012`,
      NOW,
    );
    expect(swapped.cv.experiences[0]).toMatchObject({ startYear: "2012", endYear: "2018" });
    expect(swapped.checks).toContain("experiences.0");
  });

  it("marks a box where the AI and the rules disagree", () => {
    const out = mergeCv(
      rules({ headline: "Structural Engineer" }),
      ai({ headline: "B A C K E N D   E N G I N E E R" }),
      SOURCE,
      NOW,
    );
    expect(out.checks).toContain("headline");
  });

  it("uses the rules alone when there is no AI answer", () => {
    const out = mergeCv(rules(), null, SOURCE, NOW);
    expect(out.source).toBe("rules");
    expect(out.cv.name).toBe("Emeka J. Okonkwo");
    expect(out.checks).toContain("experiences.0"); // no company was found
  });

  it("asks for a look at every detail of a CV that was only a picture, and checks its contact details", () => {
    const empty = rules({ name: "", headline: "", email: "", phone: "", location: "", summary: "", experiences: [] });
    const out = mergeCv(empty, { ...ai(), email: "not an email", phone: "+234 803 555 0101" }, null, NOW);
    expect(out.source).toBe("image");
    expect(out.cv.email).toBe("");
    expect(out.cv.phone).toBe("+234 803 555 0101");
    expect(out.checks).toEqual(expect.arrayContaining(["name", "headline", "location", "phone"]));
  });
});
