import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/*
 * Dosinex's side of the tokens it swaps with Dosinex Recall, a separate product with its own servers and database.
 * Same format as packages/recall/src/tokens.ts; RECALL_SHARED_SECRET is known only to the two products' servers.
 *   recall-handoff: Dosinex → Recall, "this person is signed in here"; Recall accepts each one once.
 *   dosinex-recall: Recall → Dosinex, "I am asking for this person's own CVs".
 *   recall-forgot: Recall → Dosinex, "email this person a link to choose a new password"; good for nothing else.
 */
export type RecallClaims = { aud: string; sub: string; jti: string; iat: number; exp: number };

const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

/** A 60-second pass into Recall for a signed-in person, tied to the sign-in they started there (`state`). */
export function signRecallHandoff(input: {
  email: string;
  name: string;
  state: string;
  secret: string;
  now?: Date;
}): string {
  if (input.secret.length < 32) throw new Error("RECALL_SHARED_SECRET must be at least 32 characters");
  const iat = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const claims = {
    aud: "recall-handoff",
    sub: input.email.trim().toLowerCase(),
    jti: randomUUID(),
    iat,
    exp: iat + 60,
    name: input.name,
    state: input.state,
  };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${body}.${mac(body, input.secret)}`;
}

/** Who Recall is asking about, or null when the token is not genuine, not for this, or too old. Never throws. */
export function verifyRecallRequest(
  token: unknown,
  secret: string | undefined,
  now = new Date(),
  aud: "dosinex-recall" | "recall-forgot" = "dosinex-recall",
): { email: string } | null {
  if (typeof token !== "string" || token.length > 4096 || !secret || secret.length < 32) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(mac(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<RecallClaims>;
    const t = Math.floor(now.getTime() / 1000);
    if (c.aud !== aud || !c.sub || typeof c.exp !== "number" || typeof c.iat !== "number") return null;
    return c.exp < t || c.iat > t + 30 ? null : { email: c.sub };
  } catch {
    return null;
  }
}
