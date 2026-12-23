import type { Problem } from "@dosinex/recall";

/** What every action hands back: the data, or words the person can act on. */
export type Result<T = undefined> = { ok: true; data: T } | ({ ok: false } & Problem);
