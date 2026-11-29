import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  register: vi.fn(),
  signIn: vi.fn(),
  allowed: true,
  human: "off" as "ok" | "off" | "failed" | "unavailable",
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-auth", () => ({ AuthError: class AuthError extends Error {} }));
vi.mock("@/lib/accounts", () => ({ registerAccount: state.register }));
vi.mock("@/lib/auth", () => ({ signIn: state.signIn }));
vi.mock("@/lib/recruiters", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/recruiters")>()),
  registerRecruiter: state.register,
}));
vi.mock("@/lib/env", () => ({ isAdminEmail: () => false }));
vi.mock("@/lib/ratelimit", () => ({ allowSignup: async () => state.allowed, clientIp: () => "203.0.113.9" }));
vi.mock("@/lib/turnstile", async (importOriginal) => ({
  turnstileMessage: (await importOriginal<typeof import("@/lib/turnstile")>()).turnstileMessage,
  verifyTurnstile: async () => state.human,
}));

const { signUp } = await import("./actions");

const form = (over: Record<string, string | null> = {}) => {
  const data = new FormData();
  const fields: Record<string, string | null> = {
    name: "Ada Obi",
    email: "ada@example.com",
    slug: "ada-obi",
    headline: "Software Engineer",
    password: "a-long-enough-password",
    agree: "on",
    ...over,
  };
  for (const [key, value] of Object.entries(fields)) if (value !== null) data.set(key, value);
  return data;
};

beforeEach(() => {
  state.register.mockReset().mockResolvedValue({ ok: true });
  // The real signIn ends in a redirect, which Next throws; the action lets that through.
  state.signIn.mockReset().mockRejectedValue(new Error("NEXT_REDIRECT"));
  state.allowed = true;
  state.human = "off";
});

describe("signUp: agreeing to the terms", () => {
  it("creates nothing when the box is not ticked", async () => {
    const result = await signUp({}, form({ agree: null }));
    expect(result.fieldErrors?.agree).toMatch(/Terms of service and Privacy policy/);
    expect(state.register).not.toHaveBeenCalled();
    expect(state.signIn).not.toHaveBeenCalled();
  });

  it("does not take any other value as agreement", async () => {
    for (const agree of ["", "off", "true", "1", "ON"]) {
      const result = await signUp({}, form({ agree }));
      expect(result.fieldErrors?.agree, agree).toBeDefined();
    }
    expect(state.register).not.toHaveBeenCalled();
  });

  it("keeps what was typed, and the tick, when something else is wrong", async () => {
    const result = await signUp({}, form({ email: "nope" }));
    expect(result.fieldErrors?.email).toBeDefined();
    expect(result.values).toMatchObject({ name: "Ada Obi", slug: "ada-obi", agree: true });
  });

  it("asks for the tick even when everything else is right, and says nothing else is wrong", async () => {
    const result = await signUp({}, form({ agree: null }));
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(["agree"]);
    expect(result.values?.agree).toBe(false);
  });

  it("creates the account once the box is ticked", async () => {
    await expect(signUp({}, form())).rejects.toThrow("NEXT_REDIRECT");
    expect(state.register).toHaveBeenCalledTimes(1);
    expect(state.register.mock.calls[0]![0]).toMatchObject({ email: "ada@example.com" });
    expect(state.signIn).toHaveBeenCalledTimes(1);
  });

  it("does not spend the sign-up allowance on someone who has not agreed", async () => {
    state.allowed = false;
    const result = await signUp({}, form({ agree: null }));
    expect(result.fieldErrors?.agree).toBeDefined();
    expect(result.formError).toBeUndefined();
  });
});

describe("signUp: reserved addresses", () => {
  it("refuses a demo address with a field error instead of failing", async () => {
    const result = await signUp({}, form({ slug: "demo-tolu" }));
    expect(result.fieldErrors?.slug).toMatch(/reserved/);
    expect(state.register).not.toHaveBeenCalled();
  });
});

describe("signUpRecruiter", () => {
  const recruiterForm = (over: Record<string, string | null> = {}) => {
    const data = new FormData();
    const fields: Record<string, string | null> = {
      name: "Chi Eze",
      company: "Brightpath",
      email: "Chi@Example.com",
      password: "a-long-enough-password",
      agree: "on",
      ...over,
    };
    for (const [k, v] of Object.entries(fields)) if (v !== null) data.set(k, v);
    return data;
  };

  it("needs the terms ticked and a company, and keeps what was typed", async () => {
    const { signUpRecruiter } = await import("./actions");
    const result = await signUpRecruiter({}, recruiterForm({ agree: null, company: "" }));
    expect(Object.keys(result.fieldErrors ?? {}).sort()).toEqual(["agree", "company"]);
    expect(result.values).toMatchObject({ name: "Chi Eze", email: "Chi@Example.com" });
    expect(state.register).not.toHaveBeenCalled();
  });

  it("creates the account and signs in to the recruiter area", async () => {
    const { signUpRecruiter } = await import("./actions");
    await expect(signUpRecruiter({}, recruiterForm())).rejects.toThrow("NEXT_REDIRECT");
    expect(state.register.mock.calls[0]![0]).toMatchObject({
      email: "chi@example.com",
      input: { name: "Chi Eze", company: "Brightpath" },
    });
    expect(state.signIn.mock.calls[0]![1]).toMatchObject({ redirectTo: "/recruit" });
  });

  it("says when the email is taken", async () => {
    const { signUpRecruiter } = await import("./actions");
    state.register.mockResolvedValue({ ok: false, reason: "EMAIL_TAKEN" });
    expect((await signUpRecruiter({}, recruiterForm())).fieldErrors?.email).toMatch(/already has an account/);
  });
});

describe("bot check", () => {
  it("refuses a sign-up that fails the human check, before any account is created", async () => {
    state.human = "failed";
    const out = await signUp({}, form());
    expect(out.formError).toMatch(/human/i);
    expect(state.register).not.toHaveBeenCalled();
  });

  it("refuses with a try-again message when Cloudflare cannot answer", async () => {
    state.human = "unavailable";
    expect((await signUp({}, form())).formError).toMatch(/try again/i);
    expect(state.register).not.toHaveBeenCalled();
  });
});
