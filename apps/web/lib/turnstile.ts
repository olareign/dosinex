import "server-only";
import { env, publicSiteUrl } from "./env";
import type { TurnstileAction } from "./turnstile-actions";

/*
 * Cloudflare Turnstile: the "are you human" check on every sign-in, sign-up and password form. The widget in the form puts a one-use token in
 * `cf-turnstile-response`; the server checks it with Cloudflare before doing anything else. Docs:
 * https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** Cloudflare's published test secrets: they always pass (or always fail). Never acceptable in production. */
const TEST_SECRETS = new Set([
  "1x0000000000000000000000000000000AA",
  "2x0000000000000000000000000000000AA",
  "3x0000000000000000000000000000000AA",
]);

export type TurnstileResult = "ok" | "off" | "failed" | "unavailable";

type Deps = { secret?: string; nodeEnv?: string; fetch?: typeof fetch; host?: string };

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** The secret to use, or undefined when the check is off (no key, or a test key in production). */
export function turnstileSecret(deps: Deps = {}): string | undefined {
  const secret = deps.secret ?? env().TURNSTILE_SECRET_KEY;
  const nodeEnv = deps.nodeEnv ?? env().NODE_ENV;
  if (!secret) return undefined;
  if (nodeEnv === "production" && TEST_SECRETS.has(secret)) {
    console.error("[turnstile] a test secret is set in production; the bot check is OFF. Use the real secret.");
    return undefined;
  }
  return secret;
}

/**
 * Checks a token, that it was made by this form (`action`) and on this site. "off" when no secret is configured. "unavailable" when Cloudflare could not answer in time: the
 * caller refuses the attempt with a "try again" message rather than letting an unchecked request through.
 */
export async function verifyTurnstile(
  token: unknown,
  ip: string,
  action: TurnstileAction,
  deps: Deps = {},
): Promise<TurnstileResult> {
  const secret = turnstileSecret(deps);
  if (!secret) return "off";
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) return "failed";
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const res = await (deps.fetch ?? fetch)(VERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return "unavailable";
    const data = (await res.json()) as { success?: unknown; action?: unknown; hostname?: unknown };
    if (data.success !== true) return "failed";
    // Cloudflare's test keys answer with a made-up form and site, so there is nothing to compare (never in production).
    if (TEST_SECRETS.has(secret)) return "ok";
    const here = bareHost(deps.host ?? publicSiteUrl().hostname);
    if (data.action === action && typeof data.hostname === "string" && bareHost(data.hostname) === here) return "ok";
    console.warn("[turnstile] refused a token made for another form or site");
    return "failed";
  } catch {
    return "unavailable";
  }
}

/** The words a form shows when the check did not pass. */
export function turnstileMessage(r: TurnstileResult): string | null {
  if (r === "failed") return "The check that you are human has not finished. Wait for its tick, then try again.";
  if (r === "unavailable") return "We could not check that you are human just now. Try again in a moment.";
  return null;
}
