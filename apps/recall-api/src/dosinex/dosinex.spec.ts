import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { CvFacts, Item, Page } from "@dosinex/recall";
import { startApp, StubDosinex, type Caller, type Harness } from "../testing/harness.js";

const facts = (id: string, over: Partial<CvFacts> = {}): CvFacts => ({
  id,
  label: id === "main" ? "Main CV" : "Backend engineer",
  jobTitle: "",
  jobCompany: "",
  headline: "Engineer",
  summary: "Builds payment systems.",
  skills: ["Go", "PostgreSQL"],
  roles: [
    {
      id: "r1",
      role: "Backend engineer",
      company: "Kudi Pay",
      from: "2021",
      to: "2025",
      notes: "Looked after payouts",
    },
  ],
  projects: [
    { id: "p1", title: "Seller login", role: "Lead", from: "2023", to: "2024", notes: "One login for the seller app" },
  ],
  certifications: [],
  education: [],
  ...over,
});
const cv = (id: string, name: string, updatedAt = "2026-12-01T00:00:00.000Z") => ({
  id,
  name,
  jobTitle: id === "main" ? "" : "Backend engineer",
  jobCompany: id === "main" ? "" : "Harbour Pay",
  updatedAt,
});

let h: Harness;
let ada: Caller;
let ben: Caller;
let dosinex: StubDosinex;
beforeAll(async () => {
  dosinex = new StubDosinex();
  h = await startApp({ dosinex });
  ada = await h.signIn("ada@example.com");
  ben = await h.signIn("ben@example.com");
});
afterAll(() => h.close());
beforeEach(async () => {
  dosinex.down = false;
  dosinex.reads = [];
  dosinex.lists = {
    "ada@example.com": {
      page: { slug: "ada-obi", name: "Ada Obi" },
      cvs: [cv("main", "Main CV"), cv("v1", "Backend engineer"), cv("v2", "Team lead")],
    },
  };
  dosinex.facts = {
    "ada@example.com": {
      main: facts("main"),
      v1: facts("v1", { jobTitle: "Backend engineer", jobCompany: "Harbour Pay", skills: ["Go", "Redis"] }),
      v2: facts("v2"),
    },
  };
  dosinex.pages = { "ada-obi": facts("page", { label: "Ada Obi" }) };
  for (const who of [ada, ben]) await who.del("/v1/memory");
});
const items = async (who: Caller) => (await who.get<Page<Item>>("/v1/memory/items?pageSize=50")).body.items;

describe("CVs shared from Dosinex", () => {
  it("lists them without reading any (RCL-14)", async () => {
    const { body } = await ada.get("/v1/dosinex/cvs");
    expect(body.cvs.map((c: { name: string }) => c.name)).toEqual(["Main CV", "Backend engineer", "Team lead"]);
    expect(dosinex.reads).toEqual([]);
  });
  it("reads only what was ticked, and counts a fact in two versions once", async () => {
    const r = await ada.post("/v1/dosinex/shares", { ids: ["main", "v1"] });
    expect(r).toMatchObject({ status: 201, body: { added: 5, alreadyKnown: 3 } });
    expect(dosinex.reads).toEqual(["ada@example.com:main", "ada@example.com:v1"]);
    const list = await items(ada);
    expect(list.every((i) => i.state === "waiting" && i.origin === "dosinex")).toBe(true);
    expect(list.filter((i) => i.kind === "role")).toHaveLength(1);
    expect((await ada.get("/v1/dosinex/shares")).body.find((s: { jobCompany: string }) => s.jobCompany)).toMatchObject({
      jobTitle: "Backend engineer",
      jobCompany: "Harbour Pay",
    });
  });
  it("sharing the same CV twice, or twice at once, adds it once", async () => {
    await Promise.all([1, 2].map(() => ada.post("/v1/dosinex/shares", { ids: ["main"] })));
    expect((await ada.get("/v1/dosinex/shares")).body).toHaveLength(1);
    expect(await items(ada)).toHaveLength(4);
  });
  it("answers 404 for a version that is gone or belongs to someone else, and adds nothing", async () => {
    expect((await ada.post("/v1/dosinex/shares", { ids: ["main", "deleted"] })).status).toBe(404);
    expect((await ben.post("/v1/dosinex/shares", { ids: ["v1"] })).status).toBe(404);
    expect(await items(ada)).toEqual([]);
  });
  it("shows what is new when a shared CV changes, and leaves kept items alone", async () => {
    await ada.post("/v1/dosinex/shares", { ids: ["main"] });
    const [share] = (await ada.get("/v1/dosinex/shares")).body;
    dosinex.lists["ada@example.com"]!.cvs[0]!.updatedAt = new Date(Date.now() + 60_000).toISOString();
    dosinex.facts["ada@example.com"]!.main = facts("main", { skills: ["Go", "PostgreSQL", "Kafka"] });
    expect((await ada.get("/v1/dosinex/cvs")).body.cvs[0]).toMatchObject({ shared: true, changed: true });
    expect((await ben.post(`/v1/dosinex/shares/${share.id}/refresh`)).status).toBe(404);
    expect((await ada.post(`/v1/dosinex/shares/${share.id}/refresh`)).body).toMatchObject({ added: 1 });
  });
  it("stops at once when sharing is turned off; the person decides about what was kept (RCL-16)", async () => {
    await ada.post("/v1/dosinex/shares", { ids: ["main"] });
    const [share] = (await ada.get("/v1/dosinex/shares")).body;
    expect((await ben.del(`/v1/dosinex/shares/${share.id}`)).status).toBe(404);
    expect((await ada.del(`/v1/dosinex/shares/${share.id}`)).status).toBe(204);
    expect(await items(ada)).toHaveLength(4);
    dosinex.reads = [];
    expect((await ada.post(`/v1/dosinex/shares/${share.id}/refresh`)).status).toBe(404);
    expect(dosinex.reads).toEqual([]);
    await ada.del("/v1/memory");
    await ada.post("/v1/dosinex/shares", { ids: ["main"] });
    const [again] = (await ada.get("/v1/dosinex/shares")).body;
    await ada.del(`/v1/dosinex/shares/${again.id}?forget=true`);
    expect(await items(ada)).toEqual([]);
  });
  it("says so when Dosinex cannot be reached", async () => {
    dosinex.down = true;
    expect((await ada.get("/v1/dosinex/cvs")).body).toMatchObject({ reachable: false, cvs: [] });
    expect(await ada.post("/v1/dosinex/shares", { ids: ["main"] })).toMatchObject({
      status: 503,
      body: { message: expect.stringMatching(/Try again/) },
    });
  });
});

describe("a page address", () => {
  it("reads the published page after the person says it is about them (RCL-15)", async () => {
    expect((await ben.post("/v1/dosinex/page", { address: "dosinex.com/ada-obi" })).body.fields.aboutMe).toMatch(
      /Tick/,
    );
    expect(dosinex.reads).toEqual([]);
    expect(await ben.post("/v1/dosinex/page", { address: "https://dosinex.com/ada-obi", aboutMe: true })).toMatchObject(
      { status: 201, body: { added: 4 } },
    );
    expect(dosinex.reads).toEqual(["page:ada-obi"]);
  });
  it("refuses other websites without asking anyone, and says when a page is not published", async () => {
    expect(
      (await ben.post("/v1/dosinex/page", { address: "https://example.com/ada-obi", aboutMe: true })).body.fields
        .address,
    ).toBeTruthy();
    expect(dosinex.reads).toEqual([]);
    expect((await ben.post("/v1/dosinex/page", { address: "nobody-here", aboutMe: true })).status).toBe(404);
  });
});
