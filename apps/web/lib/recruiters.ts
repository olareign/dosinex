import "server-only";
import { z } from "zod";
import { currentSettings } from "./plans";
import { NewPassword } from "@/content/schemas";
import { recordActivity } from "./activity";
import { getCredentials, setPassword } from "./credentials";
import { recruiters, users } from "./store";
import type { RecruiterRecord } from "./store/recruiters";

/** Setting up a recruiter account: one per sign-in, and never on an email that already owns a page. */

export const RecruiterInput = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120, "At most 120 characters"),
  company: z.string().trim().min(1, "Enter your company or agency").max(160, "At most 160 characters"),
});
export type RecruiterInput = z.infer<typeof RecruiterInput>;

export const getRecruiter = (email: string): Promise<RecruiterRecord | null> => recruiters().get(email);

export type CreateRecruiterResult =
  { ok: true; record: RecruiterRecord } | { ok: false; reason: "HAS_PAGE" | "EXISTS" };

export async function createRecruiter(args: {
  email: string;
  input: RecruiterInput;
  isDemo?: boolean;
  now?: Date;
}): Promise<CreateRecruiterResult> {
  const now = args.now ?? new Date();
  const email = args.email.trim().toLowerCase();
  if (await users().get(email)) return { ok: false, reason: "HAS_PAGE" };
  const record: RecruiterRecord = {
    email,
    name: args.input.name,
    company: args.input.company,
    createdAt: now.toISOString(),
    trialUntil: new Date(
      now.getTime() + (await currentSettings()).recruiter.trialDays * 24 * 60 * 60 * 1000,
    ).toISOString(),
    isDemo: args.isDemo ?? false,
  };
  if (!(await recruiters().create(record))) return { ok: false, reason: "EXISTS" };
  await recordActivity({ type: "recruiter", email, detail: "Created a recruiter account", at: now });
  return { ok: true, record };
}

/**
 * Self-service recruiter sign-up: the account and its password in one step. Refused (never overwritten) for an email
 * that already has a page, a recruiter account or a password, so nobody can take over someone else's sign-in.
 */
export async function registerRecruiter(args: {
  email: string;
  password: string;
  input: RecruiterInput;
  now?: Date;
}): Promise<{ ok: true } | { ok: false; reason: "EMAIL_TAKEN" }> {
  const email = args.email.trim().toLowerCase();
  const password = NewPassword.parse(args.password);
  if ((await getCredentials(email)) || (await recruiters().get(email))) return { ok: false, reason: "EMAIL_TAKEN" };
  const created = await createRecruiter({ email, input: RecruiterInput.parse(args.input), now: args.now });
  if (!created.ok) return { ok: false, reason: "EMAIL_TAKEN" };
  const saved = await setPassword({ email, password, now: args.now });
  if (!saved.ok) {
    await recruiters().remove(email);
    return { ok: false, reason: "EMAIL_TAKEN" };
  }
  return { ok: true };
}
