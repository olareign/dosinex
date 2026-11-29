import { randomUUID } from "node:crypto";
import type { Db } from "@dosinex/shared";

/*
 * Recordings and strict-check snapshots (Phase C1, C2). The browser sends the bytes straight here with a ticket the
 * web server signed after checking who is asking. This service checks again, against the database, that the attempt
 * is in progress and the question or check really asks for this kind of media.
 */

export type MediaKind = "recording" | "camera" | "screen";

export const RECORDING_TYPES = [
  "video/webm",
  "video/mp4",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
];
export const SNAPSHOT_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_RECORDING = 12 * 1024 * 1024;
export const MAX_SNAPSHOT = 1536 * 1024;
/** One snapshot of each kind per this many seconds; the screen takes one every two minutes. */
export const SNAPSHOT_GAP_S = 45;
/** Snapshots are deleted after this many days; recordings stay with the answer. */
export const SNAPSHOT_DAYS = 90;
/** Uploads are accepted a little after the deadline, so a recording finished in the last seconds still lands. */
const UPLOAD_GRACE_MS = 90_000;

export type Refusal = { refused: string; status: 400 | 403 | 404 | 409 | 413 | 429 };
export type Stored = { id: string };

const baseType = (mime: string) => mime.split(";")[0]!.trim().toLowerCase();

export class MediaService {
  constructor(private readonly db: Db) {}

  /** Checks and stores one upload. `scope` comes from the ticket: "recording:<itemId>", "camera" or "screen". */
  async store(
    inviteId: string,
    scope: string,
    mimeRaw: string,
    bytes: Buffer,
    seconds: number,
    now = new Date(),
  ): Promise<Stored | Refusal> {
    const [kindRaw, itemId] = scope.split(":");
    const kind = kindRaw as MediaKind;
    if (!["recording", "camera", "screen"].includes(kind)) return { refused: "Unknown upload", status: 400 };
    const mime = baseType(mimeRaw);
    const types = kind === "recording" ? RECORDING_TYPES : SNAPSHOT_TYPES;
    if (!types.includes(mime)) return { refused: "That kind of file is not accepted here", status: 400 };
    if (bytes.byteLength === 0) return { refused: "The upload was empty", status: 400 };
    if (bytes.byteLength > (kind === "recording" ? MAX_RECORDING : MAX_SNAPSHOT))
      return { refused: "The upload is too large", status: 413 };

    const rows = await this.db.query<{
      status: string;
      started_at: unknown;
      time_limit_min: number;
      extra_minutes: number;
      strict: unknown;
      assessment_id: string;
    }>(
      `select i.status, i.started_at, a.time_limit_min, i.extra_minutes, a.strict, a.id as assessment_id
         from assessment_invites i join assessments a on a.id = i.assessment_id where i.id = $1`,
      [inviteId],
    );
    const inv = rows[0];
    if (!inv) return { refused: "Not found", status: 404 };
    if (inv.status !== "in_progress" || !inv.started_at)
      return { refused: "This attempt is not in progress", status: 409 };
    const deadline =
      new Date(String(inv.started_at instanceof Date ? inv.started_at.toISOString() : inv.started_at)).getTime() +
      (inv.time_limit_min + inv.extra_minutes) * 60_000;
    if (now.getTime() > deadline + UPLOAD_GRACE_MS) return { refused: "Time is up for this attempt", status: 409 };

    if (kind === "recording") {
      const items = await this.db.query<{ kind: string; config: unknown }>(
        "select kind, config from assessment_items where id = $1 and assessment_id = $2",
        [itemId ?? "", inv.assessment_id],
      );
      if (items[0]?.kind !== "recording") return { refused: "Not found", status: 404 };
      const cfg = (typeof items[0].config === "string" ? JSON.parse(items[0].config) : items[0].config) as {
        retakes?: number;
      };
      const takes = await this.db.query<{ n: number }>(
        "select count(*)::int as n from assessment_media where invite_id = $1 and item_id = $2 and kind = 'recording'",
        [inviteId, itemId],
      );
      if (takes[0]!.n >= (cfg?.retakes ?? 2) + 1)
        return { refused: "No more takes are allowed for this question", status: 409 };
    } else {
      const strict = (typeof inv.strict === "string" ? JSON.parse(inv.strict) : inv.strict) as Record<
        string,
        boolean
      > | null;
      if (!strict?.[kind]) return { refused: "This assessment does not use that check", status: 403 };
      const recent = await this.db.query<{ n: number }>(
        "select count(*)::int as n from assessment_media where invite_id = $1 and kind = $2 and created_at > $3",
        [inviteId, kind, new Date(now.getTime() - SNAPSHOT_GAP_S * 1000).toISOString()],
      );
      if (recent[0]!.n > 0) return { refused: "A snapshot was taken a moment ago", status: 429 };
    }

    const id = randomUUID();
    await this.db.query(
      `insert into assessment_media (id, invite_id, item_id, kind, mime, size, seconds, bytes, created_at, purge_after)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        id,
        inviteId,
        kind === "recording" ? itemId : null,
        kind,
        mime,
        bytes.byteLength,
        Math.max(0, Math.min(600, Math.round(seconds) || 0)),
        bytes,
        now.toISOString(),
        kind === "recording" ? null : new Date(now.getTime() + SNAPSHOT_DAYS * 86_400_000).toISOString(),
      ],
    );
    return { id };
  }

  async read(id: string): Promise<{ mime: string; bytes: Buffer } | null> {
    const rows = await this.db.query<{ mime: string; bytes: Uint8Array }>(
      "select mime, bytes from assessment_media where id = $1",
      [id],
    );
    const r = rows[0];
    return r ? { mime: r.mime, bytes: Buffer.from(r.bytes) } : null;
  }

  async setTranscript(id: string, text: string, source: string) {
    await this.db.query("update assessment_media set transcript = $2, transcript_source = $3 where id = $1", [
      id,
      text.slice(0, 20000),
      source,
    ]);
  }

  async setFlags(id: string, flags: string[]) {
    await this.db.query("update assessment_media set flags = $2 where id = $1", [
      id,
      JSON.stringify(flags.slice(0, 5)),
    ]);
  }

  /** Deletes snapshots past their 90 days. Safe to run any number of times, on any number of servers. */
  async purge(now = new Date()): Promise<number> {
    const rows = await this.db.query<{ id: string }>(
      "delete from assessment_media where purge_after is not null and purge_after < $1 returning id",
      [now.toISOString()],
    );
    return rows.length;
  }
}

/** The byte range a browser asked for ("bytes=0-" style), or null for the whole file. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | null | "bad" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return "bad";
  let start: number;
  let end: number;
  if (m[1] === "") {
    const n = Number(m[2]);
    if (!n) return "bad";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start > end || start >= size) return "bad";
  return { start, end };
}
