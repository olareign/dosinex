/** Splits an answer so its strongest phrases can be highlighted. Every character is kept, in order. */
export function highlight(text: string, phrases: string[]): { text: string; strong: boolean }[] {
  const clean = text.replace(/\s+/g, " ").trim();
  const spans = phrases
    .filter(Boolean)
    .map((p) => [clean.indexOf(p), clean.indexOf(p) + p.length] as const)
    .filter(([a]) => a >= 0)
    .sort((a, b) => a[0] - b[0]);
  const out: { text: string; strong: boolean }[] = [];
  let at = 0;
  for (const [from, to] of spans) {
    if (from < at) continue;
    if (from > at) out.push({ text: clean.slice(at, from), strong: false });
    out.push({ text: clean.slice(from, to), strong: true });
    at = to;
  }
  if (at < clean.length) out.push({ text: clean.slice(at), strong: false });
  return out;
}
export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
