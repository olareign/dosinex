import type { Metadata } from "next";
import Link from "next/link";
import { Door, Notice } from "@/components/door";
import { NewPasswordForm } from "@/components/door-forms";

// The token is in the address: keep it out of Referer headers and search results.
export const metadata: Metadata = {
  title: "Choose a new password",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

/** Opened from the email. The link is only used up when the new password is saved. */
export default async function NewPassword({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { token } = await searchParams;
  return (
    <Door
      title="Choose a new password"
      lead="If you use one password for Recall and Dosinex, this changes it for both."
    >
      {typeof token === "string" && token ? (
        <NewPasswordForm token={token} />
      ) : (
        <>
          <Notice>This link is not complete. Open it again from the email, or ask for a new one.</Notice>
          <Link className="btn primary" href="/sign-in">
            Back to sign in
          </Link>
        </>
      )}
    </Door>
  );
}
