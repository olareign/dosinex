export type Arc = { value: number; colour: string };

/** Parts of a whole as a ring, the same one the admin's Income page uses. The words beside it say the same. */
export function Ring({
  arcs,
  total,
  className = "",
  children,
}: {
  arcs: Arc[];
  total: number;
  className?: string;
  children?: React.ReactNode;
}) {
  const parts = arcs.filter((a) => a.value > 0);
  const drawn = parts.map((a, n) => {
    const from = parts.slice(0, n).reduce((sum, x) => sum + x.value, 0);
    return { colour: a.colour, at: (from / total) * 100, size: Math.min(100, (a.value / total) * 100) };
  });
  return (
    <span className={`ring ${className}`}>
      <svg viewBox="0 0 42 42" aria-hidden>
        <circle cx="21" cy="21" r="17" />
        {drawn.map((d) => (
          <circle
            key={d.at}
            cx="21"
            cy="21"
            r="17"
            pathLength="100"
            style={{ stroke: d.colour }}
            strokeDasharray={d.size >= 100 ? undefined : `${Math.max(0.6, d.size - (drawn.length > 1 ? 1.2 : 0))} 100`}
            strokeDashoffset={-d.at}
          />
        ))}
      </svg>
      <span>{children}</span>
    </span>
  );
}
