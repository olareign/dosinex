import Link from "next/link";

export default function AdminNotFound() {
  return (
    <section className="ad-card ad-oops">
      <h1>Not found</h1>
      <p>This page doesn’t exist, or your role doesn’t include it. Ask an Owner if you need it.</p>
      <div className="ad-inline">
        <Link href="/admin" className="sp-btn sp-btn--primary">
          Back to overview
        </Link>
      </div>
    </section>
  );
}
