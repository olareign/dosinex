import { describe, expect, it } from "vitest";
import { plainCv, splitNameCv, surnameFirstCv, twoColumnCv } from "@/test/cv-fixtures";
import { parseCv } from "./parse";
import { pdfLayout } from "./pdf-text";

/*
 * CVs laid out the way people's real ones are, read end to end without AI: the reader and the rules on their own must
 * put every detail in the right box. Each case is a layout users reported going wrong.
 */

const NOW = new Date("2026-12-06T00:00:00.000Z");
const read = async (bytes: Uint8Array) => {
  const layout = await pdfLayout(bytes);
  return parseCv(
    layout.lines.map((l) => l.text),
    NOW,
    layout.lines.map((l) => l.size),
  );
};

describe("reading designed CVs without AI", () => {
  it("reads a two-column Canva design column by column, with the sidebar's contact details", async () => {
    const cv = await read(await twoColumnCv());
    expect(cv).toMatchObject({
      name: "Chidi Okafor",
      headline: "Civil Engineer",
      location: "Abuja, Nigeria",
      email: "chidi.okafor@example.com",
      phone: "+234 809 111 2233",
    });
    expect(cv.summary).toMatch(/^Civil engineer with nine years/);
    expect(cv.experiences.map((e) => [e.role, e.company, e.startYear, e.endYear])).toEqual([
      ["Lead Site Engineer", "Enugu State Roads", "2021", ""],
      ["Site Engineer", "Awka Civil Works", "2017", "2021"],
    ]);
  }, 30_000);

  it("joins a name set in two big lines and reads letter-spaced headings", async () => {
    const cv = await read(await splitNameCv());
    expect(cv).toMatchObject({ name: "Tolulope Bankole", headline: "Backend Engineer", location: "Ibadan, Oyo State" });
    expect(cv.experiences.map((e) => [e.role, e.company])).toEqual([
      ["Backend Engineer", "Kudi Payments"],
      ["Software Developer", "Logistics Co"],
    ]);
    expect(cv.education[0]).toMatchObject({ qualification: "B.Sc Computer Science", startYear: "2015" });
  }, 30_000);

  it("never puts the name in the location box (Engr. SURNAME, First)", async () => {
    const cv = await read(await surnameFirstCv());
    expect(cv.name).toBe("Emeka J. Okonkwo");
    expect(cv.location).toBe("Port Harcourt, Rivers State");
    expect(cv.headline).toBe("Structural Engineer");
    expect(cv.experiences[0]).toMatchObject({
      role: "Senior Structural Engineer",
      company: "Rivers State Ministry of Works, Port Harcourt",
      startYear: "2018",
      endYear: "",
    });
  }, 30_000);

  it("splits a certificate from the body that awarded it", async () => {
    const cv = await read(await plainCv());
    expect(cv.certifications).toEqual([
      { title: "ACA", issuer: "Institute of Chartered Accountants of Nigeria", year: "2019" },
    ]);
  }, 30_000);
});
