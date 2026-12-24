import type { NextConfig } from "next";

// "Continue with Dosinex" is a form that ends up there, and browsers check where a form is sent on to.
const SIGN_IN =
  process.env.NODE_ENV === "production" ? "https://dosinex.com https://*.dosinex.com" : "http://localhost:*";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // A CV of up to 3 MB, sent to our own server action.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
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
        // A private test: keep every page out of search engines.
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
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
