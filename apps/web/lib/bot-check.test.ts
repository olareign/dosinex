import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TURNSTILE_ACTIONS } from "./turnstile-actions";

/** Every form on the sign-in pages stops at the bot check: nothing behind it runs when Cloudflare says no. */

const asked: string[] = [];
const work = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("next/server", () => ({ after: work }));
vi.mock("next-auth", () => ({ AuthError: class extends Error {}, CredentialsSignin: class extends Error {} }));
vi.mock("@/lib/turnstile", () => ({
  verifyTurnstile: async (_token: unknown, _ip: string, action: string) => {
    asked.push(action);
    return "failed";
  },
  turnstileMessage: () => "Not human",
}));
vi.mock("@/lib/auth", () => ({ signIn: work }));
vi.mock("@/lib/ratelimit", () => ({
  clientIp: () => "ip",
  allowSignup: work,
  allowLoginAttempt: work,
  allowResetRequest: work,
}));
vi.mock("@/lib/accounts", () => ({ registerAccount: work, onboard: work, getUserRecord: work }));
vi.mock("@/lib/recruiters", async () => {
  const { z } = await import("zod");
  return {
    registerRecruiter: work,
    createRecruiter: work,
    getRecruiter: async () => null,
    RecruiterInput: z.object({ name: z.string().min(1), company: z.string().min(1) }),
  };
});
vi.mock("@/lib/session", () => ({ requireUser: async () => ({ id: "u", email: "ada@example.test" }) }));
vi.mock("@/lib/credentials", () => ({ getCredentials: work, resetPassword: work }));
vi.mock("@/lib/email", () => ({ sendEmail: work }));
vi.mock("@/lib/env", () => ({ publicSiteUrl: () => new URL("https://dosinex.com") }));
vi.mock("@/lib/password-reset", () => ({ requestPasswordReset: work, sendPasswordChangedNotice: work }));
vi.mock("@/lib/store", () => ({ credentialKv: work, credentialStore: work }));
vi.mock("@/lib/admin-session", () => ({
  auth: () => ({ password: work, code: work, finishSetup: work, choosePassword: work, forgot: work }),
  stepToken: async () => "step",
  openSession: work,
  endSession: work,
  rememberStep: work,
}));

const { signInWithPassword } = await import("@/app/(auth)/login/actions");
const { signUp, signUpRecruiter } = await import("@/app/(auth)/signup/actions");
const { requestReset } = await import("@/app/(auth)/forgot-password/actions");
const { completeReset } = await import("@/app/(auth)/reset-password/actions");
const { claimSite, startRecruiting } = await import("@/app/(auth)/onboarding/actions");
const admin = await import("@/app/(platform)/admin/access-actions");

const long = "a long enough password 7";
const person = { name: "Ada Obi", email: "ada@example.test", password: long, agree: "on" };
const page = { slug: "ada-obi", headline: "Civil engineer" };

type Action = (prev: never, form: FormData) => Promise<object>;
const FORMS: [string, Action, Record<string, string>][] = [
  ["login", signInWithPassword, { identifier: "ada", password: long }],
  ["signup", signUp, { ...person, ...page }],
  ["signup-recruiter", signUpRecruiter, { ...person, company: "Northstar" }],
  ["forgot-password", requestReset, { identifier: "ada" }],
  ["reset-password", completeReset, { token: "t", newPassword: long, confirm: long }],
  ["onboarding", claimSite, { ...page, name: "Ada Obi", firstName: "Ada" }],
  ["onboarding-recruiter", startRecruiting, { name: "Ada Obi", company: "Northstar" }],
  ["admin-login", admin.passwordAction, { email: person.email, password: long }],
  ["admin-code", admin.codeAction, { code: "123456" }],
  ["admin-setup", admin.setupAction, { code: "123456" }],
  ["admin-forgot", admin.forgotAction, { email: person.email }],
  ["admin-invite", admin.acceptInviteAction, { token: "t", password: long, again: long }],
  ["admin-reset", admin.resetPasswordAction, { token: "t", password: long, again: long }],
];

beforeEach(() => {
  asked.length = 0;
  work.mockClear();
});

describe("bot check on every sign-in form", () => {
  it.each(FORMS)("%s stops when the check fails", async (name, action, fields) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    const state = await action({} as never, form);
    expect(asked).toEqual([name]);
    expect(Object.values(state)).toContain("Not human");
    expect(work).not.toHaveBeenCalled();
  });

  it("covers every named form, and each one shows the widget", () => {
    expect(FORMS.map(([name]) => name).sort()).toEqual([...TURNSTILE_ACTIONS].sort());
    const dir = join(process.cwd(), "app/(auth)");
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("Form.tsx"));
    const source = [...files.map((f) => join(dir, f)), join(process.cwd(), "components/admin/AccessForms.tsx")]
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    for (const name of TURNSTILE_ACTIONS) expect(source, name).toContain(`"${name}"`);
  });
});
