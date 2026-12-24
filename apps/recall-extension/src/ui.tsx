import { LoaderCircle, Moon, Sun } from "lucide-react";
import { useState } from "react";

export const RECALL = __RECALL_URL__;
export const Spinner = () => <LoaderCircle size={18} className="spin" aria-hidden />;

export const Logo = () => (
  <span className="logo" role="img" aria-label="Dosinex Recall">
    <img src="recall.svg" alt="" className="onlight" />
    <img src="recall-dark.svg" alt="" className="ondark" />
  </span>
);

export function ThemeButton() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark");
  return (
    <button
      type="button"
      className="btn icon"
      aria-label={dark ? "Use light colours" : "Use dark colours"}
      onClick={() => {
        const next = dark ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        setDark(!dark);
        try {
          localStorage.setItem("recall-theme", next);
        } catch {
          // Storage refused: the choice lasts until the panel closes.
        }
      }}
    >
      {dark ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}
    </button>
  );
}
