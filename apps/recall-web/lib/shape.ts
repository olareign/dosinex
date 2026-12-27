/* The script card on the recording screen, dragged to any size by its corner. The size is kept on this device. */

export type Shape = { w: number; h: number };
export const KEPT = "recall-script-size";

export const within = ({ w, h }: Shape): Shape => ({
  w: Math.round(Math.min(2400, Math.max(260, w))),
  h: Math.round(Math.min(2000, Math.max(130, h))),
});
/** What was kept, or null when it is missing or damaged. */
export function readShape(kept: string | null): Shape | null {
  try {
    const s = JSON.parse(kept ?? "null") as Partial<Shape> | null;
    return s && Number.isFinite(s.w) && Number.isFinite(s.h) ? within(s as Shape) : null;
  } catch {
    return null;
  }
}
