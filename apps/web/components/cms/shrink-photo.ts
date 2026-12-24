"use client";

/** Longest side after shrinking: sharp on a large screen, and well under the upload limit as a JPG. */
const MAX_SIDE = 2560;
const JPG_QUALITY = 0.85;

/**
 * Redraws a photo as a JPG no larger than MAX_SIDE. Throws when this browser can't read the format (HEIC opens in
 * Safari but not in most others), so the caller decides what to do instead.
 */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't redraw photos.");
    // JPG has no transparency: without this, see-through areas of a PNG would turn black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("The photo could not be redrawn."))),
        "image/jpeg",
        JPG_QUALITY,
      ),
    );
  } finally {
    bitmap.close();
  }
}
