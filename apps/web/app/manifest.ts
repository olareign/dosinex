import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Dosinex",
    short_name: "Dosinex",
    description: "A clean portfolio page for your projects, credentials and CV.",
    // Signed-in people are sent on from here to their own dashboard (professional or recruiter).
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#fafafd",
    theme_color: "#fafafd",
    // Raise `v` when the artwork changes: phones only refresh an installed icon when its address is new.
    icons: [
      { src: "/brand/app-192.png?v=2", sizes: "192x192", type: "image/png" },
      { src: "/brand/app-512.png?v=2", sizes: "512x512", type: "image/png" },
      { src: "/brand/app-maskable-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
