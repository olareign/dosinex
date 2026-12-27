import { createHash, createHmac } from "node:crypto";

/**
 * The secret part of a sharing link: 192 bits that only this server can work out, so the owner can copy the link again
 * while nothing that opens it is stored. A new version makes the old link worthless.
 */
export const shareToken = (secret: string, id: string, version: number): string =>
  createHmac("sha256", secret).update(`shared-hours:${id}:${version}`).digest("base64url").slice(0, 32);
export const shareHash = (token: string): string => createHash("sha256").update(token).digest("hex");
