import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { FILE_MAX_BYTES, FILE_TYPES, safeName } from "@/content/assessment-files";
import { getUserRecord } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { myInvite, writable } from "@/lib/hiring";
import { getRecruiter } from "@/lib/recruiters";
import { hiring } from "@/lib/store";

/*
 * Uploads for assessments. A candidate uploads the answer to a file task during their own attempt; a recruiter
 * attaches the document a question needs (a statement, a drawing) before anyone starts. Files are stored in the
 * database and only ever served through /api/assess/file/[id], which checks who is asking.
 */

const Fields = z.object({ itemId: z.string().uuid(), inviteId: z.string().uuid().optional() });

export async function POST(request: Request): Promise<NextResponse> {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email) return NextResponse.json({ error: "Sign in again to upload files." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const fields = Fields.safeParse({ itemId: form?.get("itemId"), inviteId: form?.get("inviteId") || undefined });
  if (!fields.success || !(file instanceof File))
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "That file is empty." }, { status: 400 });
  if (file.size > FILE_MAX_BYTES)
    return NextResponse.json(
      { error: "That file is larger than 4 MB. Save a smaller copy and try again." },
      { status: 413 },
    );
  if (!FILE_TYPES[file.type])
    return NextResponse.json(
      { error: "Upload a PDF, Word, Excel, PowerPoint, CSV, text or image file." },
      { status: 415 },
    );

  const ctx = await hiring().itemContext(fields.data.itemId);
  if (!ctx || (ctx.kind !== "file" && ctx.kind !== "review" && ctx.kind !== "design"))
    return NextResponse.json({ error: "That question does not take files." }, { status: 404 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const id = randomUUID();
  const now = new Date();

  if (fields.data.inviteId) {
    // A candidate's answer: only their own attempt, only while it is open.
    const account = await getUserRecord(email);
    const inv = account ? await myInvite(account.slug, fields.data.inviteId, now) : null;
    if (!inv || inv.assessmentId !== ctx.assessmentId)
      return NextResponse.json({ error: "That assessment was not found." }, { status: 404 });
    if (!writable(inv, now))
      return NextResponse.json({ error: "Time is up. Your saved answers were submitted." }, { status: 409 });
    if (ctx.kind !== "file") return NextResponse.json({ error: "That question does not take files." }, { status: 404 });
    await hiring().putFile(
      { id, itemId: fields.data.itemId, inviteId: inv.id, name: safeName(file.name), mime: file.type, bytes },
      now,
    );
    await hiring().saveAnswer(inv.id, fields.data.itemId, { fileId: id }, now);
    return NextResponse.json({ id, name: safeName(file.name), size: file.size });
  }

  // A recruiter's attachment: only on their own assessment, only before anyone has started.
  const recruiter = await getRecruiter(email);
  if (!recruiter || recruiter.suspendedAt || recruiter.email !== ctx.recruiterEmail)
    return NextResponse.json({ error: "That question was not found." }, { status: 404 });
  if (await hiring().locked(ctx.assessmentId))
    return NextResponse.json(
      { error: "Someone has started this assessment, so it can no longer change." },
      { status: 409 },
    );
  await hiring().putFile(
    { id, itemId: fields.data.itemId, inviteId: null, name: safeName(file.name), mime: file.type, bytes },
    now,
  );
  return NextResponse.json({ id, name: safeName(file.name), size: file.size });
}
