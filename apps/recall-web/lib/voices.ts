import { type CallLine, mayBeQuestion, type Speaker } from "@dosinex/recall";

/*
 * Who said what, when one microphone hears both sides. The listening service tells voices apart but does not know whose
 * they are, so that is worked out here: from the voice check before the call, from what the person corrects, and
 * otherwise from who asks the questions.
 */

/** One stretch of speech. `voice`: a label such as "ab12:speaker_0", null when the service could not tell. */
export type HeardLine = CallLine & { id: number; at: number; voice?: string | null };
/** `mine`: the person's own voice in each connection, since labels start afresh every time. "" means none so far. */
export type Sides = { mine: Record<string, string>; merged: Record<string, string> };
export const NO_SIDES: Sides = { mine: {}, merged: {} };

export type Word = { text?: string; speaker_id?: string | null };
export type Run = { voice: string | null; text: string };
/** Words as one run for each voice, in order. A word nobody could place goes with the words before it. */
export function runsOf(words: Word[], session: string): Run[] {
  const spaced = words.some((w) => /\s/.test(w.text ?? ""));
  const runs: Run[] = [];
  for (const w of words) {
    if (!w.text) continue;
    const voice = w.speaker_id ? `${session}:${w.speaker_id}` : null;
    const last = runs.at(-1);
    if (last && (voice === null || last.voice === voice || last.voice === null)) {
      last.text += (spaced ? "" : " ") + w.text;
      last.voice ??= voice;
    } else runs.push({ voice, text: w.text });
  }
  return runs.map((r) => ({ ...r, text: r.text.replace(/\s+/g, " ").trim() })).filter((r) => r.text);
}

const sessionOf = (voice: string) => voice.slice(0, voice.indexOf(":"));
/** The voice a label stands for now. The service sometimes finds that two labels were one person all along. */
export function nowCalled(voice: string, merged: Sides["merged"]): string {
  const seen = new Set<string>();
  while (merged[voice] && !seen.has(voice)) {
    seen.add(voice);
    voice = merged[voice];
  }
  return voice;
}

type Voice = { voice: string; asks: number; words: number };
function voicesIn(lines: HeardLine[], session: string, merged: Sides["merged"]): Voice[] {
  const all = new Map<string, Voice>();
  for (const l of lines) {
    if (!l.voice || sessionOf(l.voice) !== session) continue;
    const voice = nowCalled(l.voice, merged);
    const v = all.get(voice) ?? { voice, asks: 0, words: 0 };
    v.words += l.text.split(/\s+/).length;
    if (mayBeQuestion(l.text)) v.asks++;
    all.set(voice, v);
  }
  return [...all.values()];
}
const talksMost = (all: Voice[]) => all.reduce((a, b) => (b.words > a.words ? b : a)).voice;
/** Until told otherwise: whoever asks the most is the other side, and of the rest, whoever talks the most is the person. */
function guess(all: Voice[]): string {
  if (all.length < 2) return "";
  const other = all.reduce((a, b) => (b.asks > a.asks ? b : a));
  return talksMost(all.filter((v) => v !== other));
}

/** Every line with its side. "room" is left only where nobody can tell. */
export function sided<L extends HeardLine>(lines: L[], sides: Sides): L[] {
  const mine = new Map<string, string>();
  return lines.map((l) => {
    if (l.who !== "room" || !l.voice) return l;
    const session = sessionOf(l.voice);
    if (!mine.has(session)) mine.set(session, sides.mine[session] ?? guess(voicesIn(lines, session, sides.merged)));
    const me = mine.get(session)!;
    const who: Speaker = me && nowCalled(l.voice, sides.merged) === nowCalled(me, sides.merged) ? "me" : "them";
    return { ...l, who };
  });
}
/** Puts the person on the other side of the talk in the connection that is open now. */
export function swapped(lines: HeardLine[], sides: Sides): Sides {
  const latest = lines.findLast((l) => l.voice)?.voice;
  if (!latest) return sides;
  const session = sessionOf(latest);
  const all = voicesIn(lines, session, sides.merged);
  const was = nowCalled(sides.mine[session] ?? guess(all), sides.merged);
  const others = all.filter((v) => v.voice !== was);
  return { ...sides, mine: { ...sides.mine, [session]: others.length ? talksMost(others) : "" } };
}
