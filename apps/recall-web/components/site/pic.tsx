/** A small drawing or logo from our own address. They are already the right size, so nothing is gained by resizing them. */
export function Pic(p: { src: string; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG files, which the image service leaves alone
  return <img {...p} alt={p.alt} loading="lazy" decoding="async" draggable={false} />;
}
export const Ico = ({ name, size = "" }: { name: string; size?: string }) => (
  <Pic className={`co ${size}`} src={`/site/ico/${name}.svg`} alt="" />
);
/** The joined logo, in the version that reads on the current background. */
export const Mark = () => (
  <>
    <Pic className="ll" src="/brand/recall.svg" alt="" />
    <Pic className="dl" src="/brand/recall-dark.svg" alt="" />
  </>
);
