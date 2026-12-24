import { z } from "zod";

/*
 * What passes between the browser extension, Recall's web app and its API. The extension may read cues, and nothing
 * else: its token opens no other endpoint.
 */

/** The id Chrome gives the build loaded from a folder, fixed by the public key in its manifest. */
export const UNPACKED_EXTENSION_ID = "cljejomjfbomgbkbhkbefhfmhbhjecna";
export const ExtensionId = z.string().regex(/^[a-p]{32}$/, "That is not a browser extension's id");
const random = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+$/);

/** What the extension puts in the address of the approval page. The challenge is the SHA-256 of a secret it keeps. */
export const ExtensionAsk = z.object({
  extension: ExtensionId,
  challenge: random(43, 43),
  state: random(16, 128),
});
export type ExtensionAsk = z.infer<typeof ExtensionAsk>;
export const ApproveExtension = ExtensionAsk.extend({ browser: z.string().trim().max(40).default("") });
/** Chrome hands this address back to the extension that asked and to nothing else. It is never opened as a page. */
export const extensionReturn = (ask: ExtensionAsk, answer: { code: string } | { error: "denied" }): string =>
  `https://${ask.extension}.chromiumapp.org/recall?${new URLSearchParams({ ...answer, state: ask.state })}`;

export const RedeemExtension = z.object({ code: random(43, 43), verifier: random(43, 128) });
export const ExtensionToken = z.object({ token: z.string().min(20), expiresAt: z.string() });
export type ExtensionToken = z.infer<typeof ExtensionToken>;

export const ExtensionCue = z.object({
  id: z.string(),
  title: z.string(),
  question: z.string(),
  basis: z.enum(["memory", "none"]),
  cards: z.array(z.object({ label: z.string(), words: z.string(), details: z.array(z.string()) })),
  story: z.string(),
});
export type ExtensionCue = z.infer<typeof ExtensionCue>;
export const ExtensionCues = z.object({ isDemo: z.boolean(), cues: z.array(ExtensionCue) });
export type ExtensionCues = z.infer<typeof ExtensionCues>;

/** One connected browser on the Account page. */
export type ExtensionLink = {
  id: string;
  browser: string;
  connectedAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
};
