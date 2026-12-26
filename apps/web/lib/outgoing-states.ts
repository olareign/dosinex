/** Where an email that could not go straight out has got to. */
export const OUTGOING_STATES = ["waiting", "sending", "sent", "failed", "unsure", "removed"] as const;
export type OutgoingState = (typeof OUTGOING_STATES)[number];
export type OutgoingWhy = "limit" | "gmail_login" | "refused" | "no_answer" | "too_old" | "unreadable";
