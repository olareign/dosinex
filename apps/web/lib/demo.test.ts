import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_PEOPLE, DEMO_RECRUITER_EMAIL, DEMO_TALENT_EMAIL } from "@/content/demo-seed";
import { OnboardingInput, Site, UserRecord } from "@/content/schemas";
import { db } from "@/lib/db";
import { FakeRedis } from "@/test/fake-redis";

const state = vi.hoisted(() => ({ redis: undefined as unknown, demo: true, sent: 0 }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  redis: () => state.redis,
}));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: () => Promise<T>) => fn, revalidateTag: vi.fn() }));
vi.mock("@/lib/activity", () => ({ recordActivity: async () => {} }));
vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  env: () => ({ DEMO_ENABLED: state.demo }),
  publicSiteUrl: () => new URL("https://dosinex.test"),
}));

const { clearDemo, ensureDemo, resetDemo, seedDemo } = await import("./demo");
const { discoverableCandidate, discoverableCandidates } = await import("./discovery");
const { listSiteSlugs, publish } = await import("./site");
const { submitEnquiry } = await import("./enquiry");
const { recruiters, sites, users } = await import("./store");
const { authenticate } = await import("./credentials");

const NOW = new Date("2026-11-27T10:00:00.000Z");

/** A real, opted-in professional, so isolation can be checked in both directions. */
async function addLiveProfessional(slug = "real-ada", discoverable = true) {
  await users().create({
    email: `${slug}@example.com`,
    record: UserRecord.parse({ id: slug, slug, role: "engineer", name: "Ada Real", createdAt: NOW.toISOString() }),
  });
  await sites().create(
    slug,
    Site.parse({
      profile: {
        name: "Ada Real",
        firstName: "Ada",
        headline: "Backend engineer",
        summary: "Node.js and payments",
        location: "Lagos",
        whatsapp: "2348000000001",
        publicEmail: `${slug}@example.com`,
      },
      competencies: ["Node.js"],
      settings: { discoverable },
      updatedAt: NOW.toISOString(),
    }),
  );
  await publish(slug, NOW);
}

beforeEach(() => {
  state.redis = new FakeRedis();
  state.demo = true;
  state.sent = 0;
});

describe("demo seed", () => {
  it("builds every demo person through the real stores, published and findable by the demo recruiter", async () => {
    await seedDemo(NOW);
    const found = await discoverableCandidates(true);
    expect(found.map((c) => c.slug).sort()).toEqual(DEMO_PEOPLE.map((p) => p.slug).sort());
    expect((await users().get(DEMO_TALENT_EMAIL))?.isDemo).toBe(true);
    expect((await recruiters().get(DEMO_RECRUITER_EMAIL))?.isDemo).toBe(true);
    expect(await recruiters().shortlist(DEMO_RECRUITER_EMAIL)).toHaveLength(2);
  });

  it("is safe to run twice and ensureDemo only seeds when missing", async () => {
    await seedDemo(NOW);
    await seedDemo(NOW);
    await ensureDemo(NOW);
    expect(await discoverableCandidates(true)).toHaveLength(DEMO_PEOPLE.length);
    expect(await recruiters().shortlist(DEMO_RECRUITER_EMAIL)).toHaveLength(2);
  });

  it("puts the demo professional on Plus, with a payment to open and no real receipt number used", async () => {
    await seedDemo(NOW);
    expect((await users().get(DEMO_TALENT_EMAIL))?.proUntil).toBe("2026-12-19T10:00:00.000Z");
    const paid = await db().query("select product, receipt_no from payments where email = $1 and status = 'paid'", [
      DEMO_TALENT_EMAIL,
    ]);
    expect(paid).toEqual([{ product: "talent_30", receipt_no: null }]);
  });
});

describe("demo assessments", () => {
  it("has every curated template and the question-types tour, with people at each stage", async () => {
    await seedDemo(NOW);
    const { TEMPLATES } = await import("@/content/assessment-templates");
    const { ItemInput } = await import("@/content/assessments");
    const { QUESTION_TYPES_TOUR } = await import("./demo-assessments");
    const { db } = await import("./db");
    const titles = (await db().query<{ title: string }>("select title from assessments")).map((r) => r.title);
    for (const t of TEMPLATES) expect(titles).toContain(t.title);
    expect(titles).toContain("Question types tour");
    // The tour covers every type the builder offers, and each question passes the builder's own rules.
    const { ITEM_KINDS } = await import("@/content/assessments");
    expect(new Set(QUESTION_TYPES_TOUR.map((i) => i.kind))).toEqual(new Set(ITEM_KINDS));
    for (const it of QUESTION_TYPES_TOUR) expect(ItemInput.safeParse(it).success).toBe(true);
    const states = await db().query<{ slug: string; title: string; status: string }>(
      "select i.slug, a.title, i.status from assessment_invites i join assessments a on a.id = i.assessment_id",
    );
    const at = (slug: string, title: string) =>
      states.find((x) => x.slug === `demo-${slug}` && x.title === title)?.status;
    expect(at("ngozi", "Accounting and reporting check")).toBe("submitted");
    expect(at("musa", "Accounting and reporting check")).toBe("declined");
    expect(at("chidi", "Site engineering check")).toBe("in_progress");
    expect(at("zainab", "Question types tour")).toBe("accepted");
    // The demo professional can take every one of them.
    const tolu = states.filter((x) => x.slug === "demo-tolu" && x.status === "invited").map((x) => x.title);
    expect(tolu).toEqual(
      expect.arrayContaining(["Question types tour", "Clinical judgement check", "Teaching practice check"]),
    );
    // "Role check" stays a draft: no invitations.
    expect(states.some((x) => x.title === "Role check")).toBe(false);
    // The task checks: submitted answers to review, an open one for the demo professional.
    expect(at("zainab", "Software developer check")).toBe("submitted");
    expect(at("amaka", "Product design check")).toBe("submitted");
    expect(at("chidi", "Front-end developer check")).toBe("submitted");
    expect(at("tolu", "Customer support check")).toBe("invited");
    expect(at("tolu", "Payments API basics")).toBe("submitted");
  });

  it("seeds strict-check stills, a recording, reviewers who differ, a shared assessment and a hidden badge", async () => {
    await seedDemo(NOW);
    const { hiring } = await import("./store");
    const { disagreements } = await import("@/content/assessments");
    const { DEMO_RECRUITER_EMAIL } = await import("@/content/demo-seed");
    const { db } = await import("./db");
    const inv = (
      await db().query<{ id: string; assessment_id: string }>(
        "select i.id, i.assessment_id from assessment_invites i join assessments a on a.id = i.assessment_id where i.slug = 'demo-zainab' and a.title = 'Software developer check'",
      )
    )[0]!;
    const media = await hiring().media(inv.id);
    expect(media.filter((m) => m.kind === "camera")).toHaveLength(6);
    expect(media.some((m) => m.flags.includes("A phone is visible"))).toBe(true);
    const items = await hiring().items(inv.assessment_id);
    expect(disagreements(items, await hiring().marks(inv.id), DEMO_RECRUITER_EMAIL).size).toBe(1);
    expect((await hiring().sharedWith(DEMO_RECRUITER_EMAIL)).map((a) => a.title)).toEqual([
      "Front-end developer check",
    ]);
    const badges = await hiring().badges("demo-tolu", false);
    expect(badges).toEqual([expect.objectContaining({ skill: "Payments APIs", shown: false, scorePct: 100 })]);
    expect(await hiring().badges("demo-tolu", true)).toEqual([]);
    const amaka = (
      await db().query<{ id: string }>(
        "select i.id from assessment_invites i join assessments a on a.id = i.assessment_id where i.slug = 'demo-amaka' and a.title = 'Product design check'",
      )
    )[0]!;
    expect((await hiring().media(amaka.id)).filter((m) => m.kind === "recording")[0]?.transcript).toMatch(
      /savings app/,
    );
  });
});

describe("demo isolation", () => {
  it("a demo recruiter never finds live people, and a live recruiter never finds demo people", async () => {
    await seedDemo(NOW);
    await addLiveProfessional();
    expect((await discoverableCandidates(false)).map((c) => c.slug)).toEqual(["real-ada"]);
    expect((await discoverableCandidates(true)).map((c) => c.slug)).not.toContain("real-ada");
    expect(await discoverableCandidate("real-ada", true)).toBeNull();
    expect(await discoverableCandidate(DEMO_PEOPLE[0]!.slug, false)).toBeNull();
  });

  it("only people who opted in can be found", async () => {
    await addLiveProfessional("real-bo", false);
    expect(await discoverableCandidates(false)).toEqual([]);
    expect(await discoverableCandidate("real-bo", false)).toBeNull();
  });

  it("keeps demo pages out of Featured and the sitemap", async () => {
    await seedDemo(NOW);
    await addLiveProfessional();
    expect(await listSiteSlugs()).toEqual(["real-ada"]);
  });

  it("nobody can claim a demo address", () => {
    const r = OnboardingInput.safeParse({ slug: "demo-tolu", name: "X", firstName: "X", headline: "X" });
    expect(r.success).toBe(false);
  });

  it("stores an enquiry to a demo page but never emails it", async () => {
    await seedDemo(NOW);
    const send = vi.fn(async () => {});
    const r = await submitEnquiry(
      DEMO_PEOPLE[1]!.slug,
      { name: "V", email: "v@example.com", message: "Hello there" },
      {
        getSite: async () => Site.parse({ ...DEMO_PEOPLE[1]!.site, updatedAt: NOW.toISOString() }),
        allow: async () => true,
        send,
      },
    );
    expect(r).toEqual({ ok: true, emailed: false });
    expect(send).not.toHaveBeenCalled();
  });

  // "A demo account can never pay" is enforced and tested in the API (apps/api/src/billing).

  it("demo accounts cannot sign in with a password", async () => {
    await seedDemo(NOW);
    expect(await authenticate(DEMO_TALENT_EMAIL, "anything-at-all")).toBeNull();
  });
});

describe("reset", () => {
  it("removes demo rows only, then rebuilds", async () => {
    await seedDemo(NOW);
    await addLiveProfessional();
    await db().query(
      "insert into leads (id, slug, name, email, message, created_at, read) values ('l1', 'real-ada', 'A', 'a@x.com', 'm', now(), false)",
    );
    await recruiters().unsave(DEMO_RECRUITER_EMAIL, DEMO_PEOPLE[0]!.slug);
    expect(await resetDemo(NOW)).toBe(true);
    expect(await recruiters().shortlist(DEMO_RECRUITER_EMAIL)).toHaveLength(2);
    expect(await users().get("real-ada@example.com")).not.toBeNull();
    expect(await discoverableCandidate("real-ada", false)).not.toBeNull();
    expect((await db().query("select id from leads where slug = 'real-ada'")).length).toBe(1);
  });

  it("clearDemo leaves live data alone", async () => {
    await addLiveProfessional();
    await seedDemo(NOW);
    await clearDemo();
    expect(await discoverableCandidates(true)).toEqual([]);
    expect(await discoverableCandidates(false)).toHaveLength(1);
  });

  it("refuses while the demo is switched off", async () => {
    state.demo = false;
    expect(await resetDemo(NOW)).toBe(false);
  });
});
