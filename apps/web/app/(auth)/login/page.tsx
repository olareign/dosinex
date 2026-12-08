import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { demoEnabled } from "@/lib/demo";
import { AuthPanel } from "@/components/AuthPanel";
import { InstallApp } from "@/components/pwa/InstallApp";
import { DemoButtons } from "@/components/site/DemoButtons";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

// Auth.js redirects here with an error code when something fails before the form's own handling.
const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "Access denied for this account.",
};

type Props = { searchParams: Promise<{ error?: string; reset?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  const { error, reset } = await searchParams;

  return (
    <AuthPanel title="Welcome back" lead="Sign in to your page or your hiring account.">
      {reset && (
        <p className="sp-note" role="status">
          Password updated. Sign in with your new password.
        </p>
      )}
      {error && (
        <p className="sp-alert" role="alert">
          {ERROR_MESSAGES[error] ?? "Sign-in failed. Check your details and try again."}
        </p>
      )}
      <LoginForm />
      <InstallApp />
      <p className="au-alt">
        New to Dosinex? <Link href="/signup">Create your page</Link> or{" "}
        <Link href="/signup?as=recruiter">start hiring</Link>
      </p>
      {demoEnabled() && (
        <>
          <div className="au-divider" aria-hidden="true">
            Explore Dosinex
          </div>
          <DemoButtons plain />
          <p className="ds-note" style={{ textAlign: "center", marginTop: "calc(var(--space-2) * -1)" }}>
            Demo accounts. Sample people, no password, nothing sent or charged.
          </p>
        </>
      )}
    </AuthPanel>
  );
}
