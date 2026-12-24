import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { adminAccounts } from "../store";
import type { Actor } from "../store/admins";
import { adminKeys, hashToken, newBackupCodes, normaliseBackupCode, open, seal } from "./secrets";
import { adminAuth, DEVICE_MS, SESSION_MS } from "./service";
import { codeAt, stepAt } from "./totp";

const keys = adminKeys("k".repeat(40));
const store = adminAccounts();
const START = new Date("2026-12-22T09:00:00.000Z");
let clock = START;
const pass = (ms: number) => (clock = new Date(clock.getTime() + ms));
const MIN = 60_000;
const send = vi.fn<(email: { to: string; text: string }) => Promise<void>>(async () => {});
const auth = adminAuth({ store, keys, send, origin: "https://dosinex.test", now: () => clock });

const PASSWORD = "a long enough password";
const root: Actor = { id: "00000000-0000-4000-8000-000000000001", name: "Root", email: "root@example.com" };
const lastToken = () => /token=([\w-]+)/.exec(send.mock.calls.at(-1)![0].text)![1]!;

/** The authenticator app: reads the secret the way a person's phone would, from the key on the setup screen. */
async function appCode(email: string): Promise<string> {
  const admin = (await store.byEmail(email))!;
  return codeAt(open(keys, admin.id, admin.totpSecret!), stepAt(clock));
}
function decode(key: string): Buffer {
  const bits = [...key.replace(/ /g, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
}

async function join(email: string, role: "owner" | "manager" | "support" | "finance" = "owner") {
  await auth.invite({ email, name: `Person ${email.split("@")[0]}`, role }, root);
  await auth.choosePassword(lastToken(), "invite", PASSWORD);
  const first = await auth.password(email, PASSWORD);
  if (!first.ok) throw new Error("password refused");
  const view = (await auth.setup(first.challengeToken))!;
  const done = await auth.finishSetup(first.challengeToken, codeAt(decode(view.key), stepAt(clock)));
  if (!done.ok) throw new Error("setup refused");
  pass(MIN); // a later code for whatever comes next
  return { ...done, admin: (await store.byEmail(email))! };
}
async function signIn(email: string) {
  const first = await auth.password(email, PASSWORD);
  if (!first.ok) throw new Error(`password: ${first.reason}`);
  const done = await auth.code(first.challengeToken, { app: await appCode(email) });
  if (!done.ok) throw new Error(`code: ${done.reason}`);
  return done;
}
const live = async (token: string) => (await store.bySession(hashToken(token), clock)) !== null;
const details = async () => (await store.history({ page: 0, pageSize: 50 })).rows.map((r) => r.detail);

beforeEach(() => {
  clock = START;
  send.mockReset();
});

describe("being invited", () => {
  it("goes from the email to a signed-in, protected account, and records each step", async () => {
    const { admin, sessionToken, backupCodes } = await join("ada@example.com", "support");
    expect(admin).toMatchObject({ status: "active", role: "support", twoStep: true });
    expect(await live(sessionToken)).toBe(true);
    expect(new Set(backupCodes).size).toBe(10);
    expect(await details()).toEqual([
      "Turned on two-step sign-in and signed in",
      "Accepted the invitation and chose a password",
      "Invited Person ada as support",
    ]);
  });

  it("stores no password, link, session, app secret or backup code that could be read back", async () => {
    const { sessionToken, backupCodes } = await join("ada@example.com");
    const everything = JSON.stringify(
      await Promise.all(
        ["admins", "admin_links", "admin_sessions", "admin_challenges", "admin_backup_codes", "admin_history"].map(
          (t) => db().query(`select * from ${t}`),
        ),
      ),
    );
    for (const secret of [PASSWORD, sessionToken, lastToken(), ...backupCodes.map((b) => b.replace("-", ""))])
      expect(everything).not.toContain(secret);
  });

  it("works once, for 24 hours, and only as an invitation", async () => {
    await auth.invite({ email: "ada@example.com", name: "Ada Obi", role: "owner" }, root);
    const token = lastToken();
    expect(await auth.choosePassword(token, "reset", PASSWORD)).toBeNull();
    expect((await auth.peek(token, "invite"))?.email).toBe("ada@example.com");
    const both = await Promise.all([
      auth.choosePassword(token, "invite", PASSWORD),
      auth.choosePassword(token, "invite", "another long password"),
    ]);
    expect(both.filter(Boolean)).toHaveLength(1);
    expect(await auth.peek(token, "invite")).toBeNull();

    await auth.invite({ email: "late@example.com", name: "Late Person", role: "owner" }, root);
    pass(24 * 60 * MIN);
    expect(await auth.choosePassword(lastToken(), "invite", PASSWORD)).toBeNull();
  });

  it("hands the link over only when the email could not be sent", async () => {
    const sent = await auth.invite({ email: "a@example.com", name: "Ada Obi", role: "owner" }, root);
    expect(sent).toEqual({ ok: true, emailed: true });
    send.mockRejectedValueOnce(new Error("Resend responded 500"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await auth.invite({ email: "b@example.com", name: "Bisi Ade", role: "owner" }, root);
    expect(failed).toMatchObject({ ok: true, emailed: false, link: expect.stringContaining("/admin/invite?token=") });
    // The link itself must never reach the server log.
    expect(JSON.stringify(error.mock.calls)).not.toContain("token=");
    error.mockRestore();
  });

  it("refuses a second account for one email, and replaces the link when sent again", async () => {
    await auth.invite({ email: "ada@example.com", name: "Ada Obi", role: "owner" }, root);
    const old = lastToken();
    expect(await auth.invite({ email: "ada@example.com", name: "Ada", role: "support" }, root)).toEqual({
      ok: false,
      reason: "taken",
    });
    const id = (await store.byEmail("ada@example.com"))!.id;
    expect(await auth.inviteAgain(id, root)).toMatchObject({ ok: true });
    expect(await auth.peek(old, "invite")).toBeNull();
    expect(await auth.peek(lastToken(), "invite")).not.toBeNull();
    await auth.choosePassword(lastToken(), "invite", PASSWORD);
  });

  it("gives no session until the app is set up, however the person comes back", async () => {
    await auth.invite({ email: "ada@example.com", name: "Ada Obi", role: "owner" }, root);
    await auth.choosePassword(lastToken(), "invite", PASSWORD);
    const first = await auth.password("ada@example.com", PASSWORD);
    expect(first).toMatchObject({ ok: true, purpose: "setup" });
    if (!first.ok) return;
    expect(await auth.code(first.challengeToken, { app: "123456" })).toEqual({ ok: false, reason: "expired" });
    expect(await auth.finishSetup(first.challengeToken, "000000")).toEqual({ ok: false, reason: "wrong" });
    expect(await db().query("select 1 from admin_sessions")).toHaveLength(0);
    expect((await store.byEmail("ada@example.com"))!.status).toBe("invited");
  });
});

describe("signing in", () => {
  it("needs the password and then the code, and lasts eight hours", async () => {
    await join("ada@example.com");
    const { sessionToken } = await signIn("ada@example.com");
    pass(SESSION_MS - 1);
    expect(await live(sessionToken)).toBe(true);
    pass(1);
    expect(await live(sessionToken)).toBe(false);
  });

  it("answers an unknown email exactly like a wrong password, including the pause", async () => {
    await join("ada@example.com");
    const tries = async (email: string) => {
      const out = [];
      for (let i = 0; i < 6; i++) out.push(await auth.password(email, "wrong password!"));
      return out;
    };
    const known = await tries("ada@example.com");
    expect(await tries("nobody@example.com")).toEqual(known);
    expect(known.map((r) => !r.ok && r.reason)).toEqual(["wrong", "wrong", "wrong", "wrong", "paused", "paused"]);
    // Even the right password waits, and history says so once.
    expect(await auth.password("ada@example.com", PASSWORD)).toMatchObject({ reason: "paused" });
    expect((await details()).filter((d) => d.startsWith("Sign-in paused"))).toHaveLength(1);
    pass(15 * MIN);
    expect(await auth.password("ada@example.com", PASSWORD)).toMatchObject({ ok: true });
  });

  it("checks no more than five guesses when many arrive at the same moment", async () => {
    await join("ada@example.com");
    const all = await Promise.all(
      Array.from({ length: 12 }, () => auth.password("ada@example.com", "wrong password!")),
    );
    expect(all.every((r) => !r.ok)).toBe(true);
    const row = await db().query<{ failed: number }>("select failed from admin_attempts");
    expect(row[0]!.failed).toBe(12);
    expect(await auth.password("ada@example.com", PASSWORD)).toMatchObject({ reason: "paused" });
  });

  it("counts wrong codes too, so a stolen password does not buy endless guesses", async () => {
    await join("ada@example.com");
    const reasons: string[] = [];
    for (let i = 0; i < 6; i++) {
      const first = await auth.password("ada@example.com", PASSWORD);
      if (!first.ok) {
        reasons.push(first.reason);
        continue;
      }
      const r = await auth.code(first.challengeToken, { app: "000000" });
      reasons.push(r.ok ? "in" : r.reason);
    }
    expect(reasons).toEqual(["wrong", "wrong", "wrong", "wrong", "paused", "paused"]);
  });

  it("accepts each code once, even sent twice at the same moment", async () => {
    await join("ada@example.com");
    const a = await auth.password("ada@example.com", PASSWORD);
    const b = await auth.password("ada@example.com", PASSWORD);
    if (!a.ok || !b.ok) throw new Error("password refused");
    const app = await appCode("ada@example.com");
    const both = await Promise.all([auth.code(a.challengeToken, { app }), auth.code(b.challengeToken, { app })]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toEqual({ ok: false, reason: "used" });
  });

  it("gives ten minutes between the password and the code", async () => {
    await join("ada@example.com");
    const first = await auth.password("ada@example.com", PASSWORD);
    if (!first.ok) throw new Error("password refused");
    pass(10 * MIN);
    expect(await auth.code(first.challengeToken, { app: await appCode("ada@example.com") })).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("lets each backup code in once, typed any way", async () => {
    const { backupCodes } = await join("ada@example.com");
    const use = async (backup: string) => {
      const first = await auth.password("ada@example.com", PASSWORD);
      if (!first.ok) throw new Error("password refused");
      return auth.code(first.challengeToken, { backup });
    };
    expect(await use(` ${backupCodes[0]!.toLowerCase().replace("-", " ")} `)).toMatchObject({ ok: true });
    expect(await use(backupCodes[0]!)).toEqual({ ok: false, reason: "wrong" });
    expect(await use("nonsense")).toEqual({ ok: false, reason: "wrong" });
    expect(await use(backupCodes[1]!)).toMatchObject({ ok: true });
    expect(await details()).toContain("Signed in with a backup code");
  });
});

describe("a remembered browser", () => {
  const password = async (email: string, typed = PASSWORD) => {
    const first = await auth.password(email, typed);
    if (!first.ok) throw new Error(`password: ${first.reason}`);
    return first.challengeToken;
  };
  /** Signs in with a code and asks for this browser to be remembered. */
  async function remember(email: string) {
    const done = await auth.code(await password(email), { app: await appCode(email) }, true);
    if (!done.ok || !done.device) throw new Error("not remembered");
    pass(MIN);
    return done.device.token;
  }

  it("skips the code for 30 days, then asks again, however often it was used", async () => {
    await join("ada@example.com");
    const device = await remember("ada@example.com");
    pass(DEVICE_MS - 2 * MIN);
    const known = await auth.knownBrowser(await password("ada@example.com"), device);
    expect(known).toMatchObject({ ok: true });
    expect(await live(known!.sessionToken)).toBe(true);
    expect(await details()).toContain("Signed in on a remembered browser");
    pass(MIN);
    expect(await auth.knownBrowser(await password("ada@example.com"), device)).toBeNull();
  });

  it("is only remembered when asked", async () => {
    await join("ada@example.com");
    expect(await signIn("ada@example.com")).not.toHaveProperty("device");
    expect(await db().query("select 1 from admin_devices")).toHaveLength(0);
  });

  it("never replaces the password: a challenge is needed, and each works once", async () => {
    await join("ada@example.com");
    const device = await remember("ada@example.com");
    expect(await auth.knownBrowser("made-up", device)).toBeNull();
    const challenge = await password("ada@example.com");
    const both = await Promise.all([auth.knownBrowser(challenge, device), auth.knownBrowser(challenge, device)]);
    expect(both.filter(Boolean)).toHaveLength(1);
  });

  it("belongs to one admin, and leaves the code step open when it does not match", async () => {
    await join("ada@example.com");
    await join("bisi@example.com", "manager");
    const device = await remember("ada@example.com");
    const challenge = await password("bisi@example.com");
    expect(await auth.knownBrowser(challenge, device)).toBeNull();
    expect(await auth.code(challenge, { app: await appCode("bisi@example.com") })).toMatchObject({ ok: true });
  });

  it("stores only a hash", async () => {
    await join("ada@example.com");
    const device = await remember("ada@example.com");
    const rows = await db().query<{ token_hash: string }>("select * from admin_devices");
    expect(JSON.stringify(rows)).not.toContain(device);
    expect(rows[0]!.token_hash).toBe(hashToken(device));
  });

  const log = { action: "test", detail: "Changed something" };
  it("is forgotten when the password is changed or reset", async () => {
    const { admin, sessionToken } = await join("ada@example.com");
    const first = await remember("ada@example.com");
    const changed = await auth.changePassword(admin, {
      current: PASSWORD,
      next: "a second long password",
      code: await appCode("ada@example.com"),
      keepSessionHash: hashToken(sessionToken),
    });
    expect(changed).toEqual({ ok: true });
    expect(await auth.knownBrowser(await password("ada@example.com", "a second long password"), first)).toBeNull();

    pass(MIN);
    const again = await auth.code(
      await password("ada@example.com", "a second long password"),
      { app: await appCode("ada@example.com") },
      true,
    );
    if (!again.ok || !again.device) throw new Error("not remembered");
    await auth.forgot("ada@example.com");
    await auth.choosePassword(lastToken(), "reset", "a third long password");
    const after = await password("ada@example.com", "a third long password");
    expect(await auth.knownBrowser(after, again.device.token)).toBeNull();
  });

  it("is forgotten when an Owner disables the admin or resets their two-step sign-in", async () => {
    const owner = await join("owner@example.com");
    const bisi = await join("bisi@example.com", "manager");
    const first = await remember("bisi@example.com");
    await store.disable(bisi.admin.id, owner.admin, log, clock);
    await store.enable(bisi.admin.id, owner.admin, log, clock);
    expect(await auth.knownBrowser(await password("bisi@example.com"), first)).toBeNull();

    const second = await remember("bisi@example.com");
    await store.resetTwoStep(bisi.admin.id, owner.admin, log, clock);
    expect(await auth.knownBrowser(await password("bisi@example.com"), second)).toBeNull();
    const devices = await db().query("select 1 from admin_devices where admin_id = $1 and ended_at is null", [
      bisi.admin.id,
    ]);
    expect(devices).toHaveLength(0);
  });

  it("survives a role change", async () => {
    const owner = await join("owner@example.com");
    const bisi = await join("bisi@example.com", "manager");
    const device = await remember("bisi@example.com");
    await store.setRole(bisi.admin.id, "support", owner.admin, log, clock);
    expect(await auth.knownBrowser(await password("bisi@example.com"), device)).toMatchObject({ ok: true });
  });
});

describe("a forgotten password", () => {
  it("emails only a real, set-up admin, and signs every device out once changed", async () => {
    const { sessionToken } = await join("ada@example.com");
    send.mockClear();
    await auth.forgot("nobody@example.com");
    expect(send).not.toHaveBeenCalled();
    await auth.forgot("ADA@example.com ");
    const half = await auth.password("ada@example.com", PASSWORD);
    const app = await appCode("ada@example.com");
    expect(await auth.choosePassword(lastToken(), "reset", "a brand new password")).not.toBeNull();
    expect(await live(sessionToken)).toBe(false);
    if (half.ok) expect(await auth.code(half.challengeToken, { app })).toEqual({ ok: false, reason: "expired" });
    expect(await auth.password("ada@example.com", PASSWORD)).toMatchObject({ ok: false });
    // The new password still needs the authenticator.
    expect(await auth.password("ada@example.com", "a brand new password")).toMatchObject({ purpose: "code" });
  });

  it("expires after an hour", async () => {
    await join("ada@example.com");
    await auth.forgot("ada@example.com");
    pass(60 * MIN);
    expect(await auth.choosePassword(lastToken(), "reset", "a brand new password")).toBeNull();
  });
});

describe("asking for the code again", () => {
  it("accepts a fresh code once and pauses after five wrong ones", async () => {
    const { admin } = await join("ada@example.com");
    const code = await appCode("ada@example.com");
    expect(await auth.confirm(admin, code)).toEqual({ ok: true });
    expect(await auth.confirm(admin, code)).toEqual({ ok: false, reason: "used" });
    for (let i = 0; i < 4; i++) expect(await auth.confirm(admin, "000000")).toMatchObject({ reason: "wrong" });
    expect(await auth.confirm(admin, "000000")).toMatchObject({ reason: "paused" });
    pass(MIN);
    expect(await auth.confirm(admin, await appCode("ada@example.com"))).toMatchObject({ reason: "paused" });
  });
});

describe("changing the team", () => {
  const log = { action: "test", detail: "Changed something" };

  it("ends a disabled admin's session at once, and refuses their password until they are let back in", async () => {
    const owner = await join("owner@example.com");
    const bisi = await join("bisi@example.com", "manager");
    expect(await store.disable(bisi.admin.id, owner.admin, log, clock)).toBe("ok");
    expect(await live(bisi.sessionToken)).toBe(false);
    expect(await auth.password("bisi@example.com", PASSWORD)).toMatchObject({ ok: false });
    expect(await store.enable(bisi.admin.id, owner.admin, log, clock)).toBe("ok");
    expect(await live(bisi.sessionToken)).toBe(false); // the old session stays ended
    expect(await signIn("bisi@example.com")).toMatchObject({ ok: true });
  });

  it("applies a new role to a session that is already open", async () => {
    const owner = await join("owner@example.com");
    const bisi = await join("bisi@example.com", "manager");
    await store.setRole(bisi.admin.id, "support", owner.admin, log, clock);
    expect((await store.bySession(hashToken(bisi.sessionToken), clock))?.role).toBe("support");
  });

  it("never loses the last Owner, and writes no history for a change that did not happen", async () => {
    const owner = await join("owner@example.com");
    await auth.invite({ email: "new@example.com", name: "New Owner", role: "owner" }, owner.admin); // not active yet
    const before = (await details()).length;
    expect(await store.setRole(owner.admin.id, "manager", owner.admin, log, clock)).toBe("last_owner");
    expect(await store.disable(owner.admin.id, owner.admin, log, clock)).toBe("last_owner");
    expect(await store.disable("00000000-0000-4000-8000-00000000dead", owner.admin, log, clock)).toBe("not_found");
    expect(await details()).toHaveLength(before);
    expect(await live(owner.sessionToken)).toBe(true);
    await join("two@example.com");
    expect(await store.setRole(owner.admin.id, "manager", owner.admin, log, clock)).toBe("ok");
  });

  it("starts two-step sign-in over for a lost phone: old sessions and backup codes stop working", async () => {
    const owner = await join("owner@example.com");
    const bisi = await join("bisi@example.com", "manager");
    expect(await store.resetTwoStep(bisi.admin.id, owner.admin, log, clock)).toBe("ok");
    expect(await live(bisi.sessionToken)).toBe(false);
    expect(await db().query("select 1 from admin_backup_codes where admin_id = $1", [bisi.admin.id])).toHaveLength(0);
    expect(await auth.password("bisi@example.com", PASSWORD)).toMatchObject({ ok: true, purpose: "setup" });
  });
});

describe("admin history", () => {
  it("cannot be changed or removed, even by the app's own database user", async () => {
    await store.record(root, { action: "test", detail: "Did a thing" }, clock);
    await expect(db().query("update admin_history set detail = 'nothing'")).rejects.toThrow(/cannot be changed/);
    await expect(db().query("delete from admin_history")).rejects.toThrow(/cannot be changed/);
    expect(await details()).toEqual(["Did a thing"]);
  });

  it("searches names, details and targets, treating % as an ordinary character", async () => {
    await store.record(root, { action: "test", detail: "Suspended the page", target: "/ada-obi" }, clock);
    await store.record(root, { action: "test", detail: "Gave 100% back" }, clock);
    const found = async (q: string) => (await store.history({ q, page: 0, pageSize: 10 })).total;
    expect(await found("ada-obi")).toBe(1);
    expect(await found("ROOT@")).toBe(2);
    expect(await found("%")).toBe(1);
  });
});

describe("stored secrets", () => {
  it("open only with the same key, for the same admin, unchanged", () => {
    const sealed = seal(keys, "one", Buffer.from("secret"));
    expect(open(keys, "one", sealed).toString()).toBe("secret");
    expect(() => open(keys, "two", sealed)).toThrow();
    expect(() => open(adminKeys("z".repeat(40)), "one", sealed)).toThrow();
    expect(() => open(keys, "one", sealed.slice(0, -2) + "AA")).toThrow();
  });

  it("makes backup codes that read back however they are typed", () => {
    for (const code of newBackupCodes()) expect(normaliseBackupCode(code)).toBe(code.replace("-", ""));
    for (const bad of ["", "ABCD", "0000-0000", "ABCD-EFGH-2"]) expect(normaliseBackupCode(bad)).toBeNull();
  });
});

describe("changing your own password", () => {
  const NEXT = "a different long password";

  it("needs the current password and a fresh code, then signs out every other session", async () => {
    const { admin, sessionToken: here } = await join("ada@example.com");
    const elsewhere = (await signIn("ada@example.com")).sessionToken;
    pass(MIN);
    const done = await auth.changePassword(admin, {
      current: PASSWORD,
      next: NEXT,
      code: await appCode("ada@example.com"),
      keepSessionHash: hashToken(here),
    });
    expect(done).toEqual({ ok: true });
    expect(await live(here)).toBe(true);
    expect(await live(elsewhere)).toBe(false);
    expect((await auth.password("ada@example.com", PASSWORD)).ok).toBe(false);
    expect((await auth.password("ada@example.com", NEXT)).ok).toBe(true);
    expect(await details()).toContain("Changed their password");
  });

  it("changes nothing for a wrong password or a wrong code", async () => {
    const { admin, sessionToken } = await join("ada@example.com");
    const keepSessionHash = hashToken(sessionToken);
    const code = await appCode("ada@example.com");
    const wrongPassword = await auth.changePassword(admin, {
      current: "not it at all",
      next: NEXT,
      code,
      keepSessionHash,
    });
    expect(wrongPassword).toMatchObject({ ok: false, reason: "password" });
    const bad = code === "000000" ? "111111" : "000000";
    const wrongCode = await auth.changePassword(admin, { current: PASSWORD, next: NEXT, code: bad, keepSessionHash });
    expect(wrongCode).toMatchObject({ ok: false, reason: "wrong" });
    expect((await auth.password("ada@example.com", PASSWORD)).ok).toBe(true);
  });

  it("pauses after too many wrong tries", async () => {
    const { admin, sessionToken } = await join("ada@example.com");
    const attempt = () =>
      auth.changePassword(admin, {
        current: "guess again",
        next: NEXT,
        code: "000000",
        keepSessionHash: hashToken(sessionToken),
      });
    for (let i = 0; i < 5; i++) await attempt();
    expect(await attempt()).toMatchObject({ ok: false, reason: "paused" });
  });
});
