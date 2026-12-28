import { sayLines, sayParts } from "@dosinex/recall";
import type { ReactNode } from "react";

/** What to say: bullets to glance at, then the whole answer, with the key words standing out. */
export function Said({ say, words = (text) => text }: { say: string; words?: (text: string) => ReactNode }) {
  const lines = sayLines(say);
  const line = (text: string) =>
    sayParts(text).map(({ text: t, key }, i) => (key ? <b key={i}>{words(t)}</b> : <span key={i}>{words(t)}</span>));
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const at = i;
    if (!lines[i]!.bullet) {
      out.push(<p key={at}>{line(lines[i]!.text)}</p>);
      continue;
    }
    while (lines[i + 1]?.bullet) i++;
    out.push(
      <ul key={at} className="bullets">
        {lines.slice(at, i + 1).map((l, n) => (
          <li key={n}>{line(l.text)}</li>
        ))}
      </ul>,
    );
  }
  return out;
}
