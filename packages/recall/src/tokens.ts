import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

/*
 * Short-lived signed tokens between Recall and Dosinex (HMAC-SHA256, one shared secret that only these two servers hold).
 *   recall-handoff: Dosinex → Recall, "this person is signed in"; spent once.
 *   dosinex-recall: Recall → Dosinex, "I am asking on behalf of this person".
 *   recall-forgot: Recall → Dosinex, "email this person a link to choose a new password"; good for nothing else.
 *   dosinex-admin: Dosinex → Recall's admin endpoints, "this admin is asking"; Dosinex has already checked their role.
 *   recall-connect: Recall → itself, "this person has just allowed this AI app", carried by their own browser.
 * apps/web and apps/api hold the Dosinex side of the same format in packages/shared/src/recall-token.ts.
 */
export type TokenAudience = "recall-handoff" | "dosinex-recall" | "recall-forgot" | "dosinex-admin" | "recall-connect";
export type TokenClaims = {
  aud: TokenAudience;
  sub: string;
  jti: string;
  iat: number;
  exp: number;
  name?: string;
  state?: string;
};

const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

export function signToken(input: {
  aud: TokenAudience;
  sub: string;
  secret: string;
  now?: Date;
  ttlSeconds?: number;
  name?: string;
  state?: string;
}): string {
  if (input.secret.length < 32) throw new Error("The shared secret must be at least 32 characters");
  const iat = Math.floor((input.now ?? new Date()).getTime() / 1000);
  const claims: TokenClaims = {
    aud: input.aud,
    sub: input.sub.trim().toLowerCase(),
    jti: randomUUID(),
    iat,
    exp: iat + (input.ttlSeconds ?? 60),
    ...(input.name !== undefined && { name: input.name }),
    ...(input.state !== undefined && { state: input.state }),
  };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${body}.${mac(body, input.secret)}`;
}

/** The claims when the token is genuine, for this audience and still valid; otherwise null. Never throws. */
export function verifyToken(
  token: unknown,
  want: { aud: TokenAudience; secret: string; now?: Date },
): TokenClaims | null {
  if (typeof token !== "string" || token.length > 4096 || want.secret.length < 32) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = Buffer.from(mac(body, want.secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<TokenClaims>;
    const t = Math.floor((want.now ?? new Date()).getTime() / 1000);
    if (c.aud !== want.aud || !c.sub || !c.jti || typeof c.exp !== "number" || typeof c.iat !== "number") return null;
    return c.exp < t || c.iat > t + 30 ? null : (c as TokenClaims);
  } catch {
    return null;
  }
}
