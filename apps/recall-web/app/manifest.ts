import type { MetadataRoute } from "next";

/** What a phone or computer needs to install Recall as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/home",
    name: "Dosinex Recall",
    short_name: "Recall",
    description: "Help on live calls, from your own work.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#5a31f4",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Live calls", url: "/live" },
      { name: "Your cues", url: "/cues" },
      { name: "Record a video", url: "/record" },
    ],
  };
}
