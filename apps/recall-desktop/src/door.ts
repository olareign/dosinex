import { createHash, randomBytes } from "node:crypto";

/*
 * What the desktop app needs to sign in through the browser, without Electron, so it can be tested on its own. The
 * secret never leaves this computer; the browser only ever sees its SHA-256.
 */

export type Asking = { verifier: string; challenge: string; state: string };
export function newAsk(): Asking {
  const verifier = randomBytes(32).toString("base64url");
  return {
    verifier,
    challenge: createHash("sha256").update(verifier).digest("base64url"),
    state: randomBytes(18).toString("base64url"),
  };
}
/** The page the person signs in on. Only the challenge and the state go into it. */
export const signInAddress = (recall: string, { challenge, state }: Asking): string =>
  `${recall}/desktop?${new URLSearchParams({ challenge, state })}`;
/** Recall's sign-in and sign-up pages: reaching one in the app means the session has ended. */
export const isDoor = (path: string): boolean => path === "/sign-in" || path === "/sign-up";
