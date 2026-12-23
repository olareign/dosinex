import Link from "next/link";

/** Older and newer pages of a list. `query` is everything else already chosen, so filters survive. */
export function Pager({
  path,
  query,
  page,
  totalPages,
  total,
}: {
  path: string;
  query: Record<string, string | undefined>;
  page: number;
  totalPages: number;
  total: number;
}) {
  if (totalPages <= 1) return null;
  const to = (n: number) =>
    `${path}?${new URLSearchParams([...Object.entries(query).filter((e): e is [string, string] => !!e[1]), ["page", String(n)]])}`;
  return (
    <nav className="row" aria-label="Pages">
      {page > 1 ? (
        <Link className="btn" href={to(page - 1)}>
          Back
        </Link>
      ) : (
        <span />
      )}
      <span className="mut small">
        Page {page} of {totalPages}, {total} in all
      </span>
      {page < totalPages ? (
        <Link className="btn" href={to(page + 1)}>
          Next
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
