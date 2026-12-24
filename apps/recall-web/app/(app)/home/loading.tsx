export default function Loading() {
  return (
    <div className="stage-page" role="status" aria-label="Loading">
      <div className="sk skstage" />
      <div className="sk" style={{ minHeight: 118 }} />
      <div className="cols">
        <div className="sk" style={{ minHeight: 340 }} />
        <div className="sk" style={{ minHeight: 340 }} />
      </div>
    </div>
  );
}
