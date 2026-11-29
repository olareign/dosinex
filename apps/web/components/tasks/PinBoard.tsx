"use client";

import { MapPin, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Pin } from "@/content/design-scene";

/*
 * Numbered pins on a picture (canvas B4). The person critiquing a screen taps where the problem is and writes a
 * note; reviewers use the same board to pin their comments on a design. Positions are fractions of the picture, so
 * pins stay put at any size.
 */

export function PinBoard({
  children,
  pins,
  onAdd,
  onRemove,
  onEdit,
  tone = "person",
  label,
}: {
  /** The picture: an <img> or a design screen. */
  children: React.ReactNode;
  pins: (Pin & { by?: string })[];
  onAdd?: (x: number, y: number, note: string) => void | Promise<void>;
  onRemove?: (index: number) => void;
  onEdit?: (index: number, note: string) => void;
  tone?: "person" | "reviewer";
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; note: string } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState("");

  const place = (e: React.MouseEvent) => {
    if (!onAdd || !box.current) return;
    if ((e.target as HTMLElement).closest(".pb-pin, .pb-note")) return;
    const r = box.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    setDraft({ x, y, note: "" });
    setOpen(null);
    setError("");
  };
  const save = async () => {
    if (!draft || !onAdd) return;
    if (!draft.note.trim()) return setError("Write a note for this pin");
    await onAdd(draft.x, draft.y, draft.note.trim());
    setDraft(null);
  };

  return (
    <div className={`pb pb--${tone}`}>
      <div ref={box} className={`pb-box${onAdd ? " pb-box--add" : ""}`} onClick={place} role="group" aria-label={label}>
        {children}
        {pins.map((p, i) => (
          <button
            key={i}
            type="button"
            className="pb-pin"
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
            aria-label={`Pin ${i + 1}: ${p.note}`}
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)}
          >
            {i + 1}
          </button>
        ))}
        {open !== null && pins[open] && (
          <div className="pb-note" style={{ left: `${pins[open]!.x * 100}%`, top: `${pins[open]!.y * 100}%` }}>
            {onEdit ? (
              <textarea
                defaultValue={pins[open]!.note}
                maxLength={500}
                rows={3}
                aria-label={`Note for pin ${open + 1}`}
                placeholder="What is the problem here?"
                onBlur={(e) => e.target.value.trim() && onEdit(open, e.target.value.trim())}
              />
            ) : (
              <p>{pins[open]!.note}</p>
            )}
            {pins[open]!.by && <small>{pins[open]!.by}</small>}
            {onRemove && (
              <button type="button" className="tk-fine ds-danger" onClick={() => (onRemove(open), setOpen(null))}>
                <Trash2 size={13} aria-hidden="true" /> Remove pin
              </button>
            )}
          </div>
        )}
        {draft && (
          <>
            <span className="pb-pin pb-pin--draft" style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }}>
              {pins.length + 1}
            </span>
            <div
              className="pb-note"
              style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }}
              onClick={(e) => e.stopPropagation()}
            >
              <textarea
                autoFocus
                rows={3}
                maxLength={500}
                value={draft.note}
                placeholder={
                  tone === "reviewer"
                    ? "Your comment for the other reviewers"
                    : "What is the problem here, and how would you fix it?"
                }
                aria-label="Note for the new pin"
                onChange={(e) => {
                  setDraft({ ...draft, note: e.target.value });
                  if (e.target.value.trim()) setError("");
                }}
              />
              {error && <span className="tk-err tk-fine">{error}</span>}
              <div className="ds-actions">
                <button type="button" className="sp-btn sp-btn--ghost" onClick={() => setDraft(null)}>
                  Cancel
                </button>
                <button type="button" className="sp-btn sp-btn--primary" onClick={save}>
                  <MapPin size={14} aria-hidden="true" /> Pin it
                </button>
              </div>
            </div>
          </>
        )}
      </div>
      {pins.length > 0 && (
        <ol className="pb-list">
          {pins.map((p, i) => (
            <li key={i}>
              <button type="button" onClick={() => setOpen(i)}>
                <b>{i + 1}</b> {p.note}
                {p.by && <small> · {p.by}</small>}
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
