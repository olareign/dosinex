"use client";

export function Trouble({ reset, home }: { reset: () => void; home: string }) {
  return (
    <div className="card stack" style={{ maxWidth: 520, margin: "8vh auto" }}>
      <h1>Recall could not load this page</h1>
      <p className="mut">Nothing you saved is lost. Check your connection, then try again.</p>
      <div className="btns">
        <button type="button" className="btn primary" onClick={reset}>
          Try again
        </button>
        {/* A full load, in case the page itself is what broke. */}
        <a className="btn" href={home}>
          Go to the start
        </a>
      </div>
    </div>
  );
}
