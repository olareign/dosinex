import { beforeEach, describe, expect, it } from "vitest";
import { testDb } from "../testing/pg.js";
import { flagsFrom } from "./media-ai.js";
import { MediaService, parseRange } from "./media.service.js";

const NOW = new Date("2026-11-29T10:00:00Z");
const INV = "11111111-1111-4111-8111-111111111111";
const ITEM = "22222222-2222-4222-8222-222222222222";
const A = "33333333-3333-4333-8333-333333333333";
let db: Awaited<ReturnType<typeof testDb>>;

async function seed(opts: { status?: string; startedMinAgo?: number; strict?: object; retakes?: number } = {}) {
  const t = NOW.toISOString();
  await db.query(
    "insert into recruiters (email, name, company, created_at, trial_until) values ('r@x.co', 'R', 'Acme', $1, $1)",
    [t],
  );
  await db.query("insert into sites (slug, draft, draft_updated_at) values ('ada', '{}', $1)", [t]);
  await db.query(
    "insert into roles (id, recruiter_email, title, created_at) values ('44444444-4444-4444-8444-444444444444', 'r@x.co', 'Dev', $1)",
    [t],
  );
  await db.query(
    "insert into assessments (id, role_id, recruiter_email, title, time_limit_min, created_at, updated_at, strict) values ($1, '44444444-4444-4444-8444-444444444444', 'r@x.co', 'T', 30, $2, $2, $3)",
    [A, t, JSON.stringify(opts.strict ?? {})],
  );
  await db.query(
    "insert into assessment_items (id, assessment_id, position, kind, prompt, config) values ($1, $2, 0, 'recording', 'Tell us', $3)",
    [ITEM, A, JSON.stringify({ retakes: opts.retakes ?? 1 })],
  );
  await db.query(
    "insert into assessment_invites (id, assessment_id, recruiter_email, slug, status, sent_at, started_at) values ($1, $2, 'r@x.co', 'ada', $3, $4, $5)",
    [
      INV,
      A,
      opts.status ?? "in_progress",
      t,
      new Date(NOW.getTime() - (opts.startedMinAgo ?? 5) * 60_000).toISOString(),
    ],
  );
}

const video = Buffer.from("webm-bytes");

describe("media uploads", () => {
  beforeEach(async () => {
    db = await testDb();
  });

  it("stores a recording for a recording question in an attempt in progress", async () => {
    await seed();
    const out = await new MediaService(db).store(INV, `recording:${ITEM}`, "video/webm;codecs=vp9", video, 30, NOW);
    expect(out).toHaveProperty("id");
    const m = await new MediaService(db).read((out as { id: string }).id);
    expect(m?.mime).toBe("video/webm");
    expect(m?.bytes.toString()).toBe("webm-bytes");
  });

  it("refuses the wrong type, an empty or oversized body, and too many takes", async () => {
    await seed({ retakes: 0 });
    const s = new MediaService(db);
    expect(await s.store(INV, `recording:${ITEM}`, "text/html", video, 1, NOW)).toMatchObject({ status: 400 });
    expect(await s.store(INV, `recording:${ITEM}`, "video/webm", Buffer.alloc(0), 1, NOW)).toMatchObject({
      status: 400,
    });
    expect(await s.store(INV, `recording:${ITEM}`, "video/webm", Buffer.alloc(13 * 1024 * 1024), 1, NOW)).toMatchObject(
      { status: 413 },
    );
    expect(await s.store(INV, `recording:${ITEM}`, "video/webm", video, 1, NOW)).toHaveProperty("id");
    expect(await s.store(INV, `recording:${ITEM}`, "video/webm", video, 1, NOW)).toMatchObject({ status: 409 });
  });

  it("refuses a question that is not a recording question, or another assessment's question", async () => {
    await seed();
    expect(
      await new MediaService(db).store(
        INV,
        "recording:55555555-5555-4555-8555-555555555555",
        "video/webm",
        video,
        1,
        NOW,
      ),
    ).toMatchObject({ status: 404 });
  });

  it("refuses an attempt that is not in progress or past its deadline", async () => {
    await seed({ status: "submitted" });
    expect(await new MediaService(db).store(INV, `recording:${ITEM}`, "video/webm", video, 1, NOW)).toMatchObject({
      status: 409,
    });
    db = await testDb();
    await seed({ startedMinAgo: 40 });
    expect(await new MediaService(db).store(INV, `recording:${ITEM}`, "video/webm", video, 1, NOW)).toMatchObject({
      status: 409,
    });
  });

  it("takes snapshots only when the assessment uses that check, at most one a moment, and purges them after 90 days", async () => {
    await seed({ strict: { camera: true } });
    const s = new MediaService(db);
    const jpg = Buffer.from("jpg");
    expect(await s.store(INV, "screen", "image/jpeg", jpg, 0, NOW)).toMatchObject({ status: 403 });
    expect(await s.store(INV, "camera", "image/jpeg", jpg, 0, NOW)).toHaveProperty("id");
    expect(await s.store(INV, "camera", "image/jpeg", jpg, 0, new Date(NOW.getTime() + 10_000))).toMatchObject({
      status: 429,
    });
    expect(await s.purge(new Date(NOW.getTime() + 89 * 86_400_000))).toBe(0);
    expect(await s.purge(new Date(NOW.getTime() + 91 * 86_400_000))).toBe(1);
  });

  it("refuses an unknown invite", async () => {
    expect(await new MediaService(db).store(INV, "camera", "image/jpeg", Buffer.from("x"), 0, NOW)).toMatchObject({
      status: 404,
    });
  });
});

describe("byte ranges and snapshot notes", () => {
  it("reads the ranges a video player asks for", () => {
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange("bytes=0-", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=10-19", 100)).toEqual({ start: 10, end: 19 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=100-", 100)).toBe("bad");
    expect(parseRange("items=1-2", 100)).toBe("bad");
  });
  it("turns what was seen into plain notes", () => {
    expect(flagsFrom({ people: 1, phone: false })).toEqual([]);
    expect(flagsFrom({ people: 0, phone: false })).toEqual(["No one in view"]);
    expect(flagsFrom({ people: 2, phone: true })).toEqual(["More than one person in view", "A phone is visible"]);
  });
});
