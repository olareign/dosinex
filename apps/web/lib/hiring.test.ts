import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_RECRUITER_EMAIL } from "@/content/demo-seed";
import { FakeRedis } from "@/test/fake-redis";

const state = vi.hoisted(() => ({ redis: undefined as unknown }));
vi.mock("@/lib/redis", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis")>()),
  redis: () => state.redis,
}));
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: () => Promise<T>) => fn, revalidateTag: vi.fn() }));
vi.mock("@/lib/activity", () => ({ recordActivity: async () => {} }));
vi.mock("@/lib/env", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/env")>()),
  env: () => ({ DEMO_ENABLED: true, PAYSTACK_SECRET_KEY: "sk_test_abc" }),
  publicSiteUrl: () => new URL("https://dosinex.test"),
}));

const { seedDemo } = await import("./demo");
const {
  assessmentHub,
  auditFor,
  convertShortlist,
  fitOf,
  homeFor,
  markContacted,
  markReplied,
  messagesFor,
  noticesFor,
  scheduleAssessment,
  undoContacted,
  undoReplied,
} = await import("./hiring");
const { hiring, leads, recruiters } = await import("./store");
const { discoverableCandidates } = await import("./discovery");

const NOW = new Date("2026-11-27T10:00:00.000Z");

async function demoRecruiter() {
  await seedDemo(NOW);
  const r = await recruiters().get(DEMO_RECRUITER_EMAIL);
  if (!r) throw new Error("demo recruiter missing");
  return r;
}

beforeEach(() => {
  state.redis = new FakeRedis();
});

describe("the shortlist becomes a role", () => {
  it("moves every saved person, with their note, into one role called Shortlist", async () => {
    const r = await demoRecruiter();
    const before = await recruiters().shortlist(r.email);
    expect(before.length).toBeGreaterThan(0);
    await convertShortlist(r, NOW);
    const role = (await hiring().listRoles(r.email)).find((x) => x.title === "Shortlist");
    expect(role?.members).toBe(before.length);
    expect(await recruiters().shortlist(r.email)).toHaveLength(0);
    const members = await hiring().members(r.email, role!.id);
    for (const e of before) expect(members.find((m) => m.slug === e.slug)?.note).toBe(e.note);
  });

  it("is safe to run twice, and when two requests arrive together", async () => {
    const r = await demoRecruiter();
    await Promise.all([convertShortlist(r, NOW), convertShortlist(r, NOW)]);
    await convertShortlist(r, NOW);
    expect((await hiring().listRoles(r.email)).filter((x) => x.title === "Shortlist")).toHaveLength(1);
  });

  it("does nothing, and creates no role, when the shortlist is empty", async () => {
    const r = await demoRecruiter();
    for (const e of await recruiters().shortlist(r.email)) await recruiters().unsave(r.email, e.slug);
    await convertShortlist(r, NOW);
    expect((await hiring().listRoles(r.email)).some((x) => x.title === "Shortlist")).toBe(false);
  });
});

describe("after a message", () => {
  it("moves only Saved to Contacted, and Undo puts back only those still in Contacted", async () => {
    const r = await demoRecruiter();
    const role = (await hiring().listRoles(r.email))[0]!;
    const [a, b] = (await discoverableCandidates(true)).map((c) => c.slug);
    await hiring().addMember(r.email, role.id, a!, "saved", "", NOW);
    await hiring().addMember(r.email, role.id, b!, "replied", "", NOW);
    const moved = await markContacted(r, a!, NOW);
    expect(moved).toEqual([role.id]);
    expect(await markContacted(r, b!, NOW)).toEqual([]); // already past Saved: untouched
    expect((await hiring().rolesFor(r.email, a!))[0]?.stage).toBe("contacted");
    // The recruiter moved them on before pressing Undo: Undo must not drag them back.
    await hiring().moveMember(r.email, role.id, a!, "interviewing", NOW);
    await undoContacted(r, a!, moved, NOW);
    expect((await hiring().rolesFor(r.email, a!))[0]?.stage).toBe("interviewing");
  });
});

describe("messages and reply rate", () => {
  it("lists what this recruiter sent, newest first, and counts who answered", async () => {
    const r = await demoRecruiter();
    const role = (await hiring().listRoles(r.email))[0]!;
    const baseline = await messagesFor(r); // the demo already has one sent message
    const baseHome = await homeFor(r, NOW);
    const taken = new Set(baseline.map((m) => m.slug));
    const [a, b] = (await discoverableCandidates(true)).map((c) => c.slug).filter((s) => !taken.has(s));
    // Start both from nowhere, so only the stage given below decides whether they count as having answered.
    for (const slug of [a!, b!])
      for (const x of await hiring().rolesFor(r.email, slug)) await hiring().removeMember(r.email, x.roleId, slug);
    for (const [slug, at, stage] of [
      [a!, "2030-01-02T09:00:00.000Z", "replied"],
      [b!, "2030-01-03T09:00:00.000Z", "contacted"],
    ] as const) {
      await leads().add(slug, {
        id: crypto.randomUUID(),
        name: r.name,
        email: r.email,
        company: r.company,
        message: `Hello ${slug}`,
        read: false,
        createdAt: at,
      });
      await hiring().addMember(r.email, role.id, slug, "saved", "", NOW);
      await hiring().moveMember(r.email, role.id, slug, stage, NOW); // they may already be in the role
    }
    const rows = await messagesFor(r);
    expect(rows.map((m) => m.slug).slice(0, 2)).toEqual([b, a]);
    expect(rows.find((m) => m.slug === a)?.replied).toBe(true);
    expect(rows.find((m) => m.slug === b)?.replied).toBe(false);
    const home = await homeFor(r, NOW);
    expect(home.reply.messaged).toBe(baseHome.reply.messaged + 2);
    expect(home.reply.answered).toBe(baseHome.reply.answered + 1);
  });

  it("never lists someone else's messages", async () => {
    const r = await demoRecruiter();
    const before = (await messagesFor(r)).length;
    const [a] = (await discoverableCandidates(true)).map((c) => c.slug);
    await leads().add(a!, {
      id: crypto.randomUUID(),
      name: "Other",
      email: "other@example.com",
      message: "Not yours",
      read: false,
      createdAt: NOW.toISOString(),
    });
    expect(await messagesFor(r)).toHaveLength(before);
  });
});

describe("fit against a brief", () => {
  it("counts what the brief asks for that the page shows", async () => {
    await seedDemo(NOW);
    const [c] = await discoverableCandidates(true);
    expect(fitOf("", c!)).toBeNull();
    const fit = fitOf("Node.js developer in Lagos", c!);
    expect(fit).not.toBeNull();
    expect(fit!.met).toBeLessThanOrEqual(fit!.total);
  });
});

describe("assessment message and reminder", () => {
  const HOUR = 3_600_000;
  async function sendTo(r: Awaited<ReturnType<typeof demoRecruiter>>, hoursToClose: number, reminderHours: number) {
    const role = (await hiring().listRoles(r.email))[0]!;
    const members = await hiring().members(r.email, role.id);
    const slug = members[0]!.slug;
    const id = crypto.randomUUID();
    await hiring().createAssessment(
      r.email,
      role.id,
      { id, title: "Check", instructions: "", timeLimitMin: 30, passMark: null, onePerScreen: true },
      NOW,
    );
    await hiring().putItem(r.email, id, {
      id: crypto.randomUUID(),
      position: 0,
      section: "",
      kind: "long",
      prompt: "Say hello",
      options: [],
      answerKey: null,
      guide: [{ text: "Says hello", points: 5 }],
      points: 5,
    });
    const out = await scheduleAssessment(
      r,
      id,
      {
        slugs: [slug],
        opensAt: NOW.toISOString(),
        closesAt: new Date(NOW.getTime() + hoursToClose * HOUR).toISOString(),
        message: "  Thanks for your interest.  ",
        reminderHours,
      },
      NOW,
    );
    expect(out.ok).toBe(true);
    return { id, slug };
  }

  it("keeps the recruiter's message, trimmed, with the reminder setting", async () => {
    const r = await demoRecruiter();
    const { id } = await sendTo(r, 72, 24);
    const a = await hiring().getAssessment(r.email, id);
    expect(a?.inviteMessage).toBe("Thanks for your interest.");
    expect(a?.reminderHours).toBe(24);
  });

  it("reminds a person who has not started once the window opens, and only once", async () => {
    const r = await demoRecruiter();
    const { slug } = await sendTo(r, 20, 24);
    const first = await hiring().claimReminders(NOW);
    expect(first.map((x) => x.slug)).toEqual([slug]);
    expect(await hiring().claimReminders(NOW)).toEqual([]); // already claimed: a retry sends nothing
  });

  it("does not remind early, after it closed, with reminders off, or someone who started", async () => {
    const r = await demoRecruiter();
    await sendTo(r, 72, 24); // closes in 3 days: too early
    expect(await hiring().claimReminders(NOW)).toEqual([]);
    expect(await hiring().claimReminders(new Date(NOW.getTime() + 80 * HOUR))).toEqual([]); // closed
    const off = await demoRecruiter();
    await sendTo(off, 10, 0);
    expect(await hiring().claimReminders(NOW)).toEqual([]);
  });

  it("skips anyone who already started", async () => {
    const r = await demoRecruiter();
    const { id, slug } = await sendTo(r, 20, 24);
    const inv = (await hiring().invites(r.email, id)).find((i) => i.slug === slug)!;
    await hiring().respond(slug, inv.id, true, NOW);
    await hiring().start(slug, inv.id, NOW);
    expect(await hiring().claimReminders(NOW)).toEqual([]);
  });
});

describe("another recruiter's roles", () => {
  it("cannot be added to, noted on, moved or undone, and nothing changes", async () => {
    const r = await demoRecruiter();
    const role = (await hiring().listRoles(r.email))[0]!;
    const member = (await hiring().members(r.email, role.id))[0]!;
    const other = { ...r, email: "someone-else@example.com" };
    const [free] = (await discoverableCandidates(true)).map((c) => c.slug);
    expect(await hiring().addMember(other.email, role.id, free!, "saved", "", NOW)).toBe(false);
    expect(await hiring().noteMember(other.email, role.id, member.slug, "mine now")).toBe(false);
    expect(await hiring().moveMember(other.email, role.id, member.slug, "hired", NOW)).toBe(false);
    expect(await markContacted(other, member.slug, NOW)).toEqual([]);
    await undoContacted(other, member.slug, [role.id], NOW);
    const after = (await hiring().members(r.email, role.id)).find((m) => m.slug === member.slug)!;
    expect(after.stage).toBe(member.stage);
    expect(after.note).toBe(member.note);
    expect(await messagesFor(other)).toEqual([]);
  });
});

describe("mark replied", () => {
  it("moves Saved and Contacted to Replied, leaves later stages alone, and Undo restores exactly what moved", async () => {
    const r = await demoRecruiter();
    const [a, b] = (await hiring().listRoles(r.email)).filter((x) => !x.closedAt);
    const [slug] = (await discoverableCandidates(true)).map((c) => c.slug);
    for (const x of await hiring().rolesFor(r.email, slug!)) await hiring().removeMember(r.email, x.roleId, slug!);
    await hiring().addMember(r.email, a!.id, slug!, "contacted", "", NOW);
    await hiring().addMember(r.email, b!.id, slug!, "interviewing", "", NOW);
    const moved = await markReplied(r, slug!, NOW);
    expect(moved).toEqual([{ roleId: a!.id, from: "contacted" }]);
    const stage = async (roleId: string) =>
      (await hiring().rolesFor(r.email, slug!)).find((x) => x.roleId === roleId)?.stage;
    expect(await stage(a!.id)).toBe("replied");
    expect(await stage(b!.id)).toBe("interviewing");
    await undoReplied(r, slug!, moved, NOW);
    expect(await stage(a!.id)).toBe("contacted");
  });

  it("does nothing in another recruiter's roles", async () => {
    const r = await demoRecruiter();
    const other = { ...r, email: "someone-else@example.com" };
    const role = (await hiring().listRoles(r.email))[0]!;
    const m = (await hiring().members(r.email, role.id)).find((x) => x.stage === "contacted" || x.stage === "saved");
    if (!m) return;
    expect(await markReplied(other, m.slug, NOW)).toEqual([]);
    expect((await hiring().members(r.email, role.id)).find((x) => x.slug === m.slug)?.stage).toBe(m.stage);
  });
});

describe("notifications", () => {
  it("counts everything as unread until the recruiter marks them seen, then only what is newer", async () => {
    const r = await demoRecruiter();
    const before = await noticesFor(r, NOW);
    expect(before.list.length).toBeGreaterThan(0);
    await recruiters().markNoticesSeen(r.email, new Date("2100-01-01T00:00:00.000Z"));
    const after = await noticesFor(r, NOW);
    // Closing-soon notices stay unread on purpose: they are about a deadline, not an event.
    expect(after.list.filter((n) => n.unread).every((n) => n.kind === "soon")).toBe(true);
  });

  it("never moves the read mark backwards", async () => {
    const r = await demoRecruiter();
    await recruiters().markNoticesSeen(r.email, new Date("2030-01-01T00:00:00.000Z"));
    await recruiters().markNoticesSeen(r.email, new Date("2020-01-01T00:00:00.000Z"));
    expect(await recruiters().noticesSeenAt(r.email)).toBe("2030-01-01T00:00:00.000Z");
  });
});

describe("audit trail and assessments hub", () => {
  it("lists the recruiter's own moves, sends and messages, newest first, and nothing of anyone else's", async () => {
    const r = await demoRecruiter();
    const mine = await auditFor(r);
    expect(mine.length).toBeGreaterThan(0);
    expect([...mine].sort((a, b) => b.at.localeCompare(a.at))).toEqual(mine);
    expect(mine.some((e) => e.kind === "stage")).toBe(true);
    expect(await auditFor({ ...r, email: "someone-else@example.com" })).toEqual([]);
  });

  it("shows each assessment once with its status and what waits for a mark, scoped to the recruiter", async () => {
    const r = await demoRecruiter();
    const hub = await assessmentHub(r, NOW);
    expect(hub.rows.length).toBeGreaterThan(0);
    expect(new Set(hub.rows.map((x) => x.id)).size).toBe(hub.rows.length);
    for (const row of hub.rows) expect(["draft", "open", "closing", "closed"]).toContain(row.status);
    expect((await assessmentHub({ ...r, email: "someone-else@example.com" }, NOW)).rows).toEqual([]);
  });
});
