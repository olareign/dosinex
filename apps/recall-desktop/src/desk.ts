import type { Call, CallSummary, CvBrief, Page, SavedCv, Speed } from "@dosinex/recall";
import type { CardView } from "@dosinex/recall/extension";
import type { FromCard, Others } from "../../recall-extension/src/live";
import type { CardPlace } from "../../recall-extension/src/store";

/*
 * What passes between the app and its cue card. The card is open whenever Recall is, not only during a call: before a
 * call it is ready, with Start. During a call it shows what Recall's page sends, as in 0.2.0.
 */

/** The pass, as the card shows it. Null seconds: nothing is counted, such as for a tester. */
export type DeskPass = {
  leftSeconds: number | null;
  ofSeconds: number;
  usedSeconds: number;
  /** How much is used, from 0 to 1. */
  part: number;
  state: "none" | "unlimited" | "fine" | "low" | "last" | "out";
  /** Such as "Silver pass (7 days)". Empty when there is no pass. */
  name: string;
  /** When the pass ends, as an ISO time. Empty when there is none. */
  endsAt: string;
  /** Passes can be bought now. */
  selling: boolean;
  /** Free screenshots, and the minutes each one takes after that. Null: not counted. */
  shots: { left: number; of: number; minutes: number } | null;
};
/** The signed-in person and what the card offers them before a call. */
export type Desk = {
  name: string;
  email: string;
  pass: DeskPass;
  /** The speed a call starts on. Null while the admin hides speeds. */
  speed: Speed | null;
  fields: string[];
  shots: boolean;
  /** Alt X works in every app: the person wants it, and no other app has taken it. Said by the app, not by Recall. */
  key?: boolean;
};
/** A message that ends an action, said on the card in plain words. */
export type Said = { good: boolean; title: string; text: string; act?: "buy" | "again" };

/**
 * The call details from the card's three steps. A CV and a role are needed to start; the rest is optional. Recall keeps
 * them for the next call, without the company. Nothing of them is written to this computer.
 */
export type Details = {
  name: string;
  /** The saved CV answers follow. */
  cvId: string | null;
  summary: string;
  field: string;
  role: string;
  company: string;
  job: string;
  topics: string[];
  more: string;
};
/* No value lives here: the card and the app are bundled apart, and a value shared by both would make a shared file. */

export type ToDesk =
  | {
      desk: Desk;
      dark: boolean;
      place: CardPlace;
      sized: boolean;
      /** The field and speed picked for the next call. */
      field: string;
      speed: Speed | null;
    }
  | { view: CardView; place: CardPlace | undefined; app?: true; others?: Others | undefined; sized?: boolean }
  | { phase: "ready" | "starting" }
  | { ended: { seconds: number; id: string } }
  | { said: Said }
  | { clear: boolean }
  /** How loud the microphone or the call is now, 0 to 1. */
  | { heard: number }
  | { ask: "end" | "others" }
  | { gone: true }
  /** Null: Recall did not answer. */
  | { cvs: SavedCv[] | null }
  | { brief: { id: string; brief?: CvBrief; failed?: string } }
  | { uploaded: SavedCv }
  | { uploadFailed: string }
  | { past: Page<CallSummary> }
  | { pastCall: Call }
  | { pastFailed: string }
  | { deleted: string }
  /** How tall the open panel may be where it stands. */
  | { most: number }
  /** What they filled in last time, read once when the card opens. */
  | { last: Details | null }
  /** Topics from the CV and the job together. Null: they could not be read now. */
  | { topics: { key: string; list: string[] | null } }
  /** Alt X was pressed: start, or ask for what is missing first. */
  | { press: "start" }
  /** The key for typing a question from any app: the card has the keyboard now, and the cursor goes to the question. */
  | { press: "type" }
  /** Neither the card nor its form has the keyboard any more: the person pressed outside them. */
  | { press: "away" }
  /** The key that minimizes the card to its small bar, and opens it again. */
  | { press: "fold" };

export type FromDesk =
  | FromCard
  | { start: true }
  /** Close the whole app. During a call it ends the call first, and closes once it is saved. */
  | { quit: true }
  /** Put the card away between calls. Recall goes on waiting for its key. */
  | { hide: true }
  | { theme: "light" | "dark" }
  /** The browser page how a call went opens on. */
  | { open: "call"; id: string }
  | { list: "cvs" }
  | { brief: string }
  | { upload: { name: string; data: string; replaces?: string } }
  /** `keep`: also for the next call. */
  | { details: Details; keep?: boolean }
  | { topics: { key: string; id: string; job: string } }
  | { pastPage: number }
  | { pastOpen: string }
  | { pastDelete: string };
