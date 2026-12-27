/** Placeholders in the shape of what is coming. One soft light sweeps across all of them together (`.sk`). */
const SHAPES = {
  home: [["line"], ["stage"], ["third", "third", "third"], ["wide", "side"]],
  pass: [["line"], ["ticket"], ["tall", "tall", "tall"], ["block"]],
  form: [["line"], ["bigwide", "bigside"], ["block"]],
  cards: [["line"], ["half", "half"], ["half", "half"]],
  list: [["line"], ["filter"], ["row"], ["row"], ["row"], ["row"]],
  detail: [["line"], ["block"], ["block"]],
} as const;

export function Skeleton({ kind }: { kind: keyof typeof SHAPES }) {
  return (
    <div className="skel" role="status" aria-label="Loading">
      {SHAPES[kind].map((row, i) => (
        <div key={i} className="skrow">
          {row.map((shape, n) => (
            <i key={n} className={`sk sk-${shape}`} />
          ))}
        </div>
      ))}
    </div>
  );
}
