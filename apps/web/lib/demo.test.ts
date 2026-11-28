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
  env: () => ({ DEMO_ENABLED: state.demo, PAYSTACK_SECRET_KEY: "sk_test_abc" }),
  publicSiteUrl: () => new URL("https://dosinex.test"),
}));

const { clearDemo, ensureDemo, resetDemo, seedDemo } = await import("./demo");
const { discoverableCandidate, discoverableCandidates } = await import("./discovery");
const { listSiteSlugs, publish } = await import("./site");
const { submitEnquiry } = await import("./enquiry");
const { startCheckout } = await import("./billing");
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

  it("never starts a payment for a demo account", async () => {
    const r = await startCheckout({
      email: DEMO_TALENT_EMAIL,
      audience: "talent",
      product: "talent_7",
      isDemo: true,
      returnPath: "/",
    });
    expect(r).toMatchObject({ ok: false, reason: "DEMO" });
  });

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
