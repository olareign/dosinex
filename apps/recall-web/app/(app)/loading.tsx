export default function Loading() {
  return (
    <div className="stack wide" role="status" aria-label="Loading">
      <div className="sk" />
      <div className="two">
        <div className="sk" style={{ minHeight: 320 }} />
        <div className="sk" style={{ minHeight: 320 }} />
      </div>
    </div>
  );
}
