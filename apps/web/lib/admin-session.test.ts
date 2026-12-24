import { readdirSync, readFileSync } from "node:fs";
import { join as path } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminKeys, hashToken, open } from "./admin-auth/secrets";
import { codeAt, stepAt } from "./admin-auth/totp";

type Cookie = {
  value: string;
  options: { httpOnly: boolean; secure: boolean; sameSite: string; path: string; expires: Date };
};
const state = vi.hoisted(() => ({
  jar: new Map<string, unknown>(),
  env: { NODE_ENV: "test", ADMIN_ENCRYPTION_KEY: "k".repeat(40) } as Record<string, string | undefined>,
  send: vi.fn(),
  after: [] as (() => unknown)[],
  allowed: true,
}));
const jar = state.jar as Map<string, Cookie>;

class Redirect extends Error {}
class NotFound extends Error {}
vi.mock("react", async (original) => ({ ...(await original<object>()), cache: <T>(fn: T) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
  notFound: () => {
    throw new NotFound();
  },
}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => state.after.push(fn) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => {
      const c = jar.get(name);
      return c && c.options.expires.getTime() > Date.now() ? { value: c.value } : undefined;
    },
    set: (name: string, value: string, options: Cookie["options"]) => jar.set(name, { value, options }),
  }),
}));
vi.mock("./env", () => ({ env: () => state.env, publicSiteUrl: () => new URL("https://dosinex.test") }));
vi.mock("./email", () => ({ sendEmail: state.send }));
vi.mock("./ratelimit", () => ({
  allowLoginAttempt: async () => state.allowed,
  allowResetRequest: async () => state.allowed,
  clientIp: () => "unknown",
}));
vi.mock("./turnstile", () => ({ verifyTurnstile: async () => "off", turnstileMessage: () => null }));

const { auth, currentAdmin, requireAdmin } = await import("./admin-session");
const access = await import("@/app/(platform)/admin/access-actions");
const { adminAccounts } = await import("./store");

const PASSWORD = "a long enough password";
const ROOT = { id: "00000000-0000-4000-8000-000000000001", name: "Root", email: "root@example.com" };
const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const linkToken = () => /token=([\w-]+)/.exec(state.send.mock.calls.at(-1)![0].text)![1]!;
const goesTo = async (promise: Promise<unknown>) => {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(Redirect);
  return (err as Error).message;
};

/** Invite, password, authenticator app: the whole way in, through the same actions the screens use. */
async function join(role: "owner" | "support" = "owner") {
  await auth()!.invite({ email: "ada@example.com", name: "Ada Obi", role }, ROOT);
  const invited = form({ token: linkToken(), password: PASSWORD, again: PASSWORD });
  expect(await goesTo(access.acceptInviteAction({}, invited))).toBe("/admin/setup");
  const step = jar.get("dosinex-admin-step")!.value;
  const c = (await adminAccounts().challenge(hashToken(step), new Date()))!;
  const secret = open(adminKeys("k".repeat(40)), c.admin.id, c.pendingSecret!);
  return access.setupAction({}, form({ code: codeAt(secret, stepAt(new Date())) }));
}

beforeEach(() => {
  jar.clear();
  state.send.mockReset().mockResolvedValue(undefined);
  state.after.length = 0;
  state.allowed = true;
  state.env = { NODE_ENV: "test", ADMIN_ENCRYPTION_KEY: "k".repeat(40) };
});

describe("getting in", () => {
  it("takes someone from the email to signed in, and shows ten backup codes once", async () => {
    const done = await join();
    expect(done.backupCodes).toHaveLength(10);
    expect(await currentAdmin()).toMatchObject({ email: "ada@example.com", role: "owner" });
    // The half-way step is over.
    expect(await access.setupAction({}, form({ code: "123456" }))).toEqual({ expired: true });
  });

  it("accepts a backup code in place of the phone, once", async () => {
    const codes = (await join()).backupCodes!;
    const signIn = async () => {
      jar.clear();
      expect(await goesTo(access.passwordAction({}, form({ email: "ada@example.com", password: PASSWORD })))).toBe(
        "/admin/code",
      );
      return access.codeAction({}, form({ backup: codes[0]! }));
    };
    expect(await goesTo(signIn())).toBe("/admin");
    expect(await signIn()).toMatchObject({ error: expect.stringContaining("works once") });
    expect(await currentAdmin()).toBeNull();
  });

  it("remembers a browser through signing out, and asks a different browser for the code", async () => {
    const codes = (await join()).backupCodes!;
    const password = () => access.passwordAction({}, form({ email: "ada@example.com", password: PASSWORD }));
    jar.clear();
    expect(await goesTo(password())).toBe("/admin/code");
    expect(await goesTo(access.codeAction({}, form({ backup: codes[0]!, remember: "on" })))).toBe("/admin");
    const cookie = jar.get("dosinex-admin-device")!;
    expect(cookie.options).toMatchObject({ httpOnly: true, sameSite: "strict", path: "/" });

    await goesTo(access.signOutAdminAction());
    expect(await currentAdmin()).toBeNull();
    expect(await access.passwordAction({}, form({ email: "ada@example.com", password: "nope" }))).toHaveProperty(
      "error",
    );
    expect(await currentAdmin()).toBeNull();
    expect(await goesTo(password())).toBe("/admin");
    expect(await currentAdmin()).toMatchObject({ email: "ada@example.com" });

    jar.clear();
    expect(await goesTo(password())).toBe("/admin/code");
  });

  it("does not remember a browser when the box is unticked", async () => {
    const codes = (await join()).backupCodes!;
    jar.clear();
    await goesTo(access.passwordAction({}, form({ email: "ada@example.com", password: PASSWORD })));
    await goesTo(access.codeAction({}, form({ backup: codes[0]! })));
    expect(jar.has("dosinex-admin-device")).toBe(false);
  });

  it("does not count the password alone as signed in", async () => {
    await join();
    jar.clear();
    await goesTo(access.passwordAction({}, form({ email: "ada@example.com", password: PASSWORD })));
    expect(await currentAdmin()).toBeNull();
    expect(await goesTo(requireAdmin())).toBe("/admin/login");
  });

  it("says the same thing for a wrong password and for a stranger", async () => {
    await join();
    const wrong = await access.passwordAction({}, form({ email: "ada@example.com", password: "nope" }));
    const stranger = await access.passwordAction({}, form({ email: "zed@example.com", password: "nope" }));
    expect(wrong.error).toBe(stranger.error);
  });

  it("refuses passwords that differ or are too short, and leaves the link working", async () => {
    await auth()!.invite({ email: "ada@example.com", name: "Ada Obi", role: "support" }, ROOT);
    const token = linkToken();
    expect(await access.acceptInviteAction({}, form({ token, password: "short", again: "short" }))).toMatchObject({
      error: expect.stringContaining("12"),
    });
    expect(await access.acceptInviteAction({}, form({ token, password: PASSWORD, again: "x" }))).toMatchObject({
      error: expect.stringContaining("match"),
    });
    expect(await goesTo(access.acceptInviteAction({}, form({ token, password: PASSWORD, again: PASSWORD })))).toBe(
      "/admin/setup",
    );
    expect(await access.acceptInviteAction({}, form({ token, password: PASSWORD, again: PASSWORD }))).toEqual({
      expired: true,
    });
  });

  it("stops at the address limit before looking at the password", async () => {
    await join();
    jar.clear();
    state.allowed = false;
    expect(await access.passwordAction({}, form({ email: "ada@example.com", password: PASSWORD }))).toMatchObject({
      error: expect.stringContaining("Too many"),
    });
  });
});

describe("the session cookie", () => {
  it("is locked to this host in production and never readable by a page", async () => {
    state.env.NODE_ENV = "production";
    await auth()!.invite({ email: "ada@example.com", name: "Ada Obi", role: "owner" }, ROOT);
    await goesTo(access.acceptInviteAction({}, form({ token: linkToken(), password: PASSWORD, again: PASSWORD })));
    expect(jar.get("__Host-dosinex-admin-step")?.options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/",
    });
  });

  it("stops working on the server after signing out, even for someone who kept a copy", async () => {
    await join();
    const copy = { ...jar.get("dosinex-admin")! };
    expect(await goesTo(access.signOutAdminAction())).toBe("/admin/login");
    jar.set("dosinex-admin", copy);
    expect(await currentAdmin()).toBeNull();
  });
});

describe("requireAdmin", () => {
  it("sends a stranger to sign in, and hides what a role cannot see", async () => {
    expect(await goesTo(requireAdmin("users.view"))).toBe("/admin/login");
    await join("support");
    await expect(requireAdmin("users.view")).resolves.toMatchObject({ role: "support" });
    await expect(requireAdmin("team.manage")).rejects.toBeInstanceOf(NotFound);
  });

  it("is off altogether without the encryption key", async () => {
    await join();
    state.env.ADMIN_ENCRYPTION_KEY = undefined;
    expect(await currentAdmin()).toBeNull();
    expect(await access.passwordAction({}, form({ email: "ada@example.com", password: PASSWORD }))).toMatchObject({
      error: expect.stringContaining("not set up"),
    });
  });
});

describe("forgetting a password", () => {
  it("answers the same for everyone and does the work afterwards", async () => {
    await join();
    state.send.mockClear();
    const known = await access.forgotAction({}, form({ email: "ada@example.com" }));
    expect(known).toEqual(await access.forgotAction({}, form({ email: "zed@example.com" })));
    expect(state.send).not.toHaveBeenCalled();
    for (const run of state.after) await run();
    expect(state.send).toHaveBeenCalledOnce();
    const next = "another long password";
    expect(
      await goesTo(access.resetPasswordAction({}, form({ token: linkToken(), password: next, again: next }))),
    ).toBe("/admin/login?reset=1");
    expect(await currentAdmin()).toBeNull(); // old sessions ended
  });
});

describe("one email used for a member account and an admin account", () => {
  const DAY = 86_400_000;
  const options = { httpOnly: true, secure: false, sameSite: "lax", path: "/", expires: new Date(Date.now() + DAY) };
  const MEMBER_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

  it("opens nothing in the admin console for someone signed in only as a member", async () => {
    await join();
    jar.clear();
    for (const name of MEMBER_COOKIES) jar.set(name, { value: "a member session for ada@example.com", options });
    expect(await currentAdmin()).toBeNull();
    expect(await goesTo(requireAdmin("users.view"))).toBe("/admin/login");
  });

  it("does not accept an admin session handed over in the member cookie", async () => {
    await join();
    const token = jar.get("dosinex-admin")!.value;
    jar.clear();
    for (const name of MEMBER_COOKIES) jar.set(name, { value: token, options });
    expect(await currentAdmin()).toBeNull();
  });

  it("leaves the member signed in when the admin signs out", async () => {
    await join();
    jar.set(MEMBER_COOKIES[0]!, { value: "a member session", options });
    await goesTo(access.signOutAdminAction());
    expect(await currentAdmin()).toBeNull();
    expect(jar.get(MEMBER_COOKIES[0]!)!.value).toBe("a member session");
  });

  // The rule that keeps the two apart for good: neither side's code may read the other's sign-in.
  it("never lets admin code read the member sign-in, or member code the admin one", () => {
    const root = path(import.meta.dirname, "..");
    const files = ["app", "components", "lib"].flatMap((dir) =>
      readdirSync(path(root, dir), { recursive: true, encoding: "utf8" })
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
        .map((f) => `${dir}/${f}`),
    );
    const isAdmin = (f: string) => /\/admin\/|^lib\/(store\/)?admin/.test(f.replace("(admin)", ""));
    const imports = (f: string, what: RegExp) => what.test(readFileSync(path(root, f), "utf8"));
    const admin = files.filter(isAdmin);
    expect(admin.length).toBeGreaterThan(20);
    expect(admin.filter((f) => imports(f, /from "(@\/lib|\.{1,2})\/(auth|session)"/))).toEqual([]);
    expect(files.filter((f) => !isAdmin(f) && imports(f, /from "[^"]*\/admin-(session|auth)[^"]*"/))).toEqual([]);
  });
});
