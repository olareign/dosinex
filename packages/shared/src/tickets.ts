import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * A ticket lets a browser make one kind of request straight to the API for a few minutes: upload a recording or a
 * snapshot for one attempt, or watch one stored recording. The web server checks who is asking first, then signs a
 * ticket naming exactly what is allowed (HMAC-SHA256 with INTERNAL_API_SECRET). Its audience is not the service
 * token's, so a ticket can never stand in for a signed-in person and a service token can never open media.
 *
 * Why tickets: recordings are larger than the web host lets a request carry (about 4.5 MB), so the bytes go to the
 * API directly.
 */

export type TicketPurpose = "media-put" | "media-get";

export type Ticket = {
  aud: "dosinex-ticket";
  purpose: TicketPurpose;
  /** media-put: the invite id; media-get: the media id. */
  id: string;
  /** media-put: "recording:<itemId>", "camera" or "screen". media-get: "". */
  scope: string;
  exp: number;
};

const AUD = "dosinex-ticket";
const mac = (body: string, secret: string) => createHmac("sha256", secret).update(`ticket.${body}`).digest("base64url");

export function signTicket(
  t: { purpose: TicketPurpose; id: string; scope: string },
  secret: string,
  now = new Date(),
  ttlSeconds = 300,
): string {
  if (secret.length < 32) throw new Error("INTERNAL_API_SECRET must be at least 32 characters");
  const claims: Ticket = { aud: AUD, ...t, exp: Math.floor(now.getTime() / 1000) + ttlSeconds };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${body}.${mac(body, secret)}`;
}

/** The ticket when it is genuine, for this purpose and not expired; otherwise null. Never throws. */
export function verifyTicket(token: unknown, purpose: TicketPurpose, secret: string, now = new Date()): Ticket | null {
  if (typeof token !== "string" || token.length > 2048 || !secret) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(mac(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<Ticket>;
    if (c.aud !== AUD || c.purpose !== purpose || typeof c.id !== "string" || typeof c.scope !== "string") return null;
    if (typeof c.exp !== "number" || c.exp < Math.floor(now.getTime() / 1000)) return null;
    return { aud: AUD, purpose, id: c.id, scope: c.scope, exp: c.exp };
  } catch {
    return null;
  }
}
