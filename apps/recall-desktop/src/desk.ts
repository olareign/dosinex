import type { Speed } from "@dosinex/recall";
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
};
/** A message that ends an action, said on the card in plain words. */
export type Said = { good: boolean; title: string; text: string; act?: "buy" | "again" };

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
  | { ask: "end" | "others" }
  | { gone: true };

export type FromDesk =
  | FromCard
  | { start: true }
  | { theme: "light" | "dark" }
  /** The browser page how a call went opens on. */
  | { open: "call"; id: string };
