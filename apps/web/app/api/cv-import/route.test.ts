import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cvModel } from "@/content/cv";
import { PublishableSite } from "@/content/schemas";
import { CV_LAYOUTS } from "@/lib/cv-layouts";
import { renderCv } from "@/lib/cv-pdf";
import { pictureOnlyCv, surnameFirstCv } from "@/test/cv-fixtures";

const state = vi.hoisted(() => ({
  email: "ada@example.com" as string | null,
  slug: "ada-obi" as string | null,
  allowed: true,
  pictureAllowed: true,
  canReadPictures: true,
  textAnswer: null as unknown,
  pdfAnswer: null as unknown,
}));
vi.mock("@/lib/auth", () => ({ auth: async () => (state.email ? { user: { email: state.email } } : null) }));
vi.mock("@/lib/accounts", () => ({ getUserRecord: async () => (state.slug ? { slug: state.slug } : null) }));
vi.mock("@/lib/ratelimit", () => ({
  allowCvImport: async () => state.allowed,
  allowCvPictureRead: async () => state.pictureAllowed,
}));
// The AI engines are stood in for: these tests are about what the route does with an answer, or without one.
vi.mock("@/lib/cv-import/ai", () => ({
  aiReadText: async () => state.textAnswer,
  aiReadPdf: async () => state.pdfAnswer,
  canReadPictures: () => state.canReadPictures,
}));

const { POST } = await import("./route");

const post = (file?: File | string) => {
  const form = new FormData();
  if (file !== undefined) form.set("cv", file);
  return POST(new Request("https://dosinex.example/api/cv-import", { method: "POST", body: form }));
};
const pdfFile = (bytes: BlobPart, name = "cv.pdf") => new File([bytes], name, { type: "application/pdf" });

beforeEach(() => {
  state.email = "ada@example.com";
  state.slug = "ada-obi";
  state.allowed = true;
  state.pictureAllowed = true;
  state.canReadPictures = true;
  state.textAnswer = null;
  state.pdfAnswer = null;
});

describe("POST /api/cv-import", () => {
  it("reads a real CV and returns what it found, without saving anything", async () => {
    const file = JSON.parse(readFileSync("seed/abdulrasaq.json", "utf8")) as { site: object };
    const site = PublishableSite.parse({ ...file.site, updatedAt: "2026-10-21T00:00:00.000Z" });
    const pdf = await renderCv(cvModel(site, "https://dosinex.example/x"), "modern", CV_LAYOUTS.modern);

    const res = await post(pdfFile(new Uint8Array(pdf)));
    expect(res.status).toBe(200);
    const { cv } = await res.json();
    expect(cv.name).toBe(site.profile.name);
    expect(cv.experiences.length).toBe(site.experiences.length);
  }, 60_000);

  it("needs a signed-in owner", async () => {
    state.email = null;
    expect((await post(pdfFile("%PDF-1.7"))).status).toBe(401);
    state.email = "ada@example.com";
    state.slug = null;
    expect((await post(pdfFile("%PDF-1.7"))).status).toBe(401);
  });

  it("slows down someone who imports too often", async () => {
    state.allowed = false;
    expect((await post(pdfFile("%PDF-1.7"))).status).toBe(429);
  });

  it("explains each way a file can be refused", async () => {
    expect((await post()).status).toBe(400);
    expect((await post("not a file")).status).toBe(400);
    const notPdf = await post(pdfFile("hello world, this is plain text"));
    expect(notPdf.status).toBe(422);
    expect((await notPdf.json()).error).toContain("not a PDF");
    expect((await post(pdfFile(new Uint8Array(4 * 1024 * 1024 + 1)))).status).toBe(413);
    expect((await post(pdfFile(new Uint8Array()))).status).toBe(400);
  });

  it("keeps what the AI read only where the CV backs it up, and marks the boxes to check", async () => {
    state.textAnswer = {
      name: "Emeka J. Okonkwo",
      headline: "Chief Bridge Designer",
      location: "Okonkwo, Emeka J.",
      summary: "",
      experiences: [
        {
          role: "Senior Structural Engineer",
          company: "Rivers State Ministry of Works",
          startYear: "2018",
          endYear: "",
          notes: "Designed 14 bridges and culverts.",
        },
      ],
      education: [],
      certifications: [],
    };
    const res = await post(pdfFile(await surnameFirstCv()));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("ai");
    expect(body.cv.name).toBe("Emeka J. Okonkwo");
    expect(body.cv.headline).toBe("Structural Engineer"); // the invented title is dropped for what the CV says
    expect(body.cv.location).toBe("Port Harcourt, Rivers State"); // never the name
    expect(body.cv.email).toBe("emeka.okonkwo@example.com");
    expect(body.cv.experiences[0].company).toBe("Rivers State Ministry of Works");
    expect(body.checks).toEqual(expect.arrayContaining(["headline", "location"]));
  }, 30_000);

  it("reads a CV that is only a picture with AI, and every detail asks for a look", async () => {
    state.pdfAnswer = {
      name: "Chidi Okafor",
      headline: "Civil Engineer",
      location: "Abuja, Nigeria",
      summary: "",
      email: "chidi.okafor@example.com",
      phone: "+234 809 111 2233",
      experiences: [
        { role: "Site Engineer", company: "Awka Civil Works", startYear: "2017", endYear: "2021", notes: "" },
      ],
      education: [],
      certifications: [],
    };
    const res = await post(pdfFile(await pictureOnlyCv()));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("image");
    expect(body.cv).toMatchObject({ name: "Chidi Okafor", email: "chidi.okafor@example.com" });
    expect(body.checks).toEqual(expect.arrayContaining(["name", "location"]));
  }, 30_000);

  it("explains when a picture CV cannot be read: switched off, today's reads used, or the read failed", async () => {
    const picture = await pictureOnlyCv();
    state.canReadPictures = false;
    const off = await post(pdfFile(picture));
    expect(off.status).toBe(422);
    expect((await off.json()).error).toContain("scan or a picture");
    state.canReadPictures = true;
    state.pictureAllowed = false;
    const used = await post(pdfFile(picture));
    expect(used.status).toBe(429);
    expect((await used.json()).error).toContain("today's picture reads");
    state.pictureAllowed = true;
    state.pdfAnswer = null;
    expect((await post(pdfFile(picture))).status).toBe(422);
  }, 30_000);
});
