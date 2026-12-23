import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  randomInt,
} from "node:crypto";

/*
 * Everything secret about an admin account that is stored: authenticator secrets are encrypted (AES-256-GCM), backup
 * codes are keyed hashes, and link and session tokens are plain hashes of 256 random bits. The key is
 * ADMIN_ENCRYPTION_KEY, separate from AUTH_SECRET so that changing one never locks people out of the other.
 */

export type AdminKeys = { encrypt: Buffer; backup: Buffer };

export function adminKeys(secret: string): AdminKeys {
  const derive = (use: string) => Buffer.from(hkdfSync("sha256", secret, "dosinex-admin", use, 32));
  return { encrypt: derive("totp-secret"), backup: derive("backup-codes") };
}

/** `v1.<iv>.<tag>.<data>`. The admin's id is bound in, so a value copied onto another admin's row will not open. */
export function seal(keys: AdminKeys, adminId: string, plain: Uint8Array): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys.encrypt, iv).setAAD(Buffer.from(adminId));
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(
    ".",
  );
}

/** Throws when the value was changed, belongs to someone else, or was sealed with a different key. */
export function open(keys: AdminKeys, adminId: string, sealed: string): Buffer {
  const [version, iv, tag, data] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unreadable admin secret");
  const decipher = createDecipheriv("aes-256-gcm", keys.encrypt, Buffer.from(iv, "base64url"), { authTagLength: 16 })
    .setAAD(Buffer.from(adminId))
    .setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]);
}

export const newToken = (): string => randomBytes(32).toString("base64url");
export const hashToken = (token: string): string => createHash("sha256").update(token).digest("hex");

// No 0/O or 1/I/L: these get read off paper.
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const BACKUP_CODES = 10;

export function newBackupCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < BACKUP_CODES) {
    const chars = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    codes.add(`${chars.slice(0, 4)}-${chars.slice(4)}`);
  }
  return [...codes];
}

/** The code as stored characters: capitals, no dash or spaces. Null when it cannot be one of ours. */
export function normaliseBackupCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  return /^[2-9A-HJKMNP-Z]{8}$/.test(code) ? code : null;
}

export function hashBackupCode(keys: AdminKeys, adminId: string, code: string): string {
  return createHmac("sha256", keys.backup)
    .update(`${adminId}:${code.replace("-", "")}`)
    .digest("hex");
}
