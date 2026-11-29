/*
 * The one loader for every page (route loading.tsx files). A thin bar slides along the top of the content, and the
 * Dosinex mark assembles: four tiles fill one after another, like a page being put together. Only transform and
 * opacity animate, so it costs the browser almost nothing; it stays invisible for the first 180 ms, so a fast page
 * never flashes it; people who ask for reduced motion see a still mark and the words.
 */
export function PageLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="pl" role="status" aria-live="polite" aria-busy="true">
      <span className="pl-bar" aria-hidden="true">
        <i />
      </span>
      <span className="pl-mark" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="pl-text">{label}…</span>
    </div>
  );
}
