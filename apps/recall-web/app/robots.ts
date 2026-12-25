import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// Private pages are not named here: they say "do not list" themselves, which a search engine must be let in to read.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
