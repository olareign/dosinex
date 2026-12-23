import Link from "next/link";

export default function MissingPage() {
  return (
    <div className="card stack" style={{ maxWidth: 520, margin: "8vh auto" }}>
      <h1>That is not here</h1>
      <p className="mut">It may have been deleted, or the address may be wrong.</p>
      <div className="btns">
        <Link className="btn primary" href="/">
          Go to the start
        </Link>
      </div>
    </div>
  );
}
