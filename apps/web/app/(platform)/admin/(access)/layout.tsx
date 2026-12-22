import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import markOnDark from "@/public/brand/dosinex-mark-ondark.svg";
import "@/styles/admin-access.css";

export const metadata: Metadata = {
  title: { absolute: "Admin sign-in | Dosinex" },
  robots: { index: false, follow: false },
};

/** Split screen: who this is for on the left, the form centred on the right. Nobody needs to be signed in here. */
export default function AdminAccessLayout({ children }: { children: ReactNode }) {
  return (
    <div className="aa">
      <aside className="aa-side">
        <Logo height={30} onDark />
        <div className="aa-side-text">
          <p className="aa-side-title">Admin</p>
          <p>Sign-ins are recorded, and every change you make is kept in Admin history under your name.</p>
        </div>
        <Image src={markOnDark} alt="" width={420} height={420} className="aa-mark" />
      </aside>
      <div className="aa-main">
        <div className="aa-bar">
          <span className="aa-phone-logo">
            <Logo height={26} />
          </span>
          <ThemeToggle />
        </div>
        <main className="aa-box">{children}</main>
      </div>
    </div>
  );
}
