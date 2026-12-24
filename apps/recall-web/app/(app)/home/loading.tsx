export default function Loading() {
  return (
    <div className="dash" role="status" aria-label="Loading">
      <div className="hello sk" style={{ minHeight: 62 }} />
      <div className="left">
        <div className="pair">
          <div className="sk" style={{ minHeight: 336 }} />
          <div className="sk" style={{ minHeight: 336 }} />
        </div>
        <div className="d-trend sk" />
      </div>
      <div className="right">
        <div className="sk" style={{ minHeight: 196 }} />
        <div className="sk" style={{ minHeight: 230 }} />
        <div className="sk" style={{ minHeight: 300 }} />
        <div className="sk" style={{ minHeight: 330 }} />
      </div>
    </div>
  );
}
