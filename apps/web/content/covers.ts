import { type Project } from "./schemas";

/*
 * Which picture stands for a project, best first: a photo the owner uploaded, then the picture read from the
 * project's website. With neither, there is no picture: the project shows an empty, structured frame (see
 * CoverImage), never a stock photo standing in for work that is not the person's own. Pure, so the card, the
 * project page, the page metadata and the dashboard all agree.
 */

export type Cover =
  | { kind: "upload" | "preview"; url: string; alt: string }
  /** Nothing of the owner's yet: render a frame, not an image. */
  | { kind: "empty"; alt: string };

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** The preview only counts while it was read from the link the project has now. */
export function currentPreview(p: Pick<Project, "websiteUrl" | "preview">): NonNullable<Project["preview"]> | undefined {
  return p.websiteUrl && p.preview?.sourceUrl === p.websiteUrl ? p.preview : undefined;
}

export function projectCover(p: Project): Cover {
  const upload = p.images[0];
  if (upload) return { url: upload.url, alt: upload.caption || p.title, kind: "upload" };
  const preview = currentPreview(p);
  if (preview?.image) {
    return { url: preview.image, alt: `${p.title}, ${hostOf(preview.sourceUrl)}`, kind: "preview" };
  }
  return { kind: "empty", alt: `${p.title}: no photo yet` };
}

/** True when the owner still has something to add: no photo of their own and nothing read from a website. */
export function needsCover(p: Project): boolean {
  return projectCover(p).kind === "empty";
}

/** The picture's address, or undefined when the project has none (e.g. to leave it out of link previews). */
export const coverUrl = (c: Cover): string | undefined => (c.kind === "empty" ? undefined : c.url);
