"use server";

import { headers } from "next/headers";
import { AuthError } from "next-auth";
import { z } from "zod";
import { NewPassword, OnboardingInput } from "@/content/schemas";
import { registerAccount } from "@/lib/accounts";
import { checkSignupCode, claimAtSignup } from "@/lib/referrals";
import { signIn } from "@/lib/auth";
import { allowSignup, clientIp } from "@/lib/ratelimit";
import { turnstileMessage, verifyTurnstile } from "@/lib/turnstile";
import { registerRecruiter, RecruiterInput } from "@/lib/recruiters";

export type SignupField = "name" | "email" | "slug" | "headline" | "password" | "agree" | "referral";
export type SignupState = {
  values?: Partial<Record<Exclude<SignupField, "password" | "agree">, string>> & { agree?: boolean };
  fieldErrors?: Partial<Record<SignupField, string>>;
  formError?: string;
};

const Fields = z.object({
  name: OnboardingInput.shape.name,
  email: z
    .email("Enter a valid email address")
    .max(254)
    .transform((v) => v.toLowerCase()),
  slug: OnboardingInput.shape.slug,
  headline: OnboardingInput.shape.headline,
  password: NewPassword,
  // A checked box posts "on"; anything else (no box, a forged post) is a refusal. The form checks too, but a server
  // action is a public endpoint, so nobody joins without agreeing even if the form is bypassed.
  agree: z.literal("on", "You need to agree to the Terms of service and Privacy policy to create a page"),
});

/** "Ada Obi Smith" → "Ada": the name used on buttons such as "WhatsApp Ada". */
const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export async function signUp(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const raw = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? "").trim(),
    slug: String(formData.get("slug") ?? ""),
    headline: String(formData.get("headline") ?? ""),
    password: String(formData.get("password") ?? ""),
    agree: String(formData.get("agree") ?? ""),
  };
  const values = {
    name: raw.name,
    email: raw.email,
    slug: raw.slug,
    headline: raw.headline,
    referral: String(formData.get("referral") ?? "").slice(0, 40),
    agree: raw.agree === "on",
  };

  const parsed = Fields.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: SignupState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as SignupField;
      fieldErrors[field] ??= issue.message;
    }
    return { values, fieldErrors };
  }
  const data = parsed.data;

  const ip = clientIp(await headers());
  const human = turnstileMessage(await verifyTurnstile(formData.get("cf-turnstile-response"), ip, "signup"));
  if (human) return { values, formError: human };
  if (!(await allowSignup(ip))) {
    return { values, formError: "Too many sign-ups from this network. Try again in an hour." };
  }

  const referral = await checkSignupCode(values.referral);
  if (referral.error) return { values, fieldErrors: { referral: referral.error } };

  const result = await registerAccount({
    email: data.email,
    password: data.password,
    role: "engineer",
    input: { slug: data.slug, name: data.name, firstName: firstNameOf(data.name), headline: data.headline },
  });
  if (!result.ok) {
    return result.reason === "SLUG_TAKEN"
      ? { values, fieldErrors: { slug: "That address is taken. Try another." } }
      : { values, fieldErrors: { email: "That email already has an account. Sign in, or reset your password." } };
  }

  await claimAtSignup(data.email, data.slug, referral.code);

  try {
    await signIn("credentials", { identifier: data.email, password: data.password, redirectTo: "/dashboard/setup" });
  } catch (err) {
    if (err instanceof AuthError) {
      // The account exists; only the automatic sign-in failed.
      return { values, formError: "Your account is ready. Sign in to continue." };
    }
    throw err; // the success redirect
  }
  return {};
}

export type RecruiterSignupField = "name" | "company" | "email" | "password" | "agree";
export type RecruiterSignupState = {
  values?: Partial<Record<Exclude<RecruiterSignupField, "password" | "agree">, string>> & { agree?: boolean };
  fieldErrors?: Partial<Record<RecruiterSignupField, string>>;
  formError?: string;
};

const RecruiterFields = RecruiterInput.extend({
  email: Fields.shape.email,
  password: NewPassword,
  agree: z.literal("on", "You need to agree to the Terms of service and Privacy policy to create an account"),
});

/** "I'm hiring": a recruiter account with a free trial. No page is created. */
export async function signUpRecruiter(_prev: RecruiterSignupState, formData: FormData): Promise<RecruiterSignupState> {
  const raw = {
    name: String(formData.get("name") ?? ""),
    company: String(formData.get("company") ?? ""),
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    agree: String(formData.get("agree") ?? ""),
  };
  const values = { name: raw.name, company: raw.company, email: raw.email, agree: raw.agree === "on" };
  const parsed = RecruiterFields.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: RecruiterSignupState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as RecruiterSignupField] ??= issue.message;
    return { values, fieldErrors };
  }
  const ip = clientIp(await headers());
  const human = turnstileMessage(await verifyTurnstile(formData.get("cf-turnstile-response"), ip, "signup-recruiter"));
  if (human) return { values, formError: human };
  if (!(await allowSignup(ip))) {
    return { values, formError: "Too many sign-ups from this network. Try again in an hour." };
  }
  const { email, password, name, company } = parsed.data;
  const result = await registerRecruiter({ email, password, input: { name, company } });
  if (!result.ok) {
    return { values, fieldErrors: { email: "That email already has an account. Sign in, or reset your password." } };
  }
  try {
    await signIn("credentials", { identifier: email, password, redirectTo: "/recruit" });
  } catch (err) {
    if (err instanceof AuthError) return { values, formError: "Your account is ready. Sign in to continue." };
    throw err;
  }
  return {};
}
