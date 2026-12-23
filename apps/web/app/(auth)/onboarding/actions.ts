"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { OnboardingInput } from "@/content/schemas";
import { onboard } from "@/lib/accounts";
import { clientIp } from "@/lib/ratelimit";
import { createRecruiter, getRecruiter, RecruiterInput } from "@/lib/recruiters";
import { requireUser } from "@/lib/session";
import { turnstileMessage, verifyTurnstile } from "@/lib/turnstile";

export type OnboardingField = keyof OnboardingInput;
export type OnboardingState = {
  values?: Partial<Record<OnboardingField, string>>;
  fieldErrors?: Partial<Record<OnboardingField, string>>;
  formError?: string;
};

const FIELDS: OnboardingField[] = ["slug", "name", "firstName", "headline"];

export async function claimSite(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  // Server Actions are public endpoints: authenticate here, not only in the page.
  const user = await requireUser();
  if (await getRecruiter(user.email)) redirect("/recruit");

  const values = Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? "")])) as Record<
    OnboardingField,
    string
  >;
  const parsed = OnboardingInput.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: OnboardingState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as OnboardingField;
      fieldErrors[field] ??= issue.message;
    }
    return { values, fieldErrors };
  }

  const human = turnstileMessage(
    await verifyTurnstile(formData.get("cf-turnstile-response"), clientIp(await headers()), "onboarding"),
  );
  if (human) return { values, formError: human };

  const result = await onboard({
    userId: user.id,
    email: user.email,
    role: "engineer",
    input: parsed.data,
  });

  if (!result.ok && result.reason === "SLUG_TAKEN") {
    return { values, fieldErrors: { slug: "That address is taken. Try another." } };
  }
  // Success, or this account was already set up (e.g. double submit): either way the dashboard is next.
  redirect("/dashboard");
}

export type RecruiterField = keyof RecruiterInput;
export type RecruiterState = {
  values?: Partial<Record<RecruiterField, string>>;
  fieldErrors?: Partial<Record<RecruiterField, string>>;
  formError?: string;
};

/** "I'm hiring": a recruiter account instead of a page. Starts a free trial; no card needed. */
export async function startRecruiting(_prev: RecruiterState, formData: FormData): Promise<RecruiterState> {
  const user = await requireUser();
  const values = { name: String(formData.get("name") ?? ""), company: String(formData.get("company") ?? "") };
  const parsed = RecruiterInput.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: RecruiterState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as RecruiterField] ??= issue.message;
    return { values, fieldErrors };
  }
  const human = turnstileMessage(
    await verifyTurnstile(formData.get("cf-turnstile-response"), clientIp(await headers()), "onboarding-recruiter"),
  );
  if (human) return { values, formError: human };
  const result = await createRecruiter({ email: user.email, input: parsed.data });
  if (!result.ok && result.reason === "HAS_PAGE") redirect("/dashboard");
  // Created, or already a recruiter (double submit): the recruiter area is next either way.
  redirect("/recruit");
}
