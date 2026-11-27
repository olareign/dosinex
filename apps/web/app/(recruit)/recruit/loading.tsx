/** Shown while a recruit page loads: the shape of the page, so nothing jumps. */
export default function RecruitLoading() {
  return (
    <main className="rc-page" aria-busy="true" aria-label="Loading">
      <div className="rc-skel rc-skel--title" />
      <div className="rc-skel rc-skel--box" />
      <div className="rc-skel rc-skel--card" />
      <div className="rc-skel rc-skel--card" />
    </main>
  );
}
