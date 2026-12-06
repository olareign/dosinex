import * as pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { unspace } from "./parse";

// pdf.js looks for its worker here before trying to load a worker file by path, which a bundled server cannot do.
(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= pdfjsWorker;

export class PdfReadError extends Error {
  constructor(readonly reason: "NOT_PDF" | "ENCRYPTED" | "EMPTY" | "UNREADABLE") {
    super(reason);
    this.name = "PdfReadError";
  }
}

/** Largest PDF we read, and the most pages: a CV is a few pages, so anything bigger is not one. */
export const MAX_PDF_BYTES = 4 * 1024 * 1024;
const MAX_PAGES = 8;

export type Piece = { text: string; x: number; y: number; end: number; size: number };

/** One line of the CV, with the size of its largest text (a name is usually the biggest thing on the page). */
export type PdfLine = { text: string; size: number };

/** What the PDF gave us: its lines in reading order, and how many letters of real text there were. */
export type PdfLayout = { lines: PdfLine[]; letters: number; pages: number };

/** The text of a PDF as lines, top to bottom, each column read in turn. */
export async function pdfLines(bytes: Uint8Array): Promise<string[]> {
  return (await pdfLayout(bytes)).lines.map((l) => l.text);
}

/**
 * The text of a PDF as lines in reading order. pdf.js hands back loose pieces of text with positions, so lines are
 * rebuilt by grouping pieces that sit at the same height. Designed CVs (Canva, Word templates) often have two columns,
 * a sidebar with contact details and skills beside the main story; read row by row across the page the two mix into
 * nonsense ("Abuja, Nigeria  CHIDI OKAFOR"). So each page is first split into columns where there is a clear empty
 * band between them, and each column is read top to bottom, the one holding the biggest text (the name) first.
 * A wide gap inside a line (a right-aligned date) is kept as two spaces, which the parser reads as a separator.
 */
export async function pdfLayout(bytes: Uint8Array): Promise<PdfLayout> {
  if (bytes.byteLength < 5 || String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-")
    throw new PdfReadError("NOT_PDF");

  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  let doc;
  try {
    doc = await task.promise;
  } catch (err) {
    await task.destroy();
    throw new PdfReadError(err instanceof Error && err.name === "PasswordException" ? "ENCRYPTED" : "UNREADABLE");
  }

  try {
    const lines: PdfLine[] = [];
    const pages = Math.min(doc.numPages, MAX_PAGES);
    for (let n = 1; n <= pages; n += 1) {
      const page = await doc.getPage(n);
      const width = page.getViewport({ scale: 1 }).width;
      const content = await page.getTextContent();
      const pieces: Piece[] = [];
      for (const item of content.items) {
        if (!("str" in item) || item.str.trim() === "") continue;
        const [a = 0, b = 0, c = 0, d = 0, x = 0, y = 0] = item.transform as number[];
        const size = Math.max(Math.hypot(a, b), Math.hypot(c, d), item.height || 0);
        pieces.push({ text: item.str, x, y, end: x + item.width, size });
      }
      for (const column of columns(pieces, width)) lines.push(...group(column));
    }
    if (lines.length === 0) throw new PdfReadError("EMPTY"); // a scanned or flattened CV is only pictures
    const letters = lines.reduce((n, l) => n + letterCount(l.text), 0);
    return { lines, letters, pages };
  } finally {
    await task.destroy();
  }
}

/** Letters in a piece of text: what counts as "real text" when deciding whether a side of the page is a column. */
const letterCount = (s: string) => s.match(/\p{L}/gu)?.length ?? 0;
/** A row that is only dates ("2019 – 2021", "Jan 2022 – Present") belongs to a date column, not a column of its own. */
const DATE_WORD = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?|present|current|now|date|to";
const DATE_ONLY = new RegExp(`^(?:[\\s\\d/.,()–—-]|${DATE_WORD})*$`, "i");

/**
 * Splits a page into columns at a clear empty vertical band, or returns it whole. A split needs: the band in the middle
 * 70% of the page, nearly nothing crossing it, and real text on both sides (not just a column of right-aligned dates).
 */
export function columns(pieces: Piece[], width: number): Piece[][] {
  if (pieces.length < 12 || width <= 0) return [pieces];
  const BIN = 2;
  const bins = Math.ceil(width / BIN) + 1;
  const cover = new Array<number>(bins).fill(0);
  for (const p of pieces)
    for (let b = Math.max(0, Math.floor(p.x / BIN)); b <= Math.min(bins - 1, Math.floor(p.end / BIN)); b++)
      cover[b]! += 1;

  // The widest run of (nearly) uncovered bins in the middle of the page.
  const allowed = Math.max(1, Math.floor(pieces.length * 0.02));
  let best: { from: number; to: number } | null = null;
  let runStart = -1;
  const lo = Math.floor((width * 0.15) / BIN);
  const hi = Math.ceil((width * 0.85) / BIN);
  for (let b = lo; b <= hi + 1; b++) {
    const open = b <= hi && cover[b]! <= allowed;
    if (open && runStart < 0) runStart = b;
    if (!open && runStart >= 0) {
      if (!best || b - runStart > best.to - best.from) best = { from: runStart, to: b };
      runStart = -1;
    }
  }
  if (!best || (best.to - best.from) * BIN < 10) return [pieces];
  const split = ((best.from + best.to) / 2) * BIN;

  const left = pieces.filter((p) => (p.x + p.end) / 2 < split);
  const right = pieces.filter((p) => (p.x + p.end) / 2 >= split);
  const total = letterCount(pieces.map((p) => p.text).join(""));
  const realSide = (side: Piece[]) => {
    if (side.length === 0) return false;
    const letters = letterCount(side.map((p) => p.text).join(""));
    const rows = new Set(side.map((p) => Math.round(p.y / 3)));
    const dateRows = side.filter((p) => DATE_ONLY.test(p.text.trim())).length;
    return letters >= Math.max(60, total * 0.12) && rows.size >= 4 && dateRows / side.length < 0.5;
  };
  if (!realSide(left) || !realSide(right)) return [pieces];

  // The column with the biggest text (usually the name) is read first; otherwise left to right.
  const biggest = (side: Piece[]) => Math.max(...side.map((p) => p.size));
  return biggest(right) > biggest(left) + 0.5 ? [right, left] : [left, right];
}

/** Pieces at (nearly) the same height are one line; lines run top to bottom, pieces left to right. */
function group(pieces: Piece[]): PdfLine[] {
  const rows: Piece[][] = [];
  for (const p of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r[0]!.y - p.y) <= 3);
    if (row) row.push(p);
    else rows.push([p]);
  }
  return rows
    .sort((a, b) => b[0]!.y - a[0]!.y)
    .map((row) => {
      row.sort((a, b) => a.x - b.x);
      let line = "";
      let end = -Infinity;
      for (const p of row) {
        const gap = p.x - end;
        // Each piece is collapsed on its own first, so "B A C K E N D" + "E N G I N E E R" keeps its word break.
        const text = unspace(p.text);
        if (line === "") line = text;
        else if (gap > 14) line += `  ${text}`;
        else if (gap > 0.6 && !/\s$/.test(line) && !/^\s/.test(text)) line += ` ${text}`;
        else line += text;
        end = p.end;
      }
      return { text: unspace(line.replace(/[ \t]+$/g, "").trim()), size: Math.max(...row.map((p) => p.size)) };
    })
    .filter((l) => l.text.length > 0);
}
