import type { CSSProperties } from "react";

/** What is on its way, so the placeholder has the same shape as the page that replaces it. */
export type SkeletonKind = "overview" | "list" | "feed" | "cards" | "form" | "detail";

const Bar = ({ kind }: { kind?: string }) => <span className={kind ? `sk sk--${kind}` : "sk"} />;
const times = (n: number) => Array.from({ length: n }, (_, i) => i);

const Head = () => (
  <div className="sk-head">
    <Bar kind="title" />
    <Bar kind="text" />
  </div>
);

const Tools = () => (
  <div className="sk-tools">
    <Bar kind="control" />
    <Bar kind="control" />
    <Bar kind="control" />
  </div>
);

const Rows = ({ n, round }: { n: number; round?: boolean }) => (
  <div className="sk-card sk-card--rows">
    {times(n).map((i) => (
      <div key={i} className={round ? "sk-row sk-row--round" : "sk-row"}>
        {round && <Bar kind="round" />}
        <div className="sk-lines">
          <Bar kind={i % 2 ? "mid" : undefined} />
          <Bar kind="short" />
        </div>
        <Bar kind="chip" />
      </div>
    ))}
  </div>
);

const grid = (n: number) => ({ "--n": n }) as CSSProperties;

const Figures = () => (
  <div className="sk-grid sk-grid--figures" style={grid(4)}>
    {times(4).map((i) => (
      <div key={i} className="sk-card">
        <Bar kind="short" />
        <Bar kind="big" />
      </div>
    ))}
  </div>
);

const Cards = ({ n, across, picture }: { n: number; across: number; picture?: boolean }) => (
  <div className="sk-grid" style={grid(across)}>
    {times(n).map((i) => (
      <div key={i} className="sk-card">
        {picture && <Bar kind="tall" />}
        <Bar kind="big" />
        <Bar />
        <Bar kind="mid" />
        {!picture && <Bar kind="short" />}
      </div>
    ))}
  </div>
);

const Form = () => (
  <>
    {times(2).map((i) => (
      <div key={i} className="sk-card sk-form">
        <Bar kind="big" />
        {times(3).map((f) => (
          <div key={f} className="sk-lines">
            <Bar kind="short" />
            <Bar kind="control" />
          </div>
        ))}
      </div>
    ))}
  </>
);

const BODY: Record<SkeletonKind, () => React.ReactNode> = {
  overview: () => (
    <>
      <Figures />
      <div className="sk-grid" style={grid(2)}>
        <Rows n={4} round />
        <Rows n={4} round />
      </div>
    </>
  ),
  list: () => (
    <>
      <Tools />
      <Rows n={7} />
    </>
  ),
  feed: () => <Rows n={7} round />,
  cards: () => <Cards n={6} across={3} picture />,
  form: Form,
  detail: () => <Cards n={4} across={2} />,
};

/**
 * Shimmer placeholders shown while a page's data loads (route loading.tsx files). Screen readers hear one word; the
 * shapes are decoration. Styles, light and dark, are in styles/motion.css.
 */
export function PageSkeleton({ kind }: { kind: SkeletonKind }) {
  const Body = BODY[kind];
  return (
    <div className="sk-page" role="status" aria-busy="true">
      <span className="sp-visually-hidden">Loading…</span>
      <Head />
      <Body />
    </div>
  );
}
