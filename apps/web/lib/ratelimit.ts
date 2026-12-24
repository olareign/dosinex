import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { ALLOWANCE_RUNS, type TailorAllowance } from "../content/tailor";
import { redis } from "./redis";

let contact: Ratelimit | undefined;

/** Contact form: 5 enquiries per IP per hour (PRD §3.4, §8). */
export function contactLimiter(): Ratelimit {
  contact ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(5, "1 h"),
    prefix: "ratelimit:contact",
    analytics: false,
  });
  return contact;
}

let loginByAccount: Ratelimit | undefined;
let loginByIp: Ratelimit | undefined;

/**
 * Password sign-in: 8 attempts per account and 30 per IP per 15 minutes. The account limit stops
 * guessing at one password from many addresses; the IP limit stops one address trying many accounts.
 * Fails open if Redis is unreachable, like the contact form: a limiter outage must not lock everyone out.
 */
export async function allowLoginAttempt(identifier: string, ip: string): Promise<boolean> {
  loginByAccount ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(8, "15 m"),
    prefix: "ratelimit:login:account",
    analytics: false,
  });
  loginByIp ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(30, "15 m"),
    prefix: "ratelimit:login:ip",
    analytics: false,
  });
  try {
    const [account, address] = await Promise.all([
      loginByAccount.limit(identifier.trim().toLowerCase()),
      loginByIp.limit(ip),
    ]);
    return account.success && address.success;
  } catch (err) {
    console.error("[auth] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return true;
  }
}

let resetByAccount: Ratelimit | undefined;
let resetByIp: Ratelimit | undefined;

/**
 * Password-reset requests: 3 per account and 10 per IP per hour. This stops someone using the form
 * to flood a person's inbox with reset emails. Fails open like the other limiters.
 */
export async function allowResetRequest(identifier: string, ip: string): Promise<boolean> {
  resetByAccount ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(3, "1 h"),
    prefix: "ratelimit:reset:account",
    analytics: false,
  });
  resetByIp ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(10, "1 h"),
    prefix: "ratelimit:reset:ip",
    analytics: false,
  });
  try {
    const [account, address] = await Promise.all([
      resetByAccount.limit(identifier.trim().toLowerCase()),
      resetByIp.limit(ip),
    ]);
    return account.success && address.success;
  } catch (err) {
    console.error("[auth] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return true;
  }
}

let cvImportByAccount: Ratelimit | undefined;

/** CV imports: 10 per account per hour. Reading a PDF costs real CPU, so a script cannot loop on it. */
export async function allowCvImport(accountKey: string): Promise<boolean> {
  cvImportByAccount ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(10, "1 h"),
    prefix: "ratelimit:cv-import:account",
    analytics: false,
  });
  try {
    return (await cvImportByAccount.limit(accountKey.trim().toLowerCase())).success;
  } catch (err) {
    console.error("[cv-import] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return true;
  }
}

let cvPictureByAccount: Ratelimit | undefined;

/**
 * Reading a CV that is only pictures goes to Claude, a paid call: 3 per account per day. Unlike the other limiters this
 * fails closed, because an outage must not turn into unlimited paid calls; the person can still start from scratch.
 */
export async function allowCvPictureRead(accountKey: string): Promise<boolean> {
  cvPictureByAccount ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(3, "1 d"),
    prefix: "ratelimit:cv-picture:account",
    analytics: false,
  });
  try {
    return (await cvPictureByAccount.limit(accountKey.trim().toLowerCase())).success;
  } catch (err) {
    console.error("[cv-import] picture limiter unavailable:", err instanceof Error ? err.message : err);
    return false;
  }
}

let signupByIp: Ratelimit | undefined;

/** Sign-ups: 10 per IP per hour, enough for a shared office network but not for filling the directory with junk. */
export async function allowSignup(ip: string): Promise<boolean> {
  signupByIp ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(10, "1 h"),
    prefix: "ratelimit:signup:ip",
    analytics: false,
  });
  try {
    return (await signupByIp.limit(ip)).success;
  } catch (err) {
    console.error("[auth] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return true;
  }
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}

export type TailorQuota = { remaining: number; limit: number };

// One counter per engine per account, so a Pro account's Claude runs and standard runs never share an allowance.
// Pro accounts on the standard engine count against a bigger allowance of their own ("groq-pro").
const tailorByAccount = new Map<string, Ratelimit>();
const tailorLimiter = (allowance: TailorAllowance, runs: number): Ratelimit => {
  // Cached per size, so a limit an Owner changes applies on the next run. Runs already used still count.
  const key = `${allowance}:${runs}`;
  let limiter = tailorByAccount.get(key);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(runs, "24 h"),
      prefix: `ratelimit:tailor:${allowance}:account`,
      analytics: false,
    });
    tailorByAccount.set(key, limiter);
  }
  return limiter;
};

/**
 * AI tailorings left today for one account on one engine, without using one. Each run costs real money, so unlike the
 * other limiters this one fails closed: if the counter cannot be read, nobody gets a run until it can.
 */
export async function tailorQuota(
  engine: TailorAllowance,
  accountKey: string,
  runs: number = ALLOWANCE_RUNS[engine],
): Promise<TailorQuota | null> {
  if (runs === 0) return { remaining: 0, limit: 0 };
  try {
    const { remaining, limit } = await tailorLimiter(engine, runs).getRemaining(accountKey.trim().toLowerCase());
    return { remaining, limit };
  } catch (err) {
    console.error("[tailor] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Uses one of today's tailorings. Null when the counter is unavailable (see `tailorQuota`). */
export async function takeTailorRun(
  engine: TailorAllowance,
  accountKey: string,
  runs: number = ALLOWANCE_RUNS[engine],
): Promise<(TailorQuota & { allowed: boolean }) | null> {
  if (runs === 0) return { allowed: false, remaining: 0, limit: 0 };
  try {
    const { success, remaining, limit } = await tailorLimiter(engine, runs).limit(accountKey.trim().toLowerCase());
    return { allowed: success, remaining, limit };
  } catch (err) {
    console.error("[tailor] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

// The standard engine runs on a free plan with a daily token allowance shared by every account, so it has one more
// counter, for all accounts together (see GROQ_DAILY_LIMIT).
const groqPool = (limit: number): Ratelimit =>
  new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(limit, "24 h"),
    prefix: "ratelimit:tailor:groq:pool",
    analytics: false,
  });
const POOL_KEY = "all";

/** Whether the standard engine still has room today across all accounts. Null when the counter is unavailable. */
export async function groqPoolHasRoom(limit: number): Promise<boolean | null> {
  try {
    return (await groqPool(limit).getRemaining(POOL_KEY)).remaining > 0;
  } catch (err) {
    console.error("[tailor] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Uses one run of the standard engine's shared allowance. Null when the counter is unavailable. */
export async function takeGroqPoolRun(limit: number): Promise<boolean | null> {
  try {
    return (await groqPool(limit).limit(POOL_KEY)).success;
  } catch (err) {
    console.error("[tailor] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

// ── Recruiters ──────────────────────────────────────────────────────────────

const recruiterLimiters: Record<string, Ratelimit> = {};
const recruiterLimiter = (kind: RecruiterLimit): Ratelimit =>
  (recruiterLimiters[kind] ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(RECRUITER_LIMITS[kind], "24 h"),
    prefix: `ratelimit:recruiter:${kind}`,
    analytics: false,
  }));

/**
 * Per recruiter, per day: AI runs (search interpretation, summaries, outreach drafts) cost money; messages reach real
 * people, so a runaway script must not be able to spam them.
 */
export const RECRUITER_LIMITS = { ai: 60, message: 25 } as const;
export type RecruiterLimit = keyof typeof RECRUITER_LIMITS;

/**
 * Takes one of today's runs. Fails closed (false) when the counter is unavailable: an AI run then falls back to the
 * plain version, and a message waits, rather than running unmetered.
 */
export async function takeRecruiterRun(kind: RecruiterLimit, email: string): Promise<boolean> {
  try {
    return (await recruiterLimiter(kind).limit(email.trim().toLowerCase())).success;
  } catch (err) {
    console.error("[recruiter] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return false;
  }
}

let demoByIp: Ratelimit | undefined;

/** Demo entries: 30 per IP per hour. Public and passwordless, so bounded; fails open (it touches only demo data). */
export async function allowDemoEntry(ip: string): Promise<boolean> {
  demoByIp ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(30, "1 h"),
    prefix: "ratelimit:demo:ip",
    analytics: false,
  });
  try {
    return (await demoByIp.limit(ip)).success;
  } catch (err) {
    console.error("[demo] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return true;
  }
}

let installByIp: Ratelimit | undefined;

/** "This device has the app": 20 per IP per hour, so nobody can run the count up. Fails closed; the device asks again. */
export async function allowInstallReport(ip: string): Promise<boolean> {
  installByIp ??= new Ratelimit({
    redis: redis(),
    limiter: Ratelimit.slidingWindow(20, "1 h"),
    prefix: "ratelimit:install:ip",
    analytics: false,
  });
  try {
    return (await installByIp.limit(ip)).success;
  } catch (err) {
    console.error("[app] rate limiter unavailable:", err instanceof Error ? err.message : err);
    return false;
  }
}
