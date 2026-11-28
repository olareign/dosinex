import "server-only";
import {
  DEMO_PEOPLE,
  DEMO_RECRUITER,
  DEMO_RECRUITER_EMAIL,
  DEMO_TALENT_EMAIL,
  DEMO_EMAIL_DOMAIN,
} from "@/content/demo-seed";
import { DEMO_SLUG_PREFIX, Site, UserRecord } from "@/content/schemas";
import { db } from "./db";
import { env } from "./env";
import { addLead, publish } from "./site";
import { finishAttempt } from "./hiring";
import { hiring, recruiters, sites, users } from "./store";
import { templateById } from "@/content/assessment-templates";
import type { Stage } from "@/content/assessments";

/*
 * The demo: one professional and one recruiter anyone can step into from the sign-in page, among five more demo
 * professionals to search. It is the real product: the seed goes through the same stores and the same `publish` as
 * a real page, and the real screens and rules run on it. What makes it a demo is only this:
 *
 *   - its accounts are flagged `is_demo`, have no password, and can only be entered through the demo button;
 *   - its page addresses start with `demo-` (reserved), so they never appear on Featured, in the sitemap or in a
 *     real recruiter's search, and a demo recruiter only ever finds demo pages;
 *   - nothing it does leaves the building: no email (lib/enquiry.ts), no payment (lib/billing.ts);
 *   - reset deletes only demo rows, and only runs while DEMO_ENABLED=true.
 */

export type DemoKind = "professional" | "recruiter";

export const demoEnabled = (): boolean => env().DEMO_ENABLED;

export const demoEmailFor = (kind: DemoKind): string =>
  kind === "recruiter" ? DEMO_RECRUITER_EMAIL : DEMO_TALENT_EMAIL;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Builds the demo through the app's own services. Safe to run twice: whatever already exists is left alone. */
export async function seedDemo(now: Date = new Date()): Promise<void> {
  for (const person of DEMO_PEOPLE) {
    if (await users().get(person.email)) continue;
    const created = await users().create({
      email: person.email,
      record: UserRecord.parse({
        id: crypto.randomUUID(),
        slug: person.slug,
        role: "engineer",
        name: person.site.profile.name,
        createdAt: now.toISOString(),
        isDemo: true,
      }),
    });
    if (created !== "ok") continue; // another request is seeding the same person right now
    await sites().create(person.slug, Site.parse({ ...person.site, updatedAt: now.toISOString() }));
    await publish(person.slug, now);
  }

  await recruiters().create({
    email: DEMO_RECRUITER_EMAIL,
    name: DEMO_RECRUITER.name,
    company: DEMO_RECRUITER.company,
    createdAt: now.toISOString(),
    // Long enough that the demo never shows "trial ended".
    trialUntil: new Date(now.getTime() + 3650 * DAY_MS).toISOString(),
    isDemo: true,
  });

  // A little history, so Leads and the shortlist are not empty on first look.
  const main = DEMO_PEOPLE[0]!;
  const shortlist = await recruiters().shortlist(DEMO_RECRUITER_EMAIL);
  if (shortlist.length === 0) {
    await recruiters().save(DEMO_RECRUITER_EMAIL, main.slug, "Strong on payments. Ask about notice period.", now);
    await recruiters().save(DEMO_RECRUITER_EMAIL, `${DEMO_SLUG_PREFIX}ngozi`, "", now);
    await addLead(
      main.slug,
      {
        name: DEMO_RECRUITER.name,
        email: DEMO_RECRUITER_EMAIL,
        company: DEMO_RECRUITER.company,
        message:
          "Hi Tolu, I came across your Collections API project on Dosinex. We're hiring a backend lead for a payments startup in Lagos. Would you be open to a short call this week?",
      },
      now,
    );
  }

  await seedHiring(now);
}

const P = (key: string) => `${DEMO_SLUG_PREFIX}${key}`;

/**
 * Roles, a pipeline with people in every stage, and one assessment with a submitted answer waiting for marking, a
 * declined invitation, and an open one for the demo professional (docs/assessments.md, ASM-18). Built through the
 * same store calls the app uses; seeded only once.
 */
async function seedHiring(now: Date): Promise<void> {
  const r = DEMO_RECRUITER_EMAIL;
  if ((await hiring().listRoles(r)).length > 0) return;
  const hour = 60 * 60 * 1000;
  const backend = crypto.randomUUID();
  const finance = crypto.randomUUID();
  const roads = crypto.randomUUID();
  await hiring().createRole(
    r,
    backend,
    {
      title: "Backend engineer",
      place: "Lagos",
      brief: "Backend engineer for payments, Node.js and PostgreSQL, 4+ years",
    },
    new Date(now.getTime() - 9 * DAY_MS),
  );
  await hiring().createRole(
    r,
    finance,
    { title: "Finance manager", place: "Abuja", brief: "Chartered accountant, IFRS reporting and audit, 5+ years" },
    new Date(now.getTime() - 6 * DAY_MS),
  );
  await hiring().createRole(
    r,
    roads,
    {
      title: "Site engineer, roads",
      place: "Enugu",
      brief: "Civil engineer for road works, site supervision, 5+ years",
    },
    new Date(now.getTime() - 3 * DAY_MS),
  );
  const put = async (role: string, key: string, path: Stage[], daysAgo: number) => {
    const t = new Date(now.getTime() - daysAgo * DAY_MS);
    await hiring().addMember(r, role, P(key), "saved", "", t);
    for (const [k, stage] of path.entries())
      await hiring().moveMember(r, role, P(key), stage, new Date(t.getTime() + (k + 1) * hour));
  };
  await put(backend, "tolu", ["contacted", "replied"], 5);
  await put(backend, "amaka", [], 2);
  await put(backend, "zainab", ["contacted"], 4);
  await put(finance, "ngozi", ["contacted", "replied", "interviewing"], 5);
  await put(finance, "musa", [], 1);
  await put(roads, "chidi", ["contacted"], 2);

  // An assessment for the backend role: a few marked automatically, one written answer waiting for the recruiter.
  const t = templateById("general")!;
  const aid = crypto.randomUUID();
  await hiring().createAssessment(
    r,
    backend,
    {
      id: aid,
      title: "Backend engineering check",
      instructions: "Answer in your own words. You may not use AI tools.",
      timeLimitMin: 30,
      passMark: 15,
      onePerScreen: true,
    },
    new Date(now.getTime() - 4 * DAY_MS),
  );
  const items = [
    {
      section: "Knowledge",
      kind: "single" as const,
      prompt:
        "Two payment callbacks for the same transfer arrive at the same time. What stops the balance being credited twice?",
      options: [
        "A longer timeout",
        "An idempotency key checked inside one transaction",
        "Retrying until it works",
        "Logging both",
      ],
      answerKey: { options: [1] },
      guide: [],
      points: 5,
    },
    {
      section: "Knowledge",
      kind: "truefalse" as const,
      prompt: "Storing money as a floating-point number is safe for naira amounts.",
      options: [],
      answerKey: { truth: false },
      guide: [],
      points: 5,
    },
    ...t.items.slice(0, 1).map((it) => ({ ...it, section: "Written" })),
  ];
  const ids = items.map(() => crypto.randomUUID());
  for (const [k, it] of items.entries()) await hiring().putItem(r, aid, { ...it, id: ids[k]!, position: k });
  const invites = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  await hiring().schedule(r, aid, {
    opensAt: new Date(now.getTime() - 2 * DAY_MS).toISOString(),
    closesAt: new Date(now.getTime() + 5 * DAY_MS).toISOString(),
    message: "Thanks for your interest in the role. This takes about 45 minutes and works on a phone.",
    reminderHours: 24,
    slugs: [P("amaka"), P("zainab"), P("tolu")],
    ids: invites,
    since: new Date(0),
    limit: 1000,
    now: new Date(now.getTime() - 2 * DAY_MS),
  });
  // Amaka took it yesterday: answered, left the tab once, waiting for a mark on the written answer.
  const started = new Date(now.getTime() - DAY_MS);
  await hiring().respond(P("amaka"), invites[0]!, true, started);
  await hiring().start(P("amaka"), invites[0]!, started);
  await hiring().logEvent(invites[0]!, "started", "", started);
  await hiring().saveAnswer(invites[0]!, ids[0]!, { choice: [1] }, new Date(started.getTime() + 3 * 60_000));
  await hiring().saveAnswer(invites[0]!, ids[1]!, { truth: false }, new Date(started.getTime() + 5 * 60_000));
  await hiring().logEvent(invites[0]!, "blur", "12 seconds", new Date(started.getTime() + 9 * 60_000));
  await hiring().saveAnswer(
    invites[0]!,
    ids[2]!,
    {
      text: "I built the customer onboarding flow for a lending app: I designed the API, wrote the PostgreSQL schema and cut sign-up time from four days to one. Approval rates went up because fewer people dropped off halfway.",
    },
    new Date(started.getTime() + 21 * 60_000),
  );
  await finishAttempt(invites[0]!, false, new Date(started.getTime() + 24 * 60_000));
  await hiring().rate(P("amaka"), invites[0]!, 4, "");
  // Zainab declined; Tolu (the demo professional) has an open invitation to try.
  await hiring().respond(P("zainab"), invites[1]!, false, new Date(now.getTime() - DAY_MS));
}

/** Deletes every demo row and nothing else. Live rows cannot match: their addresses cannot start with `demo-`. */
export async function clearDemo(): Promise<void> {
  const prefix = `${DEMO_SLUG_PREFIX}%`;
  const domain = `%@${DEMO_EMAIL_DOMAIN}`;
  await db().batch([
    { text: "delete from recruiters where is_demo = true and email like $1", params: [domain] },
    { text: "delete from payments where email like $1", params: [domain] },
    { text: "delete from leads where slug like $1", params: [prefix] },
    { text: "delete from tailored_cvs where slug like $1", params: [prefix] },
    { text: "delete from tailored_undo where slug like $1", params: [prefix] },
    { text: "delete from stats_daily where slug like $1", params: [prefix] },
    { text: "delete from stats_projects where slug like $1", params: [prefix] },
    { text: "delete from stats_cv where slug like $1", params: [prefix] },
    { text: "delete from sites where slug like $1", params: [prefix] },
    { text: "delete from users where is_demo = true and slug like $1", params: [prefix] },
  ]);
}

/** Puts the demo back to how it started. Refuses unless the demo is switched on. */
export async function resetDemo(now: Date = new Date()): Promise<boolean> {
  if (!demoEnabled()) return false;
  await clearDemo();
  await seedDemo(now);
  return true;
}

/** Makes sure the demo exists before someone steps into it (first use after a deploy or a reset). */
export async function ensureDemo(now: Date = new Date()): Promise<void> {
  const [talent, recruiter] = await Promise.all([
    users().get(DEMO_TALENT_EMAIL),
    recruiters().get(DEMO_RECRUITER_EMAIL),
  ]);
  if (!talent || !recruiter) await seedDemo(now);
}
