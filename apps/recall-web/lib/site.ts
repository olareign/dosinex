import type { Metadata } from "next";

/** Where the live site is. Only this address is meant for search engines (next.config.ts hides every other one). */
export const SITE = "https://recall.dosinex.com";
/** The pages search engines may list. All the others belong to one person, or are only a step on the way in. */
export const PUBLIC_PAGES = ["/", "/pricing", "/get"] as const;

/** What search engines and link previews say about a public page. Every other page stays hidden (app/layout.tsx). */
export function listed(path: (typeof PUBLIC_PAGES)[number], title: string, description: string): Metadata {
  const full = `${title} | Dosinex Recall`;
  // Named here because a page with its own preview text no longer inherits the picture (app/opengraph-image.png).
  const images = [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Dosinex Recall" }];
  return {
    title: { absolute: full },
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: {
      title: full,
      description,
      url: path,
      siteName: "Dosinex Recall",
      type: "website",
      locale: "en",
      images,
    },
    twitter: { card: "summary_large_image", title: full, description, images },
  };
}
