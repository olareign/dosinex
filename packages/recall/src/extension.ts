import { z } from "zod";
import { SPEEDS, type Speed } from "./call.js";

/*
 * What passes between Recall's page and the desktop app, at the end of this file. The first part belongs to the browser
 * extension, which is no longer part of the product. Its code is kept in apps/recall-extension to learn from.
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

/*
 * A live call with the extension's help. Recall's page listens, answers and writes the remarks. The extension only lends
 * it the sound of the tab the person opened Recall on, and shows the answer on a card there. They speak over one port,
 * which the browser opens to Recall's own address and to nothing else.
 */
export const CALL_PORT = "recall-call";
const short = z.string().max(2000);
/** Requests from the desktop card's panels. */
export const WorkspaceRequest = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("details") }),
  z.object({ kind: z.literal("history") }),
  z.object({ kind: z.literal("cv"), id: z.uuid() }),
  z.object({ kind: z.literal("call"), id: z.uuid() }),
  z.object({ kind: z.literal("delete"), id: z.uuid() }),
  z.object({
    kind: z.literal("save"),
    details: z.object({
      title: z.string().min(2).max(160),
      company: z.string().max(160),
      about: z.string().max(20000),
      cvId: z.uuid().nullable(),
    }),
    field: z.string().max(60),
  }),
  z.object({
    kind: z.literal("upload"),
    name: z.string().max(200),
    data: z.string().max(4_200_000),
    replaces: z.uuid().optional(),
  }),
]);
export type WorkspaceRequest = z.infer<typeof WorkspaceRequest>;
export type WorkspaceReply = {
  kind: WorkspaceRequest["kind"];
  error?: string | undefined;
  data?: unknown;
};
/** What the card shows. The words of the call are never sent to it. */
export const CardView = z.object({
  state: z.enum(["on", "paused"]),
  clock: z.string().max(12),
  writing: z.boolean(),
  asked: short,
  basis: z.string().max(80),
  points: z.array(short).max(12),
  code: z.string().max(8000),
  /** The languages the code can be switched to. `on`: the one shown. `near`: offered straight away, not behind "More". */
  langs: z
    .array(z.object({ name: z.string().max(40), on: z.boolean(), near: z.boolean() }))
    .max(20)
    .default([]),
  /** The language it is being turned into right now. */
  turning: z.string().max(40).default(""),
  say: short,
  /** The same words with their key parts between **. An older website sends only `say`, and an older card reads only that. */
  marked: short.default(""),
  /** The call is being started, so nothing is heard yet. */
  starting: z.boolean().default(false),
  /** The call is not heard right now. The card offers to connect again. */
  broken: z.boolean().default(false),
  /** Which answer this is, once it is whole, so the card can keep the earlier ones to go back to. */
  id: z.string().max(80).default(""),
  note: short,
  shots: z.boolean(),
  /** The desktop app may keep the card out of a shared screen. An older website never asks. */
  hide: z.boolean().default(false),
  /** Seconds of live time left on the pass. Null: no limit, or not known yet. An older website sends none. */
  left: z.number().int().min(0).max(100_000_000).nullable().default(null),
  passTotal: z.number().int().min(0).max(100_000_000).optional(),
  /** Listening stopped and will not start again by itself. Only Reconnect brings it back. */
  lost: z.boolean().default(false),
  /** What `note` is about, so a card that shows time and connection in its own way can leave the note out. */
  about: z.enum(["", "time", "connection"]).default(""),
  /** The speed this call answers at, when the card offers speeds. Null: it offers none. */
  speed: z.enum(SPEEDS).nullable().default(null),
  /** The admin's fields of work, and the one this call uses. Empty: the card offers none. */
  fields: z.array(z.string().max(60)).max(40).default([]),
  field: z.string().max(60).default(""),
});
export type CardView = z.infer<typeof CardView>;
export const CARD_PRESSES = ["help", "shot", "pause", "end", "again"] as const;
export type CardPress = (typeof CARD_PRESSES)[number];

/** From Recall's page. `clear` takes the card out of the way while a screenshot is taken. */
export const FromPage = z.union([
  z.object({ show: CardView.nullable() }),
  z.object({ clear: z.boolean() }),
  // How loud the microphone or the call is now, 0 to 1. Only for the bars on the card.
  z.object({ heard: z.number().min(0).max(1) }),
  z.object({ front: z.literal(true) }),
  z.object({ workspaceReady: z.literal(true) }),
  z.object({ listen: z.literal(true) }),
  z.object({ still: z.literal(true) }),
  // Whether the person wants shortcuts. Only the desktop app takes them from other apps.
  z.object({ keys: z.boolean() }),
  // How the call stands. ready: it can start. stuck: the person has to see the page. ended: the remarks are there.
  z.object({ call: z.enum(["ready", "stuck", "ended"]) }),
  z.object({
    workspace: z.object({
      kind: z.enum(["details", "history", "cv", "call", "delete", "save", "upload"]),
      error: z.string().optional(),
      data: z.unknown().optional(),
    }),
  }),
  // From the small window that starts a call: which one, how tall the window has to be, or that it can go.
  z.object({
    quick: z.union([
      z.object({ open: z.uuid(), solid: z.number().int().min(40).max(100).optional(), dark: z.boolean().optional() }),
      z.object({ tall: z.number().min(60).max(2000) }),
      z.literal("close"),
    ]),
  }),
]);
export type FromPage = z.infer<typeof FromPage>;
/** To Recall's page. `tab` is the site the person opened Recall on; `stream` names its sound, for that page only. */
export type ToPage =
  | { tab: string | null }
  | { stream: string | null }
  /** `sure`: they were already asked, so the page does not ask again. */
  | { press: CardPress; sure?: true }
  /** The code of the answer on the card, in this language. */
  | { language: string }
  /** A question typed on the card. */
  | { typed: string }
  /** The speed picked on the desktop card, for the next answers. */
  | { speed: Speed }
  /** The field of work picked or typed on the desktop card, for the next answers. */
  | { field: string }
  | { workspace: WorkspaceRequest }
  | { start: true };

/** The desktop app's side of the same talk, found on Recall's page as `recallDesktop`. `on` returns how to stop. */
export type DesktopBridge = {
  post: (m: FromPage) => void;
  on: (hear: (m: ToPage) => void) => () => void;
  /** Legacy desktop capability, retained for older app versions. */
  tags?: true;
  /** It stays ready in the background, and starts a call from any app. Since 0.1.3. */
  quick?: true;
  /** It can start listening again by itself, and its card has a Reconnect button. Since 0.1.8. */
  again?: true;
};
