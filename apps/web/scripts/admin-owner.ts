/**
 * The first Owner of the admin console, and the way back in for an Owner who lost their phone and backup codes.
 *
 *   pnpm admin:owner --email you@company.com --name "Your Name"   # creates the Owner, or a new link if never used
 *   pnpm admin:owner --email you@company.com --reset-two-step     # their next sign-in sets up a new app
 *
 * Everyone after the first Owner is invited from the console, so this refuses to add a second one. Reads DATABASE_URL and
 * NEXT_PUBLIC_SITE_URL from the environment or .env.local. It prints a one-time link: open it yourself, share it with nobody.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { AdminEmail, AdminName } from "@dosinex/shared";
import { hashToken, newToken } from "../lib/admin-auth/secrets";
import { neonDb } from "../lib/db/neon";
import { adminAccountStore, type Actor } from "../lib/store/admins";

const DAY = 24 * 60 * 60_000;

function fail(message: string): never {
  console.error(`admin: ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" }, "reset-two-step": { type: "boolean" } },
  });
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) fail("DATABASE_URL is not set");
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) fail("NEXT_PUBLIC_SITE_URL is not set, so the link would point nowhere");
  const email = AdminEmail.safeParse(values.email ?? "");
  if (!email.success) fail(`--email: ${email.error.issues[0]?.message}`);

  console.log(`admin: database ${new URL(url).host}`);
  const db = neonDb(url);
  const store = adminAccountStore(() => db);
  const now = new Date();
  const found = await store.byEmail(email.data);
  const script = (a: { id: string }): Actor => ({ id: a.id, name: "Setup script", email: email.data });

  if (values["reset-two-step"]) {
    if (!found || found.role !== "owner" || found.status !== "active") fail("that is not an active Owner");
    const result = await store.resetTwoStep(
      found.id,
      script(found),
      { action: "two_step", detail: `Reset two-step sign-in for ${found.name} from the server`, target: found.email },
      now,
    );
    if (result !== "ok") fail("nothing was changed");
    return console.log("admin: done. Sign in with your password to connect a new authenticator app.");
  }

  const token = newToken();
  const link = { tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + DAY) };
  if (found) {
    if (found.role !== "owner" || found.status !== "invited")
      fail("that person already has an admin account. Use “Forgot your password?” on the sign-in page.");
    await store.addLink(found.id, "invite", link, now);
  } else {
    if ((await store.list()).some((a) => a.role === "owner"))
      fail("there is already an Owner. Ask them to invite you from Team.");
    const name = AdminName.safeParse(values.name ?? "");
    if (!name.success) fail(`--name: ${name.error.issues[0]?.message}`);
    const added = await store.invite(
      { id: randomUUID(), email: email.data, name: name.data, role: "owner" },
      link,
      null,
      now,
    );
    if (!added) fail("that email was added a moment ago. Run this again.");
  }
  console.log("admin: open this link within 24 hours to choose your password. It works once:\n");
  console.log(`  ${new URL(`/admin/invite?token=${token}`, site)}\n`);
}

main().catch((err: unknown) => fail(err instanceof Error ? err.message : String(err)));
