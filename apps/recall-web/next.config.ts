import type { NextConfig } from "next";

// "Continue with Dosinex" is a form that ends up there, and browsers check where a form is sent on to.
const SIGN_IN =
  process.env.NODE_ENV === "production" ? "https://dosinex.com https://*.dosinex.com" : "http://localhost:*";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // A CV of up to 3 MB, sent to our own server action.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // A page seen in the last few minutes comes back at once. Every change made through an action clears them all.
    staleTimes: { dynamic: 180, static: 180 },
  },
  headers: async () => [
    // Asked for afresh each time, so a new release is never held back by an old copy.
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    {
      source: "/:path*",
      headers: [
        // The listener shares memory between its workers, which browsers allow only on a page cut off from other sites.
        // Everything shown here comes from our own address, so nothing else is affected.
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Content-Security-Policy",
          value: `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self' ${SIGN_IN}`,
        },
        {
          key: "Permissions-Policy",
          value: "microphone=(self), camera=(self), display-capture=(self), geolocation=()",
        },
      ],
    },
    {
      // Test addresses stay out of search engines. On the live one each page decides (lib/site.ts).
      source: "/:path*",
      missing: [{ type: "host", value: "recall\\.dosinex\\.com" }],
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    },
    {
      // The public pages are the same for everyone. Our host shows its copy at once and makes a new one behind it, so
      // a visitor never waits for a server, and a new price shows within minutes. Browsers still ask every time.
      source: "/(|pricing)",
      headers: [{ key: "Vercel-CDN-Cache-Control", value: "max-age=120, stale-while-revalidate=3600" }],
    },
    {
      // An AI app may open these in a small window and wait to hear from it. Cutting the window off would lose the
      // answer. Links out of here load a fresh page, so the listener still gets the isolation it needs.
      source: "/(connect|auth/callback)",
      headers: [{ key: "Cross-Origin-Opener-Policy", value: "unsafe-none" }],
    },
  ],
};

export default nextConfig;
