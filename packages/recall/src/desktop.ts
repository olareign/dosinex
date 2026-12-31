import { z } from "zod";

/*
 * Signing the desktop app in through the person's own browser, the way Claude's desktop app does. The app makes a
 * secret and sends only its SHA-256 (the challenge) with a random state. Once the person is signed in on the website
 * and presses Open Recall, the website hands back a short one-use code. The code alone opens nothing: the API also
 * wants the secret behind the challenge, and only the app that asked has it.
 */

/** The address the website opens to hand the code back. The app registers it with the computer. */
export const DESKTOP_SCHEME = "dosinex-recall";
/** How long a code works after Open Recall was pressed, and how long an unanswered ask is kept. */
export const DESKTOP_CODE_MINUTES = 5;
export const DESKTOP_ASK_MINUTES = 30;
/** Wrong secrets an ask may see before it is thrown away. */
export const DESKTOP_TRIES = 5;

const random = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+$/);

/** Letters and digits that cannot be read as one another: no I, O, 0 or 1. */
export const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** A code as typed or pasted, in any case, with or without its dash or spaces. Null if it cannot be one. */
export function readDesktopCode(typed: string): string | null {
  const plain = typed.toUpperCase().replace(/[\s-]/g, "");
  if (plain.length !== 8 || [...plain].some((c) => !CODE_LETTERS.includes(c))) return null;
  return `${plain.slice(0, 4)}-${plain.slice(4)}`;
}

/** What the app puts in the address of the website's /desktop page. */
export const DesktopAsk = z.object({ challenge: random(43, 43), state: random(16, 128) });
export type DesktopAsk = z.infer<typeof DesktopAsk>;
export const DesktopAskId = random(22, 22);
export const DesktopAskMade = z.object({ id: DesktopAskId });
export type DesktopAskMade = z.infer<typeof DesktopAskMade>;
/** After Open Recall: the code to show and to hand back, and the state the app is waiting for. */
export type DesktopApproved = { code: string; state: string; expiresAt: string };

export const DesktopCode = z
  .string()
  .max(20)
  .transform((v, ctx) => {
    const code = readDesktopCode(v);
    if (!code) ctx.addIssue({ code: "custom", message: "That code is 8 letters and numbers, like K7QM-4XPA" });
    return code ?? "";
  });
export const RedeemDesktop = z.object({ code: DesktopCode, verifier: random(43, 128) });
export type RedeemDesktop = z.infer<typeof RedeemDesktop>;

/** The address that opens the app with the code. Only the code and the state, nothing about the person. */
export const desktopReturn = (code: string, state: string): string =>
  `${DESKTOP_SCHEME}://signed-in?${new URLSearchParams({ code, state })}`;
/** What the app reads from that address. Null for anything else. */
export function readDesktopReturn(url: string): { code: string; state: string } | null {
  const at = URL.parse(url);
  if (!at || at.protocol !== `${DESKTOP_SCHEME}:` || at.hostname !== "signed-in") return null;
  const code = readDesktopCode(at.searchParams.get("code") ?? "");
  const state = random(16, 128).safeParse(at.searchParams.get("state")).data;
  return code && state ? { code, state } : null;
}
