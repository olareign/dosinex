import { launchPictures, OPENING_SCRIPT } from "@dosinex/recall/install";
import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { AppBar } from "@/components/app-bar";
import { Awake } from "@/components/awake";
import { ConsentNotice } from "@/components/consent";
import { Feedback } from "@/components/feedback";
import { AppReady, GetAppCard } from "@/components/install";
import { APP_START } from "@/lib/in-app";
import { MENU_START } from "@/lib/menu";
import { SITE } from "@/lib/site";
import "./globals.css";

const font = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Dosinex Recall", template: "%s | Dosinex Recall" },
  description: "Practise interviews with your own stories, and keep short cues beside you.",
  appleWebApp: { capable: true, title: "Recall", statusBarStyle: "default", startupImage: launchPictures() },
  // Next writes only the newer name of this. An iPhone reads this one before it shows its first picture.
  other: { "apple-mobile-web-app-capable": "yes" },
  // The public pages change this for themselves (lib/site.ts).
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1c3a" },
  ],
};

// Before first paint, so the page never flashes the wrong theme.
const THEME = `try{var t=localStorage.getItem("recall-theme");document.documentElement.dataset.theme=t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME + APP_START + MENU_START + OPENING_SCRIPT }} />
      </head>
      <body>
        <Feedback>
          <AppBar />
          {children}
        </Feedback>
        <AppReady />
        <Awake />
        <GetAppCard />
        <ConsentNotice />
      </body>
    </html>
  );
}
