import "server-only";
import {
  DEMO_PEOPLE,
  DEMO_RECRUITER,
  DEMO_RECRUITER_EMAIL,
  DEMO_TALENT_EMAIL,
  DEMO_EMAIL_DOMAIN,
} from "@/content/demo-seed";
import { PRODUCTS } from "@/content/billing";
import { setReferralCode } from "@dosinex/shared";
import { DEMO_SLUG_PREFIX, Site, UserRecord } from "@/content/schemas";
import { db } from "./db";
import { env } from "./env";
import { addLead, publish } from "./site";
import { seedAssessmentLibrary } from "./demo-assessments";
import { finishAttempt } from "./hiring";
import { hiring, recruiters, referrals, sites, users } from "./store";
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

  await seedPlan(now);
  await seedReferrals(now);
  await seedHiring(now);
}

/**
 * Tolu is eight days into Plus, so the demo shows the plan's tag, a receipt and a payment that did not go through. Added
 * directly: no real payment can stand behind it. It has no receipt number, because those belong to real payments.
 */
async function seedPlan(now: Date): Promise<void> {
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY_MS).toISOString();
  const plus = PRODUCTS.talent_30;
  await db().batch([
    {
      text: `insert into payments (reference, email, product, amount_kobo, status, created_at, settled_at)
             values ('dsx_00000000000000000000000000de3001', $1, $2, $3, 'paid', $4, $4), ('dsx_00000000000000000000000000de3002', $1, 'talent_7', $5, 'failed', $6, $6)
             on conflict do nothing`,
      params: [DEMO_TALENT_EMAIL, plus.id, plus.amountKobo, at(8), PRODUCTS.talent_7.amountKobo, at(9)],
    },
    {
      text: "update users set pro_until = $2 where email = $1 and is_demo and pro_until is null",
      params: [DEMO_TALENT_EMAIL, at(8 - plus.days)],
    },
  ]);
}

/** Referrals in each state, seen only while an Owner has referrals switched on. Demo codes work for nobody else. */
async function seedReferrals(now: Date): Promise<void> {
  const [main, ...others] = DEMO_PEOPLE;
  if (await referrals().hasReferrer(others[0]!.email)) return;
  await setReferralCode(db(), main!.email, "tolu-refers", now);
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS).toISOString();
  await db().batch(
    others.slice(0, 3).flatMap(({ email }, i) => {
      const id = crypto.randomUUID();
      const counted = i > 0 ? ago(i) : null;
      return [
        {
          text: `insert into referrals (id, referrer_email, referred_email, code, counts_on, created_at, counted_at)
                 values ($1::uuid, $2, $3, 'tolu-refers', 'first_payment', $4, $5) on conflict do nothing`,
          params: [id, main!.email, email, ago(i + 3), counted],
        },
        ...(counted
          ? [
              {
                text: `insert into referral_rewards (referral_id, referrer_email, kind, amount_kobo, status, created_at, settled_at)
                       select $1::uuid, $2, 'cash', 50000, $3::text, $4, $5 where exists (select 1 from referrals where id = $1::uuid)`,
                params: [id, main!.email, i === 1 ? "open" : "paid", counted, i === 1 ? null : counted],
              },
            ]
          : []),
      ];
    }),
  );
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

  // An assessment for the backend role, long enough (12 questions in two sections) to show the question map. Amaka
  // took it: the multiple-choice part is marked automatically; one written answer waits for the recruiter.
  const t = templateById("general")!;
  const choice = (prompt: string, options: string[], right: number) => ({
    section: "Knowledge",
    kind: "single" as const,
    prompt,
    options,
    answerKey: { options: [right] },
    guide: [],
    points: 2,
  });
  const truth = (prompt: string, right: boolean) => ({
    section: "Knowledge",
    kind: "truefalse" as const,
    prompt,
    options: [],
    answerKey: { truth: right },
    guide: [],
    points: 2,
  });
  const items = [
    choice(
      "Two payment callbacks for the same transfer arrive at the same time. What stops the balance being credited twice?",
      [
        "A longer timeout",
        "An idempotency key checked inside one transaction",
        "Retrying until it works",
        "Logging both",
      ],
      1,
    ),
    truth("Storing money as a floating-point number is safe for naira amounts.", false),
    choice(
      "Which index helps most for `where tenant_id = $1 order by created_at desc limit 20`?",
      ["(created_at)", "(tenant_id, created_at desc)", "(tenant_id) and (created_at) separately", "No index"],
      1,
    ),
    truth("A webhook should be verified over the exact raw bytes of the request body.", true),
    choice(
      "A provider call times out. What should the payment be marked as?",
      ["Failed", "Unconfirmed, then checked with the provider", "Successful", "Deleted"],
      1,
    ),
    choice(
      "Where should a job that sends an email after a sale run?",
      ["Inside the sale transaction", "After commit, claimed so a retry cannot send twice", "In the browser", "Never"],
      1,
    ),
    truth("Every query in a multi-tenant app should filter by the tenant.", true),
    choice(
      "Two people try to buy the last unit at once. What prevents a double sale?",
      ["Locking the stock row in the transaction", "A loading spinner", "Caching the count", "Retrying later"],
      0,
    ),
    truth("A database migration that has already run in production can be edited safely.", false),
    choice(
      "What should an API return for another tenant's record id?",
      ["403 Forbidden", "404 Not found", "200 with empty data", "500"],
      1,
    ),
    ...t.items.slice(0, 2).map((it) => ({ ...it, section: "Written" })),
  ];
  const total = items.reduce((sum, it) => sum + it.points, 0);
  const aid = crypto.randomUUID();
  await hiring().createAssessment(
    r,
    backend,
    {
      id: aid,
      title: "Backend engineering check",
      instructions: "Answer in your own words. You may not use AI tools.",
      timeLimitMin: 30,
      passMark: Math.round(total * 0.6),
      onePerScreen: true,
    },
    new Date(now.getTime() - 4 * DAY_MS),
  );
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
  // Amaka took it yesterday: every choice answered (two wrong), one written answer, left the tab once.
  const started = new Date(now.getTime() - DAY_MS);
  await hiring().respond(P("amaka"), invites[0]!, true, started);
  await hiring().start(P("amaka"), invites[0]!, started);
  await hiring().logEvent(invites[0]!, "started", "", started);
  const picks: Record<number, { choice: number[] } | { truth: boolean }> = {
    0: { choice: [1] },
    1: { truth: false },
    2: { choice: [0] },
    3: { truth: true },
    4: { choice: [1] },
    5: { choice: [1] },
    6: { truth: true },
    7: { choice: [0] },
    8: { truth: true },
    9: { choice: [1] },
  };
  for (const [k, value] of Object.entries(picks))
    await hiring().saveAnswer(
      invites[0]!,
      ids[Number(k)]!,
      value,
      new Date(started.getTime() + (Number(k) + 1) * 60_000),
    );
  await hiring().logEvent(invites[0]!, "blur", "12 seconds", new Date(started.getTime() + 9 * 60_000));
  await hiring().saveAnswer(
    invites[0]!,
    ids[10]!,
    {
      text: "I built the customer onboarding flow for a lending app: I designed the API, wrote the PostgreSQL schema and cut sign-up time from four days to one. Approval rates went up because fewer people dropped off halfway.",
    },
    new Date(started.getTime() + 21 * 60_000),
  );
  await finishAttempt(invites[0]!, false, new Date(started.getTime() + 24 * 60_000));
  await hiring().rate(P("amaka"), invites[0]!, 4, "");
  // Zainab declined; Tolu (the demo professional) has an open invitation to try.
  await hiring().respond(P("zainab"), invites[1]!, false, new Date(now.getTime() - DAY_MS));

  // Every curated template and every question type, with people at each stage (lib/demo-assessments.ts).
  const trainee = crypto.randomUUID();
  await hiring().createRole(
    r,
    trainee,
    {
      title: "Graduate trainee programme",
      place: "Lagos",
      brief: "Graduates for nursing, teaching, sales and admin tracks",
    },
    new Date(now.getTime() - 2 * DAY_MS),
  );
  await put(trainee, "tolu", [], 2);
  await put(trainee, "musa", ["contacted"], 1);
  await seedAssessmentLibrary(r, { backend, finance, roads, trainee }, P, now);
}

/** Deletes every demo row and nothing else. Live rows cannot match: their addresses cannot start with `demo-`. */
export async function clearDemo(): Promise<void> {
  const prefix = `${DEMO_SLUG_PREFIX}%`;
  const domain = `%@${DEMO_EMAIL_DOMAIN}`;
  await db().batch([
    { text: "delete from recruiters where is_demo = true and email like $1", params: [domain] },
    {
      text: "delete from referral_rewards where referrer_email like $1",
      params: [domain],
    },
    { text: "delete from referrals where referrer_email like $1", params: [domain] },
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
