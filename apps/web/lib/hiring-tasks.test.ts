import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_RECRUITER_EMAIL } from "@/content/demo-seed";
import { FakeRedis } from "@/test/fake-redis";

/*
 * Phase B and C on the server: who may see and mark an assessment (owner, reviewer, nobody else), coding answers
 * graded through the API runner, recordings that must belong to the attempt, and "Skill checked" badges.
 */

const state = vi.hoisted(() => ({ redis: undefined as unknown, run: vi.fn() }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  redis: () => state.redis,
}));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: () => Promise<T>) => fn, revalidateTag: vi.fn() }));
vi.mock("@/lib/activity", () => ({ recordActivity: async () => {} }));
vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  env: () => ({ DEMO_ENABLED: true }),
  publicSiteUrl: () => new URL("https://dosinex.test"),
}));
vi.mock("@/lib/assess-api", () => ({ runCode: state.run, mediaTicket: () => null }));

const { seedDemo } = await import("./demo");
const { DEMO_REVIEWER_EMAIL } = await import("./demo-tasks");
const { confirmMark, finishAttempt, maybeAwardBadge, results, reviewData, runVisibleTests, saveAnswer } =
  await import("./hiring");
const { hiring, recruiters } = await import("./store");
const { db } = await import("./db");

const NOW = new Date("2026-11-27T10:00:00.000Z");

async function setup() {
  await seedDemo(NOW);
  const owner = (await recruiters().get(DEMO_RECRUITER_EMAIL))!;
  const reviewer = (await recruiters().get(DEMO_REVIEWER_EMAIL))!;
  await recruiters().create({
    email: "stranger@x.co",
    name: "S",
    company: "Other",
    createdAt: NOW.toISOString(),
    trialUntil: NOW.toISOString(),
    isDemo: true,
  });
  const stranger = (await recruiters().get("stranger@x.co"))!;
  const row = (title: string, slug: string) =>
    db()
      .query<{ id: string; assessment_id: string }>(
        "select i.id, i.assessment_id from assessment_invites i join assessments a on a.id = i.assessment_id where a.title = $1 and i.slug = $2",
        [title, slug],
      )
      .then((r) => r[0]!);
  return { owner, reviewer, stranger, row };
}

beforeEach(() => {
  state.redis = new FakeRedis();
  state.run.mockReset();
  state.run.mockResolvedValue({ results: [], logs: [], error: "The code runner is not answering right now." });
});

describe("who may see and mark", () => {
  it("lets the owner and a reviewer in, and gives anyone else the same not-found", async () => {
    const { owner, reviewer, stranger, row } = await setup();
    const z = await row("Software developer check", "demo-zainab");
    expect(await reviewData(owner, z.id, NOW)).not.toBeNull();
    expect((await reviewData(reviewer, z.id, NOW))?.as).toBe("reviewer");
    expect(await reviewData(stranger, z.id, NOW)).toBeNull();
    expect(await results(stranger, z.assessment_id, NOW)).toBeNull();
    expect((await results(reviewer, z.assessment_id, NOW))?.rows.length).toBeGreaterThan(0);
  });

  it("records a reviewer's mark under their name and refuses a stranger's", async () => {
    const { reviewer, stranger, row } = await setup();
    const z = await row("Software developer check", "demo-zainab");
    const item = (await hiring().items(z.assessment_id))[0]!;
    expect((await confirmMark(stranger, z.id, item.id, 1, "", NOW)).ok).toBe(false);
    expect((await confirmMark(reviewer, z.id, item.id, 2, "", NOW)).ok).toBe(true);
    const mine = (await hiring().marks(z.id)).filter((m) => m.itemId === item.id && m.source === "recruiter");
    expect(mine.at(-1)).toMatchObject({ points: 2, by: DEMO_REVIEWER_EMAIL });
  });

  it("only the owner can add or remove reviewers, and only recruiters can be added", async () => {
    const { owner, reviewer, row } = await setup();
    const z = await row("Software developer check", "demo-zainab");
    expect(await hiring().addReviewer(reviewer.email, z.assessment_id, "stranger@x.co", NOW)).toBe(false);
    expect(await hiring().addReviewer(owner.email, z.assessment_id, "nobody@x.co", NOW)).toBe("no-account");
    expect(await hiring().addReviewer(owner.email, z.assessment_id, owner.email, NOW)).toBe("self");
    expect(await hiring().addReviewer(owner.email, z.assessment_id, reviewer.email, NOW)).toBe("exists");
    expect(await hiring().removeReviewer(reviewer.email, z.assessment_id, reviewer.email)).toBe(false);
  });
});

describe("coding answers", () => {
  it("are graded on submit with every test, hidden ones included, and marked by test weight", async () => {
    const { row } = await setup();
    const t = await row("Question types tour", "demo-tolu");
    const items = await hiring().items(t.assessment_id);
    const code = items.find((i) => i.kind === "code")!;
    await hiring().respond("demo-tolu", t.id, true, NOW);
    expect(await hiring().start("demo-tolu", t.id, NOW)).toBe(true);
    expect(
      (await saveAnswer("demo-tolu", t.id, code.id, { code: "function add(a,b){return a+b}", lang: "javascript" }, NOW))
        .ok,
    ).toBe(true);
    state.run.mockResolvedValueOnce({
      results: [
        { name: "Small numbers", pass: true, got: "5", error: "", ms: 1, hidden: false },
        { name: "Negatives", pass: false, got: "-5", error: "", ms: 1, hidden: true },
      ],
      logs: [],
      error: "",
    });
    await finishAttempt(t.id, false, new Date(NOW.getTime() + 60_000));
    const sent = state.run.mock.calls.at(-1)![2] as { tests: { hidden: boolean }[] };
    expect(sent.tests.some((x) => x.hidden)).toBe(true);
    const mark = (await hiring().marks(t.id)).find((m) => m.itemId === code.id && m.source === "auto");
    expect(mark?.points).toBe(2.5);
    expect(mark?.comment).toMatch(/1 of 2 passed/);
  });

  it("leaves the question for a person when the runner is down, and the submit still succeeds", async () => {
    const { row } = await setup();
    const t = await row("Question types tour", "demo-tolu");
    const code = (await hiring().items(t.assessment_id)).find((i) => i.kind === "code")!;
    await hiring().respond("demo-tolu", t.id, true, NOW);
    await hiring().start("demo-tolu", t.id, NOW);
    await saveAnswer("demo-tolu", t.id, code.id, { code: "function add(){}", lang: "javascript" }, NOW);
    expect(await finishAttempt(t.id, false, new Date(NOW.getTime() + 60_000))).toBe(true);
    expect((await hiring().marks(t.id)).some((m) => m.itemId === code.id)).toBe(false);
  });

  it("practice runs send only the visible tests, and refuse a language the task does not allow", async () => {
    const { row } = await setup();
    const t = await row("Software developer check", "demo-tolu");
    const items = await hiring().items(t.assessment_id);
    const py = items.find((i) => i.kind === "code" && (i.config as { fn?: string }).fn === "countByStatus")!;
    await hiring().respond("demo-tolu", t.id, true, NOW);
    await hiring().start("demo-tolu", t.id, NOW);
    expect((await runVisibleTests("demo-tolu", t.id, py.id, { code: "x", lang: "typescript" }, NOW)).ok).toBe(false);
    state.run.mockResolvedValueOnce({ results: [], logs: [], error: "" });
    expect(
      (
        await runVisibleTests(
          "demo-tolu",
          t.id,
          py.id,
          { code: "def countByStatus(o): return {}", lang: "python" },
          NOW,
        )
      ).ok,
    ).toBe(true);
    const sent = state.run.mock.calls.at(-1)![2] as { tests: { hidden: boolean; name: string }[] };
    expect(sent.tests.every((x) => !x.hidden)).toBe(true);
    expect(sent.tests.map((x) => x.name)).not.toContain("One status only");
  });
});

describe("recordings", () => {
  it("must be one this person uploaded for this question", async () => {
    const { row } = await setup();
    const t = await row("Question types tour", "demo-tolu");
    const rec = (await hiring().items(t.assessment_id)).find((i) => i.kind === "recording")!;
    await hiring().respond("demo-tolu", t.id, true, NOW);
    await hiring().start("demo-tolu", t.id, NOW);
    const amaka = await row("Product design check", "demo-amaka");
    const theirs = (await hiring().media(amaka.id)).find((m) => m.kind === "recording")!;
    const out = await saveAnswer("demo-tolu", t.id, rec.id, { mediaId: theirs.id, transcript: "", takes: 1 }, NOW);
    expect(out.ok).toBe(false);
    const mine = crypto.randomUUID();
    await hiring().putMedia(
      {
        id: mine,
        inviteId: t.id,
        itemId: rec.id,
        kind: "recording",
        mime: "audio/wav",
        seconds: 2,
        bytes: new Uint8Array([1, 2]),
        transcript: "",
        transcriptSource: "",
      },
      NOW,
    );
    expect(
      (await saveAnswer("demo-tolu", t.id, rec.id, { mediaId: mine, transcript: "Hello team", takes: 1 }, NOW)).ok,
    ).toBe(true);
  });
});

describe("skill badges", () => {
  it("are earned once, when fully marked at or above the pass mark, and stay hidden until shown", async () => {
    const { row } = await setup();
    const b = await row("Payments API basics", "demo-tolu");
    expect(await maybeAwardBadge(b.id, NOW)).toBe(false); // already earned in the seed: no second badge
    expect((await hiring().badges("demo-tolu", false)).length).toBe(1);
    expect(await hiring().showBadge("demo-amaka", b.id, true)).toBe(false); // not theirs
    expect(await hiring().showBadge("demo-tolu", b.id, true)).toBe(true);
    expect((await hiring().badges("demo-tolu", true)).map((x) => x.skill)).toEqual(["Payments APIs"]);
  });

  it("are not earned while answers wait for a mark", async () => {
    const { row } = await setup();
    const z = await row("Software developer check", "demo-zainab");
    // The runner was down in this test, so the coding answers wait for a person.
    expect(await maybeAwardBadge(z.id, NOW)).toBe(false);
    expect(await hiring().badges("demo-zainab", false)).toEqual([]);
  });
});
