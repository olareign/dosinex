import "./app-frame.css";

/** The desktop app's frame: the page alone, in the middle, with nothing to wander off to. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="appframe" id="main">
      {children}
    </main>
  );
}
