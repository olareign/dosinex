import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * How the web server tells the API who is signed in. The web server signs a short-lived token (HMAC-SHA256 with
 * INTERNAL_API_SECRET, shared by both and never sent to a browser); the API checks the signature, the audience and
 * the expiry on every request. Server to server only: the browser never sees or holds it.
 */

export type ServiceClaims = {
  /** The signed-in person's email, lower case. Empty for a public request made on nobody's behalf. */
  sub: string;
  aud: "dosinex-api";
  /** Seconds since the epoch. */
  iat: number;
  exp: number;
};

const AUD = "dosinex-api";
const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

/** A token for one request: valid for `ttlSeconds` (60 by default). */
export function signServiceToken(sub: string, secret: string, now = new Date(), ttlSeconds = 60): string {
  if (secret.length < 32) throw new Error("INTERNAL_API_SECRET must be at least 32 characters");
  const iat = Math.floor(now.getTime() / 1000);
  const claims: ServiceClaims = { sub: sub.trim().toLowerCase(), aud: AUD, iat, exp: iat + ttlSeconds };
  const body = b64(JSON.stringify(claims));
  return `${body}.${mac(body, secret)}`;
}

/** The claims when the token is genuine, for this API and not expired; otherwise null. Never throws. */
export function verifyServiceToken(token: unknown, secret: string, now = new Date()): ServiceClaims | null {
  if (typeof token !== "string" || token.length > 2048 || !secret) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(mac(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<ServiceClaims>;
    const t = Math.floor(now.getTime() / 1000);
    if (c.aud !== AUD || typeof c.sub !== "string" || typeof c.exp !== "number" || typeof c.iat !== "number")
      return null;
    // A little clock skew is fine; a token from the future is not.
    if (c.exp < t || c.iat > t + 30) return null;
    return { sub: c.sub, aud: AUD, iat: c.iat, exp: c.exp };
  } catch {
    return null;
  }
}
