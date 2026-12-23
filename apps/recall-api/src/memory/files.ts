import { strFromU8, unzipSync } from "fflate";
import { FILE_MAX_BYTES, PASTE_MAX } from "@dosinex/recall";
import { ApiProblem } from "../problem.js";

/* Reads a person's own file into plain text. Files are hostile until read: sizes are capped before anything is unpacked. */

const refuse = (message: string) => new ApiProblem(400, "CHECK_FILE", message, { file: message });
const UNPACKED_MAX = 10 * 1024 * 1024;
const PDF_PAGES = 30;

function unzip(data: Uint8Array, wanted: (name: string) => boolean): Record<string, Uint8Array> {
  let total = 0;
  let files = 0;
  try {
    return unzipSync(data, {
      filter: (f) => {
        if (!wanted(f.name)) return false;
        total += f.originalSize;
        files += 1;
        if (total > UNPACKED_MAX || files > 200)
          throw refuse("That file is too big once it is opened. Send a smaller one.");
        return true;
      },
    });
  } catch (err) {
    if (err instanceof ApiProblem) throw err;
    throw refuse("We could not open that file. Save it again and try once more.");
  }
}

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function docxText(data: Uint8Array): string {
  const doc = unzip(data, (n) => n === "word/document.xml")["word/document.xml"];
  if (!doc) throw refuse("We could not find any text in that Word file.");
  return strFromU8(doc)
    .replace(/<w:tab\b[^>]*\/>/g, " ")
    .replace(/<w:br\b[^>]*\/>|<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(\w+));/gi, (all, dec, hex, name) => {
      if (name) return ENTITY[name] ?? all;
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    });
}

async function pdfText(data: Uint8Array): Promise<string> {
  const { getDocument, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(data),
    verbosity: VerbosityLevel.ERRORS,

    useSystemFonts: false,
  });
  try {
    const pdf = await task.promise;
    const out: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, PDF_PAGES); n++) {
      const page = await pdf.getPage(n);
      let y: number | undefined;
      let line = "";
      for (const i of (await page.getTextContent()).items) {
        if (!("str" in i)) continue;
        const top = i.transform[5] as number;
        if (y !== undefined && Math.abs(top - y) > 2 && line) {
          out.push(line);
          line = "";
        }
        y = top;
        line +=
          line && i.str && !line.endsWith(" ") && !i.str.startsWith(" ") && i.width > 0 && i.hasEOL === false
            ? i.str
            : i.str;
        if (i.hasEOL) {
          out.push(line);
          line = "";
        }
      }
      if (line) out.push(line);
    }
    return out.join("\n");
  } catch {
    throw refuse("We could not read that PDF. If it is locked, save a copy without a password.");
  } finally {
    await task.destroy().catch(() => undefined);
  }
}

export async function readFile(name: string, base64: string): Promise<string> {
  const data = new Uint8Array(Buffer.from(base64, "base64"));
  if (data.length > FILE_MAX_BYTES) throw refuse("That file is bigger than 3 MB. Send a smaller one.");
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
  let text: string;
  if (ext === "md" || ext === "txt") text = new TextDecoder("utf-8").decode(data);
  else if (ext === "docx") text = docxText(data);
  else if (ext === "pdf") text = await pdfText(data);
  else if (ext === "zip")
    text = Object.values(unzip(data, (n) => /\.(md|txt)$/i.test(n) && !n.startsWith("__MACOSX")))
      .map((f) => strFromU8(f))
      .join("\n\n");
  else throw refuse("Send a PDF, Word, Markdown, text or zip file.");
  // Postgres cannot hold a zero byte, and no CV needs one.
  text = text.replaceAll("\0", "").trim();
  if (text.length < 40)
    throw refuse("There is no text we can read in that file. If it is a scan or a photo, paste the text instead.");
  if (text.length > PASTE_MAX)
    throw refuse(
      `That file has more than ${PASTE_MAX.toLocaleString("en")} characters. Send the part about your work.`,
    );
  return text;
}
