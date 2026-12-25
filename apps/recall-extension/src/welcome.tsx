import "@fontsource-variable/schibsted-grotesk/wght.css";
import "./style.css";
import { Check, TriangleAlert } from "lucide-react";
import { createRoot } from "react-dom/client";
import { useShortcut } from "./hooks";
import { openShortcutPage, usualKeys } from "./shortcut";
import { Logo, ThemeButton } from "./ui";

/** Opens once, after installing: how to open the panel, and what to do when the usual keys were already taken. */
function Welcome() {
  const keys = useShortcut();
  const usual = usualKeys(navigator.userAgent);
  return (
    <main className="welcome">
      <div className="row">
        <Logo />
        <ThemeButton />
      </div>
      <h1>Recall is ready in your browser</h1>
      {keys === "" && (
        <section className="card stack" aria-labelledby="taken">
          <p className="note warnn" role="status">
            <TriangleAlert size={18} aria-hidden />
            <span id="taken">{usual} is already used by something else, so it does not open Recall.</span>
          </p>
          <ol className="steps">
            <li>Open the shortcuts page with the button below.</li>
            <li>Find Dosinex Recall, and select the pencil beside Activate the extension.</li>
            <li>Press the keys you want, such as {usual.replace("X", "R")}. Then come back here.</li>
          </ol>
          <button type="button" className="btn primary start" onClick={() => void openShortcutPage()}>
            Choose a shortcut
          </button>
        </section>
      )}
      {keys && (
        <p className="note okn" role="status">
          <Check size={18} aria-hidden /> Press {keys} on any page to open Recall beside it.
        </p>
      )}
      <section className="card stack" aria-labelledby="start">
        <h2 id="start">Before your first interview</h2>
        <ol className="steps">
          <li>Open Recall with {keys || "its button in the toolbar"}, and sign in. You approve it on a Recall page.</li>
          <li>
            To keep the button in sight, select the puzzle piece in the toolbar, then the pin beside Dosinex Recall.
          </li>
          <li>Check that your interview allows notes or AI help. Recall asks you once for each site.</li>
          <li>
            Sharing your screen? The panel is visible to others. Select Sharing my screen first, and the cues close.
          </li>
        </ol>
      </section>
      <p className="mut">
        Recall sees the address of a page only when you open it there. It hears that tab only after you start a live
        call, and stops when you end it. It cannot read pages.
      </p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Welcome />);
