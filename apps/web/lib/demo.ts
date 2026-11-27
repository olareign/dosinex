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
import { recruiters, sites, users } from "./store";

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

export const demoEmailFor = (kind: DemoKind): string => (kind === "recruiter" ? DEMO_RECRUITER_EMAIL : DEMO_TALENT_EMAIL);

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
  const [talent, recruiter] = await Promise.all([users().get(DEMO_TALENT_EMAIL), recruiters().get(DEMO_RECRUITER_EMAIL)]);
  if (!talent || !recruiter) await seedDemo(now);
}
