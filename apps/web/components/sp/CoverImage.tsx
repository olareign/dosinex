import { ImageIcon } from "lucide-react";
import Image from "next/image";
import type { Cover } from "@/content/covers";

/** Our own files and Cloudinary uploads go through the image optimiser; a site's own picture linked directly does not. */
function optimisable(url: string): boolean {
  if (url.startsWith("/")) return true;
  try {
    return new URL(url).hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

/**
 * A project's picture, or, when it has none, an empty frame in the same box: a quiet outline with an image glyph, so
 * every card keeps the same shape and nothing pretends to be the person's work.
 */
export function CoverImage({ cover, sizes, priority }: { cover: Cover; sizes: string; priority?: boolean }) {
  if (cover.kind === "empty") {
    return (
      <span className="sp-frame" role="img" aria-label={cover.alt}>
        <ImageIcon className="sp-frame-glyph" aria-hidden="true" strokeWidth={1.5} />
      </span>
    );
  }
  return (
    <Image
      src={cover.url}
      alt={cover.alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={!optimisable(cover.url)}
    />
  );
}
