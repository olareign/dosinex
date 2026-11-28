import { initials } from "@/content/derive";

const TONES = ["a1", "a2", "a3", "a4", "a5", "a6"] as const;

/** A round initials badge. The colour comes from the name, so the same person looks the same everywhere. */
export function Avatar({
  name,
  size = 34,
  tone,
  glyph,
}: {
  name: string;
  size?: number;
  tone?: string;
  glyph?: string;
}) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      className={`rc-av rc-av--${TONES[h % TONES.length]}${tone ? ` rc-av--${tone}` : ""}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden="true"
    >
      {glyph ?? initials(name)}
    </span>
  );
}
