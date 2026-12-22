import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Authenticator-app codes (RFC 6238: SHA-1, 30 seconds, 6 digits), which is what Google Authenticator, Authy, 1Password
 * and the phones' own apps all read. Checked against the RFC's published test values in totp.test.ts.
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;

export function base32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  return bits > 0 ? out + ALPHABET[(value << (5 - bits)) & 31] : out;
}

export const stepAt = (now: Date): number => Math.floor(now.getTime() / 1000 / STEP_SECONDS);

export function codeAt(secret: Uint8Array, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  const offset = mac[mac.length - 1]! & 15;
  const number = (mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(number).padStart(6, "0");
}

/**
 * The step a code belongs to, or null. One step either side is accepted, so a phone clock up to 30 seconds out still
 * works. The caller must also refuse a step it has already accepted: a code is good once.
 */
export function matchStep(secret: Uint8Array, code: string, now: Date): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = stepAt(now);
  const given = Buffer.from(code);
  let found: number | null = null;
  // Every candidate is compared, whichever matches, so timing says nothing about how close a guess was.
  for (const step of [current, current - 1, current + 1]) {
    if (timingSafeEqual(Buffer.from(codeAt(secret, step)), given) && found === null) found = step;
  }
  return found;
}

/** The address a QR code carries. The issuer and email are what the app shows beside the code. */
export function otpauthUrl(secret: Uint8Array, email: string): string {
  const issuer = "Dosinex Admin";
  const params = new URLSearchParams({ secret: base32(secret), issuer, algorithm: "SHA1", digits: "6", period: "30" });
  // Some apps show a "+" from form encoding as a plus sign, so spaces are written %20.
  return `otpauth://totp/${encodeURIComponent(`${issuer}:${email}`)}?${params.toString().replace(/\+/g, "%20")}`;
}

/** The secret in groups of four, for typing by hand. */
export const readableSecret = (secret: Uint8Array): string =>
  base32(secret)
    .match(/.{1,4}/g)!
    .join(" ");
