import { type ExecutionContext, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { beforeAll, describe, expect, it } from "vitest";
import { signRecallHandoff } from "@dosinex/shared/recall-token";
import type { AppConfig } from "../config/app-config.js";
import { testDb } from "../testing/pg.js";
import { RecallGuard } from "./recall.module.js";
import { RecallService } from "./recall.service.js";

const site = (status: string) => ({
  profile: {
    name: "Ada Obi",
    headline: "Engineer",
    summary: "Builds things.",
    phone: "0803 SECRET",
    publicEmail: "secret@x.co",
    private: { dateOfBirth: "SECRET" },
  },
  competencies: ["Go"],
  experiences: [
    { id: "e1", role: "Engineer", company: "Kudi", startYear: 2021, endYear: 2025, notes: "Payouts" },
    { id: "e2", role: "Intern", company: "Lane", startYear: 2020 },
  ],
  projects: [{ id: "p1", title: "Login", role: "Lead", scope: "One login", startYear: 2023, client: "SECRET client" }],
  referees: [{ id: "r1", name: "SECRET" }],
  settings: { status },
});
const overlay = {
  headline: "Backend engineer",
  summary: "For Harbour.",
  competencies: ["Redis"],
  experiences: [
    { id: "e1", notes: "Only payouts" },
    { id: "gone", notes: "" },
  ],
  projects: [],
  certifications: [],
};

let s: RecallService;
beforeAll(async () => {
  const db = await testDb();
  for (const [slug, email, status, live] of [
    ["ada", "ada@x.co", "published", true],
    ["ben", "ben@x.co", "draft", false],
    ["sus", "sus@x.co", "suspended", true],
  ] as const) {
    await db.query(
      "insert into users (id, email, slug, role, name, created_at) values ($1, $2, $1, 'engineer', 'Name', now())",
      [slug, email],
    );
    const doc = JSON.stringify(site(status));
    await db.query(
      "insert into sites (slug, draft, published, draft_updated_at, published_at) values ($1, $2::jsonb, $3::jsonb, now(), $4)",
      [slug, doc, live ? doc : null, live ? new Date().toISOString() : null],
    );
  }
  await db.query(
    "insert into tailored_cvs (id, slug, slot, name, job_title, job_company, overlay, created_at, updated_at) values ('v1', 'ada', 1, 'Backend', 'Backend engineer', 'Harbour', $1::jsonb, now(), now())",
    [JSON.stringify(overlay)],
  );
  s = new RecallService(db);
  // Starting a database takes longer when every suite runs at once.
}, 60_000);

describe("CVs for Recall", () => {
  it("lists a person's own CVs by name only", async () => {
    const r = await s.list("ada@x.co");
    expect(r.cvs.map((c) => c.id)).toEqual(["main", "v1"]);
    expect(JSON.stringify(r)).not.toMatch(/Payouts|Engineer"/);
    expect(await s.list("nobody@x.co")).toEqual({ page: null, cvs: [] });
  });
  it("sends career facts and never contact, private or referee details", async () => {
    const cv = await s.cv("ada@x.co", "main");
    expect(cv?.roles).toHaveLength(2);
    expect(cv?.roles[1]).toMatchObject({ from: "2020", to: "" });
    expect(JSON.stringify([cv, await s.published("ada")])).not.toMatch(/SECRET|secret@/);
  });
  it("applies a version: its words, and only what it lists", async () => {
    expect(await s.cv("ada@x.co", "v1")).toMatchObject({
      jobCompany: "Harbour",
      skills: ["Redis"],
      projects: [],
      roles: [{ id: "e1", notes: "Only payouts" }],
    });
  });
  it("does not find someone else's version, an unpublished page or a suspended one", async () => {
    expect(await s.cv("ben@x.co", "v1")).toBeNull();
    expect(await s.published("ada")).not.toBeNull();
    expect(await s.published("ben")).toBeNull();
    expect(await s.published("sus")).toBeNull();
  });
});

describe("who may ask", () => {
  const go = (secret: string | undefined, token: string) => {
    const guard = new RecallGuard({ env: { RECALL_SHARED_SECRET: secret } } as unknown as AppConfig);
    return () =>
      guard.canActivate({
        switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: `Bearer ${token}` } }) }),
      } as unknown as ExecutionContext);
  };
  it("is off without the shared secret, and refuses any other token", () => {
    const secret = "s".repeat(40);
    expect(go(undefined, "x.y")).toThrow(NotFoundException);
    expect(go(secret, "")).toThrow(UnauthorizedException);
    expect(go(secret, signRecallHandoff({ email: "ada@x.co", name: "", state: "s", secret }))).toThrow(
      UnauthorizedException,
    );
  });
});
