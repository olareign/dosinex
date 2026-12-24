import type { UploadKind } from "./form-spec";

type UploadRule = {
  contentTypes: readonly string[];
  /** For the file picker: types plus extensions, because some systems don't know the type of a HEIC photo. */
  accept: string;
  /** What the image service takes. A bigger photo is made smaller in the browser first. */
  maxBytes: number;
  hint: string;
};

const MB = 1024 * 1024;
const PHOTOS = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;
const accept = (types: readonly string[]) => [...types, ".heic", ".heif"].join(",");

/** Shared by the upload route (enforced) and the upload widgets (early feedback). */
export const UPLOAD_RULES: Record<UploadKind, UploadRule> = {
  image: {
    contentTypes: PHOTOS,
    accept: accept(PHOTOS),
    maxBytes: 10 * MB,
    hint: "JPG, PNG, WebP or iPhone photo (HEIC)",
  },
  document: {
    contentTypes: [...PHOTOS, "application/pdf"],
    accept: accept([...PHOTOS, "application/pdf"]),
    maxBytes: 10 * MB,
    hint: "PDF up to 10 MB, or a photo",
  },
};

/** Past this a phone's browser may run out of memory opening the photo, so it is refused unopened. */
export const MAX_SOURCE_BYTES = 60 * MB;

const TYPE_BY_EXTENSION: Readonly<Record<string, string>> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
};

/**
 * The file's type, or the one its name suggests when the browser gives none (common for HEIC, and for files opened
 * from some Android apps). Only early feedback: the image service checks the real contents.
 */
export function uploadType(file: { name: string; type: string }): string {
  if (file.type) return file.type.toLowerCase();
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  return (extension && TYPE_BY_EXTENSION[extension]) || "";
}

/** Path for an upload: `{slug}/{folder}/{safe-name}`. The route rejects anything outside `{slug}/`. */
export function uploadPath(slug: string, folder: string, fileName: string): string {
  const safe =
    fileName
      .toLowerCase()
      .replace(/[^a-z0-9.]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-80) || "file";
  return `${slug}/${folder}/${safe}`;
}
