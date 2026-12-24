/*
 * A script for a video, cut into lines short enough to read at a glance, and the way it follows a voice. Everything
 * counts in words, so the voice, a steady pace and the space bar all move the same mark.
 */
export type Line = { text: string; part: number; from: number; to: number };
export type Script = { lines: Line[]; words: string[]; parts: number };

const LINE = 13;
const PART = 70;
/** Calm reading aloud, in words a minute. */
export const CALM = 140;

const split = (text: string) => text.split(/\s+/).filter(Boolean);
const sentences = (text: string) => text.match(/[^.!?…]+[.!?…]*["”’)]*\s*/g) ?? [];
/** The letters and figures of a word, without accents or marks, so "It’s" and "its" are the same. */
export const plain = (word: string) =>
  word
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();

function lines(sentence: string): string[] {
  const words = split(sentence);
  const out: string[] = [];
  while (words.length > LINE) {
    // Breathe at a comma when there is one, and never leave one word alone on the last line.
    let at = 0;
    for (let i = 4; i < LINE; i++) if (/[,;:]$/.test(words[i]!)) at = i + 1;
    at ||= words.length - LINE < 4 ? Math.ceil(words.length / 2) : LINE;
    out.push(words.splice(0, at).join(" "));
  }
  if (words.length) out.push(words.join(" "));
  return out;
}

export function readScript(text: string): Script {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  const script: Script = { lines: [], words: [], parts: 0 };
  for (const block of blocks) {
    let inPart = 0;
    for (const s of sentences(block)) {
      const long = split(s).length;
      if (!long) continue;
      // A long paragraph becomes several parts, cut between sentences.
      if (inPart && inPart + long > PART) {
        script.parts++;
        inPart = 0;
      }
      inPart += long;
      for (const t of lines(s)) {
        const from = script.words.length;
        script.words.push(...split(t).map(plain));
        script.lines.push({ text: t, part: script.parts, from, to: script.words.length });
      }
    }
    if (inPart) script.parts++;
  }
  return script;
}

export const readingTime = (words: number, pace = CALM) => Math.ceil((words / pace) * 60);

/** A short way to finish: the last thing the script says, up to two sentences. */
export function shortEnding(text: string): string {
  const all = sentences(
    text
      .trim()
      .split(/\n\s*\n/)
      .at(-1) ?? "",
  ).map((s) => s.trim());
  const two = all.slice(-2).join(" ");
  return split(two).length <= 35 ? two : (all.at(-1) ?? "");
}
/** Seconds before the limit at which the short ending takes over: time enough to say it, and at most half the video. */
export function wrapUpAt(limit: number, endingWords: number): number {
  return Math.min(Math.floor(limit / 2), Math.max(Math.min(30, Math.round(limit / 4)), readingTime(endingWords) + 3));
}

function same(a: string, b: string): boolean {
  if (a === b) return a !== "";
  // Listeners often miss an ending: "refund" for "refunds", "launch" for "launched".
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i] && i < a.length) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
const HEARD = 6;
const AHEAD = 45;
/**
 * Where the voice has got to, in words of the script. Looks a little way ahead of the mark, so skipped words and small
 * changes are fine, and needs several words to agree, so one common word cannot jump the script. Never goes back.
 */
export function follow(words: readonly string[], at: number, said: string): number {
  const heard = split(said).map(plain).filter(Boolean).slice(-HEARD);
  if (heard.length < 2) return at;
  let best = at;
  let most = 0;
  for (let end = at + 1; end <= Math.min(words.length, at + AHEAD); end++) {
    // The last word read must be one of the last two heard.
    let h = heard.length - 1;
    if (!same(words[end - 1]!, heard[h]!)) h--;
    if (!same(words[end - 1]!, heard[h]!)) continue;
    let agree = 1;
    let w = end - 2;
    for (h--; h >= 0 && w >= 0 && w >= end - HEARD - 2; h--) {
      const found = [w, w - 1, w - 2].find((x) => x >= 0 && same(words[x]!, heard[h]!));
      if (found === undefined) continue;
      agree++;
      w = found - 1;
    }
    const far = end - at;
    if (agree < (far <= 8 ? 2 : far <= 20 ? 3 : 4)) continue;
    const score = agree - far * 0.06;
    if (score > most) {
      most = score;
      best = end;
    }
  }
  return best;
}
