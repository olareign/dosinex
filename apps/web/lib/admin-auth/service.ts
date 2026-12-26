import { randomBytes, randomUUID } from "node:crypto";
import { ADMIN_ROLE_LABELS, type AdminInvite, type AdminRole } from "@dosinex/shared";
import { adminInviteEmail, adminResetEmail } from "../email-templates";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "../password";
import type { Actor, AdminAccountStore, AdminRecord } from "../store/admins";
import { MAX_TRIES } from "../store/admins";
import {
  hashBackupCode,
  hashToken,
  newBackupCodes,
  newToken,
  normaliseBackupCode,
  open,
  seal,
  type AdminKeys,
} from "./secrets";
import { matchStep, otpauthUrl, readableSecret } from "./totp";

/*
 * Signing in to the admin console, and looking after who may. Everything outside comes in through `deps`, so the rules
 * here are tested against a real Postgres with a clock the test controls. No request or cookie handling: that is in
 * lib/admin-session.ts and the Server Actions.
 */

const MINUTE = 60_000;
export const SESSION_MS = 8 * 60 * MINUTE;
export const CHALLENGE_MS = 10 * MINUTE;
/** How long a browser is remembered. Counted from the code, not from the last sign-in, so it always comes round. */
export const DEVICE_MS = 30 * 24 * 60 * MINUTE;
const INVITE_MS = 24 * 60 * MINUTE;
const RESET_MS = 60 * MINUTE;

type Send = (email: { to: string; subject: string; text: string; html: string; nowOnly?: boolean }) => Promise<unknown>;

export type AdminAuthDeps = {
  store: AdminAccountStore;
  keys: AdminKeys;
  send: Send;
  /** e.g. https://dosinex.com */
  origin: string;
  now?: () => Date;
};

export type Paused = { ok: false; reason: "paused"; until: string };
export type Wrong = { ok: false; reason: "wrong" };
/** The code was right but has already been used: wait for the next one. */
export type Used = { ok: false; reason: "used" };
/** The ten minutes between password and code ran out. */
export type Expired = { ok: false; reason: "expired" };

export type SignedIn = { ok: true; sessionToken: string; expiresAt: Date };
/** Present when the person asked for this browser to be remembered. */
export type Remembered = { device?: { token: string; expiresAt: Date } };
/** `link` is only filled in when the email could not be sent, for the Owner to pass on by hand. */
export type InviteResult =
  { ok: true; emailed: boolean; link?: string } | { ok: false; reason: "taken" | "not_waiting" };

export function adminAuth({ store, keys, send, origin, now = () => new Date() }: AdminAuthDeps) {
  const base = origin.replace(/\/$/, "");
  const inviteUrl = (token: string) => `${base}/admin/invite?token=${token}`;
  const roleName = (role: AdminRole) => ADMIN_ROLE_LABELS[role];

  /** After a wrong answer: a pause if that was the last try, and one line of history the first time it happens. */
  async function wrong(
    admin: AdminRecord | null,
    tried: { count: number; pausedUntil?: string },
  ): Promise<Wrong | Paused> {
    if (!tried.pausedUntil) return { ok: false, reason: "wrong" };
    if (admin && tried.count === MAX_TRIES) {
      await store.record(
        admin,
        { action: "paused", detail: `Sign-in paused for 15 minutes after ${MAX_TRIES} wrong tries` },
        now(),
      );
    }
    return { ok: false, reason: "paused", until: tried.pausedUntil };
  }
  const paused = (until: string | undefined): Paused => ({
    ok: false,
    reason: "paused",
    until: until ?? new Date(now().getTime() + 15 * MINUTE).toISOString(),
  });
  const newSession = () => {
    const sessionToken = newToken();
    return { sessionToken, sessionHash: hashToken(sessionToken), expiresAt: new Date(now().getTime() + SESSION_MS) };
  };

  async function sendInvite(a: { email: string; name: string; role: AdminRole }, token: string, invitedBy: string) {
    const url = inviteUrl(token);
    try {
      // It runs out in a day. When it cannot go now, the inviter gets the link to pass on instead.
      const content = adminInviteEmail({ url, name: a.name, role: roleName(a.role), invitedBy });
      await send({ to: a.email, ...content, nowOnly: true });
      return { ok: true as const, emailed: true };
    } catch (err) {
      console.error("[admin] invitation email failed:", err instanceof Error ? err.message : err);
      return { ok: true as const, emailed: false, link: url };
    }
  }

  return {
    /**
     * Step one. An unknown email, a disabled account and a wrong password all take as long and say the same thing, and
     * all pause after the same number of tries.
     */
    async password(
      email: string,
      password: string,
    ): Promise<{ ok: true; challengeToken: string; purpose: "code" | "setup" } | Wrong | Paused> {
      const tried = await store.takeTry(email, now());
      if (!tried.allowed) return paused(tried.pausedUntil);
      const admin = await store.byEmail(email);
      const usable = admin && admin.status !== "disabled" ? admin.passwordHash : null;
      const right = usable ? await verifyPassword(password, usable) : await verifyAgainstDummy(password);
      if (!admin || !right) return wrong(admin, tried);
      await store.returnTry(email);

      const challengeToken = newToken();
      const purpose = admin.totpSecret ? "code" : "setup";
      await store.addChallenge(
        {
          tokenHash: hashToken(challengeToken),
          adminId: admin.id,
          purpose,
          ...(purpose === "setup" && { pendingSecret: seal(keys, admin.id, randomBytes(20)) }),
          expiresAt: new Date(now().getTime() + CHALLENGE_MS),
        },
        now(),
      );
      return { ok: true, challengeToken, purpose };
    },

    /** Which step a half-finished sign-in is on, or null when there is none (or it ran out). */
    async step(challengeToken: string): Promise<{ purpose: "code" | "setup" } | null> {
      const c = await store.challenge(hashToken(challengeToken), now());
      return c ? { purpose: c.purpose } : null;
    },

    /**
     * Step two on a browser that was remembered: no code needed. Null when it is not remembered for this admin, or no
     * longer is, and then the code is asked for as usual. It takes a challenge, so the password always comes first.
     */
    async knownBrowser(challengeToken: string, deviceToken: string): Promise<SignedIn | null> {
      const challengeHash = hashToken(challengeToken);
      const c = await store.challenge(challengeHash, now());
      if (!c || c.purpose !== "code" || !c.admin.totpSecret) return null;
      const { sessionToken, sessionHash, expiresAt } = newSession();
      const by = { deviceHash: hashToken(deviceToken) };
      if (!(await store.finishSignIn({ challengeHash, sessionHash, expiresAt, by }, now()))) return null;
      await store.clearTries(c.admin.email);
      return { ok: true, sessionToken, expiresAt };
    },

    /** Step two: a code from the app, or one of the saved backup codes. */
    async code(
      challengeToken: string,
      given: { app: string } | { backup: string },
      rememberBrowser = false,
    ): Promise<(SignedIn & Remembered) | Wrong | Paused | Used | Expired> {
      const challengeHash = hashToken(challengeToken);
      const c = await store.challenge(challengeHash, now());
      if (!c || c.purpose !== "code" || !c.admin.totpSecret) return { ok: false, reason: "expired" };
      const tried = await store.takeTry(c.admin.email, now());
      if (!tried.allowed) return paused(tried.pausedUntil);

      const { sessionToken, sessionHash, expiresAt } = newSession();
      const device = rememberBrowser
        ? { token: newToken(), expiresAt: new Date(now().getTime() + DEVICE_MS) }
        : undefined;
      const session = {
        challengeHash,
        sessionHash,
        expiresAt,
        ...(device && { remember: { deviceHash: hashToken(device.token), expiresAt: device.expiresAt } }),
      };
      if ("app" in given) {
        const step = matchStep(open(keys, c.admin.id, c.admin.totpSecret), given.app, now());
        if (step === null) return wrong(c.admin, tried);
        if (!(await store.finishSignIn({ ...session, by: { step } }, now()))) {
          await store.returnTry(c.admin.email);
          return { ok: false, reason: "used" };
        }
      } else {
        const code = normaliseBackupCode(given.backup);
        const backupHash = code && hashBackupCode(keys, c.admin.id, code);
        if (!backupHash) return wrong(c.admin, tried);
        // A used code and a wrong one look the same: neither opens anything.
        if (!(await store.finishSignIn({ ...session, by: { backupHash } }, now()))) return wrong(c.admin, tried);
      }
      await store.clearTries(c.admin.email);
      return { ok: true, sessionToken, expiresAt, ...(device && { device }) };
    },

    /** What the "protect your account" step shows. The same until it is finished, so a refresh does not change it. */
    async setup(challengeToken: string): Promise<{ email: string; otpauth: string; key: string } | null> {
      const c = await store.challenge(hashToken(challengeToken), now());
      if (!c || c.purpose !== "setup" || !c.pendingSecret) return null;
      const secret = open(keys, c.admin.id, c.pendingSecret);
      return { email: c.admin.email, otpauth: otpauthUrl(secret, c.admin.email), key: readableSecret(secret) };
    },

    /** Confirms the app works before relying on it, then hands over the backup codes. They are never shown again. */
    async finishSetup(
      challengeToken: string,
      code: string,
    ): Promise<(SignedIn & { backupCodes: string[] }) | Wrong | Expired> {
      const challengeHash = hashToken(challengeToken);
      const c = await store.challenge(challengeHash, now());
      if (!c || c.purpose !== "setup" || !c.pendingSecret) return { ok: false, reason: "expired" };
      const step = matchStep(open(keys, c.admin.id, c.pendingSecret), code, now());
      if (step === null) return { ok: false, reason: "wrong" };
      const backupCodes = newBackupCodes();
      const { sessionToken, sessionHash, expiresAt } = newSession();
      const done = await store.finishSetup(
        {
          challengeHash,
          sessionHash,
          expiresAt,
          step,
          backupHashes: backupCodes.map((b) => hashBackupCode(keys, c.admin.id, b)),
        },
        now(),
      );
      if (!done) return { ok: false, reason: "expired" };
      await store.clearTries(c.admin.email);
      return { ok: true, sessionToken, expiresAt, backupCodes };
    },

    /** Asks for the code again before something risky, even though the person is signed in. */
    async confirm(admin: AdminRecord, code: string): Promise<{ ok: true } | Wrong | Paused | Used> {
      const tried = await store.takeTry(admin.email, now());
      if (!tried.allowed) return paused(tried.pausedUntil);
      const fresh = await store.get(admin.id);
      if (!fresh?.totpSecret) return wrong(admin, tried);
      const step = matchStep(open(keys, admin.id, fresh.totpSecret), code, now());
      if (step === null) return wrong(admin, tried);
      await store.clearTries(admin.email);
      return (await store.spendStep(admin.id, step)) ? { ok: true } : { ok: false, reason: "used" };
    },

    /**
     * A signed-in admin choosing a new password. It asks for the current one and a fresh code, because someone at an
     * unlocked computer has the session but should not be able to take the account. Other sessions are signed out.
     */
    async changePassword(
      admin: AdminRecord,
      input: { current: string; next: string; code: string; keepSessionHash: string },
    ): Promise<{ ok: true } | { ok: false; reason: "password" } | Wrong | Paused | Used> {
      const tried = await store.takeTry(admin.email, now());
      if (!tried.allowed) return paused(tried.pausedUntil);
      const fresh = await store.byEmail(admin.email);
      if (!fresh?.totpSecret || !fresh.passwordHash) return wrong(admin, tried);
      if (!(await verifyPassword(input.current, fresh.passwordHash))) {
        const miss = await wrong(admin, tried);
        return miss.reason === "paused" ? miss : { ok: false, reason: "password" };
      }
      const step = matchStep(open(keys, fresh.id, fresh.totpSecret), input.code, now());
      if (step === null) return wrong(admin, tried);
      await store.clearTries(admin.email);
      if (!(await store.spendStep(fresh.id, step))) return { ok: false, reason: "used" };
      const changed = await store.changePassword(
        { id: fresh.id, from: fresh.passwordHash, to: await hashPassword(input.next) },
        input.keepSessionHash,
        now(),
      );
      // False only when the password changed under our feet, so the "current" one typed is no longer current.
      return changed ? { ok: true } : { ok: false, reason: "password" };
    },

    // ── Links ─────────────────────────────────────────────────────────────

    async peek(token: string, kind: "invite" | "reset"): Promise<AdminRecord | null> {
      return store.peekLink(hashToken(token), kind, now());
    },
    /** Sets the password from a one-time link. False when the link no longer works. */
    async choosePassword(token: string, kind: "invite" | "reset", password: string): Promise<AdminRecord | null> {
      const tokenHash = hashToken(token);
      // Checked first so a dead link does not cost a password hash; the redeem below checks again, once and for all.
      if (!(await store.peekLink(tokenHash, kind, now()))) return null;
      return store.redeemLink(tokenHash, kind, await hashPassword(password), now());
    },
    /** Says nothing about whether the email is an admin's: the screen reads the same either way. */
    async forgot(email: string): Promise<void> {
      const admin = await store.byEmail(email);
      if (!admin || admin.status === "disabled" || !admin.hasPassword) return;
      const token = newToken();
      await store.addLink(
        admin.id,
        "reset",
        { tokenHash: hashToken(token), expiresAt: new Date(now().getTime() + RESET_MS) },
        now(),
      );
      try {
        await send({
          to: admin.email,
          ...adminResetEmail({ url: `${base}/admin/reset?token=${token}` }),
          nowOnly: true,
        });
      } catch (err) {
        console.error("[admin] reset email failed:", err instanceof Error ? err.message : err);
      }
    },

    // ── The team ──────────────────────────────────────────────────────────

    async invite(person: AdminInvite, actor: Actor): Promise<InviteResult> {
      const token = newToken();
      const added = await store.invite(
        { id: randomUUID(), ...person },
        { tokenHash: hashToken(token), expiresAt: new Date(now().getTime() + INVITE_MS) },
        actor,
        now(),
      );
      return added ? sendInvite(person, token, actor.name) : { ok: false, reason: "taken" };
    },
    /** A fresh 24-hour link for someone who has not set up yet. The old link stops working. */
    async inviteAgain(adminId: string, actor: Actor): Promise<InviteResult> {
      const admin = await store.get(adminId);
      if (!admin || admin.status !== "invited") return { ok: false, reason: "not_waiting" };
      const token = newToken();
      await store.addLink(
        admin.id,
        "invite",
        { tokenHash: hashToken(token), expiresAt: new Date(now().getTime() + INVITE_MS) },
        now(),
        { actor, entry: { action: "invite", detail: `Sent ${admin.name} a new invitation`, target: admin.email } },
      );
      return sendInvite(admin, token, actor.name);
    },
  };
}

export type AdminAuth = ReturnType<typeof adminAuth>;
