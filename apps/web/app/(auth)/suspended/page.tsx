import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { recruiterSignOut } from "@/app/(recruit)/recruit/actions";
import { AuthPanel } from "@/components/AuthPanel";
import { env } from "@/lib/env";
import { getRecruiter } from "@/lib/recruiters";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Account paused", robots: { index: false } };

/** Where a recruiter lands while an admin has paused their account. Everyone else is sent on. */
export default async function SuspendedPage() {
  const user = await requireUser();
  if (!(await getRecruiter(user.email))?.suspendedAt) redirect("/dashboard");
  const support = env().SUPPORT_EMAIL;
  return (
    <AuthPanel
      title="Your hiring account is paused"
      lead="You can't search, message or open your roles for now. Nothing has been deleted."
      side="hiring"
    >
      {support && (
        <p>
          If you think this is a mistake, email <a href={`mailto:${support}`}>{support}</a>.
        </p>
      )}
      <form action={recruiterSignOut}>
        <button type="submit" className="sp-btn sp-btn--primary" style={{ width: "100%" }}>
          Sign out
        </button>
      </form>
    </AuthPanel>
  );
}
