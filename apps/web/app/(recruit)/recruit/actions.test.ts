import { beforeEach, describe, expect, it, vi } from "vitest";
import { Site, UserRecord } from "@/content/schemas";
import { FakeRedis } from "@/test/fake-redis";

const state = vi.hoisted(() => ({
  redis: undefined as unknown,
  email: "rec@example.com",
  allow: true,
  sent: [] as unknown[],
}));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  redis: () => state.redis,
}));
vi.mock("next/cache", () => ({
  unstable_cache: <T>(fn: () => Promise<T>) => fn,
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/activity", () => ({ recordActivity: async () => {} }));
vi.mock("@/lib/auth", () => ({
  auth: async () => (state.email ? { user: { id: "x", email: state.email } } : null),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("@/lib/ratelimit", () => ({ takeRecruiterRun: async () => state.allow }));
vi.mock("@/lib/email", () => ({ sendEmail: async (e: unknown) => void state.sent.push(e) }));
vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  env: () => ({ GROQ_API_KEY: undefined, GROQ_MODEL: "m", DEMO_ENABLED: false }),
  publicSiteUrl: () => new URL("https://dosinex.test"),
}));

const { saveCandidate, removeCandidate, sendMessageAction, draftMessageAction } = await import("./actions");
const { leads, recruiters, sites, users } = await import("@/lib/store");
const { publish } = await import("@/lib/site");

const NOW = new Date();
const DAY = 24 * 60 * 60 * 1000;

async function recruiter(trialDays = 14, isDemo = false) {
  await recruiters().create({
    email: state.email,
    name: "Chi Eze",
    company: "Brightpath",
    createdAt: NOW.toISOString(),
    trialUntil: new Date(NOW.getTime() + trialDays * DAY).toISOString(),
    isDemo,
  });
}

async function professional(slug: string, discoverable: boolean) {
  await users().create({
    email: `${slug}@example.com`,
    record: UserRecord.parse({ id: slug, slug, role: "engineer", name: "Ada Obi", createdAt: NOW.toISOString() }),
  });
  await sites().create(
    slug,
    Site.parse({
      profile: {
        name: "Ada Obi",
        firstName: "Ada",
        headline: "Engineer",
        summary: "Builds things",
        location: "Lagos",
        whatsapp: "2348000000001",
        publicEmail: `${slug}@example.com`,
      },
      projects: [
        {
          id: "p1",
          title: "Payments API",
          location: "Lagos",
          category: "fintech",
          role: "Lead",
          startYear: 2024,
          status: "completed",
        },
      ],
      settings: { discoverable },
      updatedAt: NOW.toISOString(),
    }),
  );
  await publish(slug, NOW);
}

beforeEach(() => {
  state.redis = new FakeRedis();
  state.email = "rec@example.com";
  state.allow = true;
  state.sent = [];
});

describe("recruiter actions", () => {
  it("saves and removes an opted-in professional, with a note", async () => {
    await recruiter();
    await professional("ada", true);
    expect(await saveCandidate("ada", "Strong on payments")).toMatchObject({ ok: true });
    expect(await recruiters().shortlist(state.email)).toMatchObject([{ slug: "ada", note: "Strong on payments" }]);
    expect(await removeCandidate("ada")).toMatchObject({ ok: true });
    expect(await recruiters().shortlist(state.email)).toEqual([]);
  });

  it("cannot reach someone who did not opt in, or does not exist", async () => {
    await recruiter();
    await professional("bob", false);
    expect(await saveCandidate("bob")).toMatchObject({ ok: false });
    expect(await saveCandidate("nobody-here")).toMatchObject({ ok: false });
    expect(await saveCandidate("../etc")).toMatchObject({ ok: false });
    expect(await draftMessageAction("bob", "")).toMatchObject({ ok: false });
  });

  it("a demo recruiter cannot reach a live professional", async () => {
    await recruiter(14, true);
    await professional("ada", true);
    expect(await saveCandidate("ada")).toMatchObject({ ok: false });
  });

  it("stops search actions once the trial ends, but still lets the recruiter tidy the shortlist", async () => {
    await recruiter();
    await professional("ada", true);
    await saveCandidate("ada");
    await recruiters().remove(state.email);
    await recruiter(-1);
    await recruiters().save(state.email, "ada", "", NOW);
    expect(await saveCandidate("ada", "x")).toMatchObject({
      ok: false,
      error: expect.stringMatching(/trial has ended/),
    });
    expect(await draftMessageAction("ada", "")).toMatchObject({ ok: false });
    const fd = new FormData();
    fd.set("slug", "ada");
    fd.set("message", "Hello Ada, are you open to a chat?");
    expect(await sendMessageAction({}, fd)).toMatchObject({ error: expect.stringMatching(/trial has ended/) });
    expect(await removeCandidate("ada")).toMatchObject({ ok: true });
  });

  it("refuses everything to a signed-in person who is not a recruiter", async () => {
    state.email = "talent@example.com";
    await expect(saveCandidate("ada")).rejects.toThrow(/REDIRECT \/onboarding/);
  });

  it("sends a message into the professional's Leads with the recruiter's details, and emails them", async () => {
    await recruiter();
    await professional("ada", true);
    const fd = new FormData();
    fd.set("slug", "ada");
    fd.set("message", "Hello Ada, we have a backend role. Open to a chat?");
    expect(await sendMessageAction({}, fd)).toEqual({ sent: true, moved: [] });
    const [lead] = await leads().list("ada", 0, 20);
    expect(lead).toMatchObject({ name: "Chi Eze", email: state.email, company: "Brightpath" });
    expect(state.sent).toHaveLength(1);
  });

  it("holds messages once today's limit is used, and keeps what was typed", async () => {
    await recruiter();
    await professional("ada", true);
    state.allow = false;
    const fd = new FormData();
    fd.set("slug", "ada");
    fd.set("message", "Hello Ada, we have a backend role. Open to a chat?");
    expect(await sendMessageAction({}, fd)).toMatchObject({
      error: expect.stringMatching(/limit/),
      message: expect.stringContaining("Hello Ada"),
    });
    expect(await leads().list("ada", 0, 20)).toEqual([]);
  });
});

describe("shortlist store", () => {
  it("caps the shortlist, but updating an existing note still works when full", async () => {
    await recruiter();
    await professional("ada", true);
    const { SHORTLIST_MAX } = await import("@/lib/store/recruiters");
    const { db } = await import("@/lib/db");
    // Fill the list directly up to the cap with distinct real pages.
    for (let i = 0; i < SHORTLIST_MAX - 1; i++) {
      await db().query("insert into sites (slug, draft, draft_updated_at) values ($1, '{}'::jsonb, now())", [`p${i}x`]);
      await db().query("insert into shortlist_entries values ($1, $2, '', now())", [state.email, `p${i}x`]);
    }
    expect(await recruiters().save(state.email, "ada", "", NOW)).toBe(true);
    await db().query("insert into sites (slug, draft, draft_updated_at) values ('extra', '{}'::jsonb, now())");
    expect(await recruiters().save(state.email, "extra", "", NOW)).toBe("full");
    expect(await recruiters().save(state.email, "ada", "updated", NOW)).toBe(true);
  });
});
