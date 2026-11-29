/**
 * Fills a LOCAL database with made-up review data, so every flow can be clicked through with a real sign-in (not just
 * the one-tap demo): six professionals from different fields, published and findable, a recruiter with a shortlist,
 * and enquiries in the first professional's Leads.
 *
 *   pnpm seed:review
 *
 * Refuses to run against anything but a local database (the review harness's `*.local.test` host or localhost), so it
 * can never write fake people into production. Passwords go to `.credentials.local` (git-ignored), never the console.
 * Everyone here is fictitious; emails use the reserved `example.test` domain.
 */
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { Redis } from "@upstash/redis";
import { DEMO_PEOPLE } from "../content/demo-seed";
import { Site, UserRecord } from "../content/schemas";
import { setPassword } from "../lib/credential-store";
import { neonDb } from "../lib/db/neon";
import { credStore } from "../lib/store/credentials";
import { leadStore } from "../lib/store/leads";
import { recruiterStore } from "../lib/store/recruiters";
import { siteStore } from "../lib/store/sites";
import { userStore } from "../lib/store/users";

const DOMAIN = "example.test";
const FILE = ".credentials.local";

function fail(message: string): never {
  console.error(`seed:review: ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.DATABASE_URL ?? "";
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  if (!/(\.local\.test|^localhost|^127\.0\.0\.1)$/.test(host))
    fail(`refusing to seed a non-local database (${host || "no DATABASE_URL"})`);

  const db = neonDb(url);
  const redis = new Redis({ url: process.env.UPSTASH_REDIS_REST_URL!, token: process.env.UPSTASH_REDIS_REST_TOKEN! });
  const users = userStore(() => db);
  const creds = credStore(() => db);
  const recruiters = recruiterStore(() => db);
  const leads = leadStore(() => db);
  const sites = siteStore(
    () => db,
    async (slug) => {
      await redis.sadd("sites", slug);
    },
  );
  const now = new Date();
  const lines: string[] = [];
  const password = () => randomBytes(12).toString("base64url");

  for (const [i, person] of DEMO_PEOPLE.entries()) {
    const key = person.slug.replace(/^demo-/, "");
    const slug = `${key}-review`;
    const email = `${key}@${DOMAIN}`;
    if (await users.get(email)) continue;
    await users.create({
      email,
      record: UserRecord.parse({
        id: crypto.randomUUID(),
        slug,
        role: "engineer",
        name: person.site.profile.name,
        createdAt: now.toISOString(),
      }),
    });
    const site = Site.parse({
      ...person.site,
      profile: { ...person.site.profile, publicEmail: email },
      // The first professional opts out of Featured, so reviewers see both choices.
      settings: { ...person.site.settings, showInShowcase: i !== 0 },
      updatedAt: now.toISOString(),
    });
    await sites.create(slug, site);
    await sites.publish(slug, { doc: { ...site, publishedAt: now.toISOString() }, publishedAt: now.toISOString() });
    const pw = password();
    await setPassword(creds, { email, password: pw, username: slug });
    lines.push(`professional  /${slug}  username=${slug}  email=${email}  password=${pw}`);
    // Some page views, so Featured has a ranking and the overview has a chart.
    for (let d = 0; d < 7; d++) {
      const day = new Date(now.getTime() - d * 86_400_000).toISOString().slice(0, 10);
      await redis.set(`views:${slug}:${day}`, String(5 + ((i * 7 + d * 3) % 23)));
    }
  }

  const recruiterEmail = `recruiter@${DOMAIN}`;
  if (!(await recruiters.get(recruiterEmail))) {
    await recruiters.create({
      email: recruiterEmail,
      name: "Bisi Oladipo",
      company: "Northstar Hiring (review)",
      createdAt: now.toISOString(),
      trialUntil: new Date(now.getTime() + 14 * 86_400_000).toISOString(),
      isDemo: false,
    });
    const pw = password();
    await setPassword(creds, { email: recruiterEmail, password: pw });
    lines.push(`recruiter     email=${recruiterEmail}  password=${pw}`);
    await recruiters.save(recruiterEmail, "tolu-review", "Strong payments background.", now);
    await recruiters.save(recruiterEmail, "ngozi-review", "", now);
    for (const [name, company, message] of [
      [
        "Bisi Oladipo",
        "Northstar Hiring (review)",
        "Hi Tolu, we're hiring a backend lead for a payments team in Lagos. Open to a call?",
      ],
      ["Femi A.", undefined, "Saw your Collections API project. Do you take contract work?"],
    ] as const) {
      await leads.add("tolu-review", {
        id: crypto.randomUUID(),
        name,
        email: name === "Bisi Oladipo" ? recruiterEmail : `visitor@${DOMAIN}`,
        ...(company ? { company } : {}),
        message,
        createdAt: now.toISOString(),
        read: false,
      });
    }
  }

  if (lines.length) {
    appendFileSync(FILE, `# seed:review ${now.toISOString()} (local review database only)\n${lines.join("\n")}\n`, {
      mode: 0o600,
    });
  }
  console.log(`seed:review: ${lines.length} account(s) created. Sign-in details are in ${FILE}.`);
}

void main();
