import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { Feedback } from "@/components/feedback";
import { AppReady } from "@/components/install";
import { MENU_START } from "@/lib/menu";
import "./globals.css";

const font = Schibsted_Grotesk({ subsets: ["latin"], variable: "--font" });

export const metadata: Metadata = {
  title: { default: "Dosinex Recall", template: "%s | Dosinex Recall" },
  description: "Practise interviews with your own stories, and keep short cues beside you.",
  icons: { apple: "/icons/apple-180.png" },
  appleWebApp: { capable: true, title: "Recall", statusBarStyle: "default" },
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
        <script dangerouslySetInnerHTML={{ __html: THEME + MENU_START }} />
      </head>
      <body>
        <Feedback>{children}</Feedback>
        <AppReady />
      </body>
    </html>
  );
}
