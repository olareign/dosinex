import { createHash } from "node:crypto";
import type { Certainty, Item, ItemKind, Origin } from "@dosinex/recall";
import { iso, type Q, type Row } from "../database/database.js";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .trim();
/** The same fact from two CVs, or pasted twice, has the same fingerprint and is kept once. */
export const fingerprint = (i: { kind: string; title: string; organisation: string; period: string }) =>
  createHash("sha256").update([i.kind, i.title, i.organisation, i.period].map(norm).join("|")).digest("hex");
export const contentHash = (text: string) =>
  createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest("hex");

export type NewItem = {
  kind: ItemKind;
  title: string;
  body: string;
  organisation: string;
  period: string;
  certainty: Certainty;
  invented?: string[];
};
export type Source = { origin: Origin; label: string; importId?: string; shareId?: string };

/** Adds what is new, always as "waiting": only the person decides what is kept. Never touches an item they have. */
export async function addItems(
  q: Q,
  accountId: string,
  list: NewItem[],
  from: Source,
): Promise<{ added: number; alreadyKnown: number }> {
  let added = 0;
  for (const i of list) {
    const [other] = i.period
      ? await q.query<{ period: string }>(
          `select period from items where account_id = $1 and kind = $2 and lower(title) = lower($3) and lower(organisation) = lower($4)
           and state <> 'removed' and period <> '' and lower(period) <> lower($5) limit 1`,
          [accountId, i.kind, i.title, i.organisation, i.period],
        )
      : [];
    const reason = i.invented?.length
      ? `We could not find ${i.invented.slice(0, 3).join(", ")} in what you sent. Check it first.`
      : other
        ? `You also have this one as ${other.period}. Keep the one that is right.`
        : i.certainty === "guess"
          ? "The AI guessed this. Keep it only if it is true."
          : null;
    const rows = await q.query(
      `insert into items (account_id, import_id, share_id, kind, title, body, organisation, period, origin, origin_label, certainty, check_reason, fingerprint)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) on conflict (account_id, fingerprint) do nothing returning id`,
      [
        accountId,
        from.importId ?? null,
        from.shareId ?? null,
        i.kind,
        i.title,
        i.body,
        i.organisation,
        i.period,
        from.origin,
        from.label.slice(0, 200),
        i.certainty,
        reason,
        fingerprint(i),
      ],
    );
    added += rows.length;
  }
  return { added, alreadyKnown: list.length - added };
}

export const ITEM_COLUMNS = "i.*, exists (select 1 from cues c where c.item_id = i.id) as has_cue";
export const toItem = (r: Row): Item => ({
  id: r.id as string,
  kind: r.kind as ItemKind,
  title: r.title as string,
  body: r.body as string,
  organisation: r.organisation as string,
  period: r.period as string,
  origin: r.origin as Origin,
  originLabel: r.origin_label as string,
  certainty: r.certainty as Certainty,
  checkReason: r.check_reason as string | null,
  state: r.state as Item["state"],
  edited: r.edited_at !== null,
  hasCue: Boolean(r.has_cue),
  createdAt: iso(r.created_at),
});
