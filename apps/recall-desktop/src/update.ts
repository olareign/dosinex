import { APP_FILES, type AppRelease } from "@dosinex/recall/downloads";
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

/* What the app decides about a new version of itself, without Electron, so it can be tested on its own. */

/** The largest file this will ever save. The setup program is about 100 MB. */
const MOST = 400_000_000;

const parts = (v: string) => (/^\d+\.\d+\.\d+$/.test(v) ? v.split(".").map(Number) : null);
/** Only ever forwards: an older version on the website never replaces a newer one here. */
export function newer(there: string, here: string): boolean {
  const [a, b] = [parts(there), parts(here)];
  if (!a || !b) return false;
  const i = a.findIndex((n, k) => n !== b[k]);
  return i >= 0 && a[i]! > b[i]!;
}

/** Reads the website's answer. Anything unexpected counts as no new version. */
export function readRelease(found: unknown, here: string): AppRelease | null {
  const r = (typeof found === "object" && found !== null ? found : {}) as Partial<Record<keyof AppRelease, unknown>>;
  if (typeof r.version !== "string" || !newer(r.version, here)) return null;
  const w = (typeof r.windows === "object" && r.windows !== null ? r.windows : {}) as {
    url?: unknown;
    sha256?: unknown;
  };
  const windows =
    typeof w.url === "string" &&
    w.url.startsWith(APP_FILES) &&
    typeof w.sha256 === "string" &&
    /^[0-9a-f]{64}$/.test(w.sha256)
      ? { url: w.url, sha256: w.sha256 }
      : null;
  return { version: r.version, windows };
}

/** A restart now would cost them something: a call, a practice or a recording is open. */
export const inTheMiddle = (path: string): boolean => /^\/(live|practice|record)(\/|$)/.test(path);

/** Saves the file only if it is, byte for byte, the one the website named. What does not match is deleted, never opened. */
export async function saveChecked(body: ReadableStream<Uint8Array>, sha256: string, to: string): Promise<void> {
  const hash = createHash("sha256");
  const part = `${to}.part`;
  let size = 0;
  try {
    await pipeline(
      Readable.fromWeb(body as import("node:stream/web").ReadableStream),
      new Transform({
        transform(chunk: Buffer, _, next) {
          size += chunk.length;
          hash.update(chunk);
          next(size > MOST ? new Error("the update is too large") : null, chunk);
        },
      }),
      createWriteStream(part, { mode: 0o700 }),
    );
    if (hash.digest("hex") !== sha256) throw new Error("the update is not the file it should be");
    await rename(part, to);
  } catch (err) {
    await rm(part, { force: true });
    throw err;
  }
}
