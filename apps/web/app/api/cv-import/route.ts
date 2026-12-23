import { currentSettings } from "@/lib/plans";
import { NextResponse } from "next/server";
import { getUserRecord } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { aiReadPdf, aiReadText, canReadPictures } from "@/lib/cv-import/ai";
import { mergeCv, redact } from "@/lib/cv-import/guard";
import { parseCv, type ImportedCv } from "@/lib/cv-import/parse";
import { MAX_PDF_BYTES, PdfReadError, pdfLayout, type PdfLayout } from "@/lib/cv-import/pdf-text";
import { allowCvImport, allowCvPictureRead } from "@/lib/ratelimit";

// Reading a picture-only CV with AI can take most of a minute.
export const maxDuration = 90;

const READ_ERRORS: Record<PdfReadError["reason"], string> = {
  NOT_PDF: "That file is not a PDF. Save your CV as a PDF and try again.",
  ENCRYPTED: "That PDF is password protected. Remove the password and try again.",
  EMPTY: "We could not find any text in that PDF. It may be a scan or a picture of a CV; start from scratch instead.",
  UNREADABLE: "We could not read that PDF. Try saving it again from your word processor.",
};

/** Under this many letters a PDF is treated as pictures: a designed export with its text turned into shapes. */
const MIN_LETTERS = 150;

const NOTHING: ImportedCv = {
  name: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  summary: "",
  yearsExperience: "",
  experiences: [],
  education: [],
  certifications: [],
};

/**
 * Reads an uploaded CV (PDF) and suggests what to put on the page. Nothing is saved here and the file is not kept: the
 * answer goes back to the browser, where the person checks every box before choosing to add it (applyCvImportAction).
 *
 * A PDF with text: the layout-aware reader and the rules fill the boxes, then AI sorts the same text (contact details
 * taken out first) and the guardrails keep only what the CV really says. A PDF that is only pictures: AI reads the
 * pages, when it is switched on and the person has picture reads left today.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await auth();
  const email = session?.user?.email;
  const account = email ? await getUserRecord(email) : null;
  if (!account) return NextResponse.json({ error: "Sign in again to import your CV." }, { status: 401 });
  if (!(await allowCvImport(account.slug))) {
    return NextResponse.json({ error: "Too many imports. Try again in an hour." }, { status: 429 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("cv");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a PDF to upload." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: READ_ERRORS.EMPTY }, { status: 400 });
  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json({ error: "That PDF is too large. Keep it under 4 MB." }, { status: 413 });
  }
  const bytes = new Uint8Array(await file.arrayBuffer());

  let layout: PdfLayout | null = null;
  try {
    layout = await pdfLayout(bytes);
  } catch (err) {
    if (!(err instanceof PdfReadError)) {
      console.error("[cv-import] unexpected failure:", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "Something went wrong reading that file. Try again." }, { status: 500 });
    }
    if (err.reason !== "EMPTY") return NextResponse.json({ error: READ_ERRORS[err.reason] }, { status: 422 });
  }

  const now = new Date();
  const aiOn = (await currentSettings()).features.cvReading;
  if (!layout || layout.letters < MIN_LETTERS) {
    if (!aiOn || !canReadPictures()) return NextResponse.json({ error: READ_ERRORS.EMPTY }, { status: 422 });
    if (!(await allowCvPictureRead(account.slug))) {
      return NextResponse.json(
        {
          error:
            "That CV is a picture, and you have used today's picture reads. Try again tomorrow, upload a PDF saved from Word or Google Docs, or start from scratch.",
        },
        { status: 429 },
      );
    }
    const read = await aiReadPdf(bytes);
    if (!read) {
      return NextResponse.json(
        { error: "We could not read that CV. Try a PDF saved from Word or Google Docs, or start from scratch." },
        { status: 422 },
      );
    }
    return NextResponse.json(mergeCv(NOTHING, read, null, now));
  }

  const lines = layout.lines.map((l) => l.text);
  const rules = parseCv(
    lines,
    now,
    layout.lines.map((l) => l.size),
  );
  const text = lines.join("\n");
  const ai = aiOn ? await aiReadText(redact(text)) : null;
  return NextResponse.json(mergeCv(rules, ai, text, now));
}
