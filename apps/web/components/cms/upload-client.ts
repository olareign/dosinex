"use client";

import type { UploadKind } from "@/content/form-spec";
import { MAX_SOURCE_BYTES, UPLOAD_RULES, uploadPath, uploadType } from "@/content/uploads";
import { shrinkPhoto } from "./shrink-photo";

type Signed = { uploadUrl: string; apiKey: string; signature: string; fields: Record<string, string> };

const errorOf = (body: unknown): string | null => {
  if (typeof body !== "object" || body === null || !("error" in body)) return null;
  const e = body.error;
  if (typeof e === "string") return e;
  return typeof e === "object" && e !== null && "message" in e && typeof e.message === "string" ? e.message : null;
};

const isHeic = (type: string) => type === "image/heic" || type === "image/heif";

/**
 * Checks a chosen file and gets it ready to send. Phone photos over the limit are made smaller rather than refused,
 * and iPhone (HEIC) photos become JPGs. When this browser can't open a HEIC, it goes as it is and the image service
 * converts it (see `viewable`). Throws with words for the person when the file can't be used.
 */
export async function prepareFile(
  file: File,
  kind: UploadKind,
  shrink: (file: Blob) => Promise<Blob> = shrinkPhoto,
): Promise<File> {
  const rule = UPLOAD_RULES[kind];
  const type = uploadType(file);
  if (!rule.contentTypes.includes(type)) throw new Error(`${file.name} can't be used here. Choose a ${rule.hint}.`);
  if (file.size === 0) throw new Error(`${file.name} is empty. Choose another file.`);

  const fits = file.size <= rule.maxBytes;
  if (fits && !isHeic(type)) return file;

  const tooLarge = () =>
    new Error(`${file.name} is too large. Choose one under ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`);
  if (!type.startsWith("image/") || file.size > MAX_SOURCE_BYTES) throw tooLarge();
  const smaller = await shrink(file).catch(() => null);
  if (smaller && smaller.size <= rule.maxBytes) {
    return new File([smaller], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
  }
  if (fits) return file;
  throw tooLarge();
}

/** Only Safari shows a .heic address. Asking the image service for the same picture as .jpg works everywhere. */
const viewable = (url: string) => url.replace(/\.hei[cf]$/i, ".jpg");

/** Uploads a file browser → Cloudinary with a signature from /api/upload. Returns the public (https) URL. */
export async function uploadFile(
  chosen: File,
  opts: { slug: string; folder: string; kind: UploadKind },
): Promise<string> {
  const file = await prepareFile(chosen, opts.kind);

  const fail = (reason: string) => new Error(`Couldn't upload ${file.name}: ${reason}`);
  try {
    const signRes = await fetch("/api/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pathname: uploadPath(opts.slug, opts.folder, file.name), kind: opts.kind }),
    });
    const signBody: unknown = await signRes.json().catch(() => null);
    if (!signRes.ok) throw fail(errorOf(signBody) ?? "the server refused the upload");
    const signed = signBody as Signed;

    const form = new FormData();
    for (const [k, v] of Object.entries(signed.fields)) form.set(k, v);
    form.set("api_key", signed.apiKey);
    form.set("signature", signed.signature);
    form.set("file", file);
    const res = await fetch(signed.uploadUrl, { method: "POST", body: form });
    const body = (await res.json().catch(() => null)) as { secure_url?: string } | null;
    if (!res.ok || !body?.secure_url) throw fail(errorOf(body) ?? "the image service refused the file");
    return viewable(body.secure_url);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Couldn't upload")) throw err;
    throw fail("check your connection and try again");
  }
}
