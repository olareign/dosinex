import { launchPictures, OPENING_SCRIPT } from "@dosinex/recall/install";
import type { Metadata, Viewport } from "next";
import { ConsentNotice } from "@/components/consent/ConsentNotice";
import { GetAppCard } from "@/components/pwa/GetApp";
import { PwaRoot } from "@/components/pwa/PwaRoot";
import { PRIVACY_UPDATED } from "@/content/privacy";
import { publicSiteUrl } from "@/lib/env";
import { ROOT_THEME_SCRIPT } from "@/lib/theme";
import { bricolage, figtree, inter } from "./fonts";
import "@/styles/tokens.css";
import "@/styles/sp.css";
import "@/styles/app.css";
import "@/styles/motion.css";

export const metadata: Metadata = {
  metadataBase: publicSiteUrl(),
  applicationName: "Dosinex",
  title: { default: "Dosinex", template: "%s · Dosinex" },
  description: "A clean portfolio page for your projects, credentials and CV.",
  openGraph: { siteName: "Dosinex", type: "website", locale: "en" },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
  appleWebApp: { capable: true, title: "Dosinex", statusBarStyle: "default", startupImage: launchPictures() },
  // Next writes only the newer name of this. An iPhone reads this one before it shows its first picture.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafd" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0e1d" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // data-theme is set by the head script before first paint (viewer choice or OS setting);
    // without JS the :root tokens give the light "sheet" theme.
    <html lang="en" className={`${inter.variable} ${figtree.variable} ${bricolage.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ROOT_THEME_SCRIPT + OPENING_SCRIPT }} />
      </head>
      <body className="sp-root">
        {children}
        <PwaRoot />
        <GetAppCard />
        <ConsentNotice version={PRIVACY_UPDATED} />
      </body>
    </html>
  );
}
