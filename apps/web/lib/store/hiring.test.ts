import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { testDb } from "@/test/pg";
import { hiringStore, type HiringStore } from "./hiring";

/* Roles, pipelines and assessments against a real Postgres (PGlite) with every migration applied. */

type Db = Awaited<ReturnType<typeof testDb>>;
let db: Db;
let store: HiringStore;

const NOW = new Date("2026-12-01T09:00:00.000Z");
const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
const KEMI = "kemi@northstar.example";
const OTHER = "other@agency.example";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeAll(async () => {
  db = await testDb();
  store = hiringStore(() => db);
});
afterAll(async () => {
  await db.raw.close();
});
beforeEach(async () => {
  await db.query(
    "truncate roles, role_members, role_events, assessments, assessment_items, assessment_invites, assessment_answers, assessment_marks, assessment_events, assessment_files, recruiters, sites cascade",
  );
  for (const email of [KEMI, OTHER]) {
    await db.query(
      "insert into recruiters (email, name, company, created_at, trial_until) values ($1, 'R', 'Co', $2, $3)",
      [email, NOW.toISOString(), later(14 * 24 * 60).toISOString()],
    );
  }
  for (const slug of ["ngozi", "kunle", "amaka", "ife", "tunde", "bisi"]) {
    await db.query("insert into sites (slug, draft, draft_updated_at) values ($1, '{}', $2)", [
      slug,
      NOW.toISOString(),
    ]);
  }
});

const role = () => store.createRole(KEMI, uuid(1), { title: "Finance manager", place: "Abuja", brief: "IFRS" }, NOW);
const assessment = async () => {
  await role();
  return store.createAssessment(
    KEMI,
    uuid(1),
    { id: uuid(10), title: "IFRS check", instructions: "", timeLimitMin: 45, passMark: 60, onePerScreen: true },
    NOW,
  );
};
const choice = {
  section: "",
  kind: "single" as const,
  prompt: "Pick one",
  options: ["A", "B"],
  answerKey: { options: [1] },
  guide: [],
  points: 5,
};

describe("roles and pipeline", () => {
  it("keeps a recruiter's roles to that recruiter: another account finds nothing", async () => {
    await role();
    expect(await store.getRole(KEMI, uuid(1))).not.toBeNull();
    expect(await store.getRole(OTHER, uuid(1))).toBeNull();
    expect(await store.listRoles(OTHER)).toEqual([]);
    expect(await store.addMember(OTHER, uuid(1), "ngozi", "saved", "", NOW)).toBe(false);
    expect(await store.moveMember(OTHER, uuid(1), "ngozi", "hired", NOW)).toBe(false);
  });

  it("adds a person once, counts them by stage, and records every move", async () => {
    await role();
    expect(await store.addMember(KEMI, uuid(1), "ngozi", "saved", "", NOW)).toBe("added");
    expect(await store.addMember(KEMI, uuid(1), "ngozi", "saved", "", NOW)).toBe("exists");
    expect(await store.moveMember(KEMI, uuid(1), "ngozi", "contacted", later(1))).toBe(true);
    expect(await store.moveMember(KEMI, uuid(1), "ngozi", "interviewing", later(2))).toBe(true);
    const [summary] = await store.listRoles(KEMI);
    expect(summary!.counts).toEqual({ interviewing: 1 });
    const history = await db.query<{ from_stage: string | null; to_stage: string }>(
      "select from_stage, to_stage from role_events order by id",
    );
    expect(history).toEqual([
      { from_stage: null, to_stage: "saved" },
      { from_stage: "saved", to_stage: "contacted" },
      { from_stage: "contacted", to_stage: "interviewing" },
    ]);
  });

  it("refuses a stage that is not in the pipeline", async () => {
    await role();
    await store.addMember(KEMI, uuid(1), "ngozi", "saved", "", NOW);
    await expect(store.moveMember(KEMI, uuid(1), "ngozi", "shortlisted" as never, NOW)).rejects.toThrow();
  });
});

describe("assessments", () => {
  it("is only reachable by its owner", async () => {
    await assessment();
    expect(await store.getAssessment(OTHER, uuid(10))).toBeNull();
    expect(await store.putItem(OTHER, uuid(10), { ...choice, id: uuid(20), position: 0 })).toBe(false);
    expect(await store.invites(OTHER, uuid(10))).toEqual([]);
  });

  it("keeps items in order and moves them", async () => {
    await assessment();
    for (const n of [20, 21, 22])
      await store.putItem(KEMI, uuid(10), { ...choice, prompt: `Q${n}`, id: uuid(n), position: n - 20 });
    await store.moveItem(KEMI, uuid(10), uuid(22), -1);
    expect((await store.items(uuid(10))).map((i) => i.prompt)).toEqual(["Q20", "Q22", "Q21"]);
  });

  it("sends within the allowance and never past it, even when two sends race", async () => {
    await assessment();
    const args = (slugs: string[], first: number) => ({
      opensAt: NOW.toISOString(),
      closesAt: later(3 * 24 * 60).toISOString(),
      slugs,
      ids: slugs.map((_, k) => uuid(100 + first + k)),
      since: NOW,
      limit: 5,
      now: NOW,
    });
    expect(await store.schedule(KEMI, uuid(10), args(["ngozi", "kunle", "amaka"], 0))).toEqual({ ok: true, sent: 3 });
    // Already invited people are skipped, not counted twice.
    expect(await store.schedule(KEMI, uuid(10), args(["ngozi"], 10))).toEqual({ ok: true, sent: 0 });
    const [a, b] = await Promise.all([
      store.schedule(KEMI, uuid(10), args(["ife", "tunde"], 20)),
      store.schedule(KEMI, uuid(10), args(["bisi", "ife"], 30)),
    ]);
    expect(await store.invitesSince(KEMI, NOW)).toBeLessThanOrEqual(5);
    expect([a.ok, b.ok]).toContain(true);
  });

  it("starts only inside the window, submits once, and locks the questions after a start", async () => {
    await assessment();
    await store.putItem(KEMI, uuid(10), { ...choice, id: uuid(20), position: 0 });
    await store.schedule(KEMI, uuid(10), {
      opensAt: later(60).toISOString(),
      closesAt: later(120).toISOString(),
      slugs: ["ngozi"],
      ids: [uuid(100)],
      since: NOW,
      limit: 5,
      now: NOW,
    });
    expect(await store.start("ngozi", uuid(100), NOW)).toBe(false); // not open yet
    expect(await store.start("kunle", uuid(100), later(61))).toBe(false); // not their invitation
    expect(await store.start("ngozi", uuid(100), later(61))).toBe(true);
    expect(await store.locked(uuid(10))).toBe(true);
    expect(await store.putItem(KEMI, uuid(10), { ...choice, id: uuid(21), position: 1 })).toBe("locked");
    await store.saveAnswer(uuid(100), uuid(20), { choice: [1] }, later(62));
    await store.saveAnswer(uuid(100), uuid(20), { choice: [0] }, later(63));
    expect((await store.answers(uuid(100))).get(uuid(20))).toEqual({ choice: [0] });
    expect(await store.submit(uuid(100), later(70))).toBe(true);
    expect(await store.submit(uuid(100), later(71))).toBe(false);
  });

  it("keeps every mark as a new row", async () => {
    await assessment();
    await store.putItem(KEMI, uuid(10), { ...choice, id: uuid(20), position: 0 });
    await store.schedule(KEMI, uuid(10), {
      opensAt: NOW.toISOString(),
      closesAt: later(60).toISOString(),
      slugs: ["ngozi"],
      ids: [uuid(100)],
      since: NOW,
      limit: 5,
      now: NOW,
    });
    await store.addMark(uuid(100), uuid(20), { points: 3, source: "ai", quote: "x", confidence: "medium" }, later(1));
    await store.addMark(uuid(100), uuid(20), { points: 4, source: "recruiter" }, later(2));
    expect((await store.marks(uuid(100))).map((m) => [m.source, m.points])).toEqual([
      ["ai", 3],
      ["recruiter", 4],
    ]);
  });

  it("stores and returns a file byte for byte", async () => {
    await assessment();
    await store.putItem(KEMI, uuid(10), { ...choice, id: uuid(20), position: 0 });
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 10, 13]);
    await store.putFile(
      { id: uuid(300), itemId: uuid(20), inviteId: null, name: "a.pdf", mime: "application/pdf", bytes },
      NOW,
    );
    expect(await store.fileBytes(uuid(300))).toEqual(bytes);
    expect((await store.filesForItem(uuid(20), null)).map((f) => f.name)).toEqual(["a.pdf"]);
  });
});
