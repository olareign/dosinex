import { NextResponse } from "next/server";
import { FILE_TYPES } from "@/content/assessment-files";
import { getUserRecord } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { getRecruiter } from "@/lib/recruiters";
import { hiring } from "@/lib/store";

/**
 * Serves an assessment file to the people allowed to see it, and nobody else (everyone else gets the same 404):
 * the recruiter who owns the assessment; the candidate who uploaded an answer; and, for a question's attachment, a
 * candidate invited to that assessment once they have started it.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await params;
  const missing = NextResponse.json({ error: "Not found." }, { status: 404 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return missing;
  const email = (await auth())?.user?.email?.toLowerCase();
  if (!email) return missing;
  const meta = await hiring().fileMeta(id);
  const ctx = meta ? await hiring().itemContext(meta.itemId) : null;
  if (!meta || !ctx) return missing;

  let allowed = false;
  const recruiter = await getRecruiter(email);
  // The owner, or a recruiter the owner asked to review this assessment.
  if (recruiter && !recruiter.suspendedAt && (await hiring().access(recruiter.email, ctx.assessmentId))) allowed = true;
  else {
    const account = await getUserRecord(email);
    if (account) {
      const mine = (await hiring().invitesForSlug(account.slug)).filter((i) => i.assessmentId === ctx.assessmentId);
      allowed = meta.inviteId ? mine.some((i) => i.id === meta.inviteId) : mine.some((i) => i.startedAt !== null);
    }
  }
  if (!allowed) return missing;
  const bytes = await hiring().fileBytes(id);
  if (!bytes) return missing;
  return new NextResponse(bytes as BodyInit, {
    headers: {
      // SVG only ever comes from the demo seed (uploads never accept it); like everything here it is served sandboxed.
      "Content-Type": FILE_TYPES[meta.mime] || meta.mime === "image/svg+xml" ? meta.mime : "application/octet-stream",
      // Pictures show in the page (a design to critique); everything else downloads.
      "Content-Disposition": `${meta.mime.startsWith("image/") && (FILE_TYPES[meta.mime] || meta.mime === "image/svg+xml") ? "inline" : "attachment"}; filename="${meta.name.replace(/"/g, "")}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}
