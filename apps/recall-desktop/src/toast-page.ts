import type { Toast } from "./rules";
import type { ToastBridge } from "./toast-bridge";

/*
 * The corner alert: time left on the pass, or how the connection stands. A window of its own that is always kept out
 * of a shared screen, and shown only while the "AI notes on" tag is up. It is dragged by its grip, and the app keeps
 * where it was put. It follows the card's light or dark look.
 */
(() => {
  const { on, press, wide } = (window as unknown as { recallToast: ToastBridge }).recallToast;
  const TONES = {
    light: {
      warn: { soft: "#ffe7b8", ink: "#8a4a00", edge: "#e0a43c" },
      bad: { soft: "#fdd9d4", ink: "#c0241b", edge: "#e8877d" },
      ok: { soft: "#e3f6ea", ink: "#157a45", edge: "#9fd8b5" },
      bg: "#fff",
      act: "#111118",
      onact: "#fff",
      faint: "#6b6d7e",
      glow: "0 10px 28px rgb(20 20 40 / 18%)",
    },
    dark: {
      warn: { soft: "#54390f", ink: "#ffc76b", edge: "#9a6f22" },
      bad: { soft: "#632520", ink: "#ffa39a", edge: "#b8524a" },
      ok: { soft: "#173a27", ink: "#6ad8a2", edge: "#2f6e4c" },
      bg: "#26272d",
      act: "#f1f1f4",
      onact: "#1e1f24",
      faint: "#a8a9b6",
      glow: "0 0 0 1px rgb(156 133 255 / 14%), 0 0 20px rgb(124 92 255 / 12%), 0 10px 28px rgb(0 0 0 / 30%)",
    },
  };
  const ICONS = {
    clock: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2",
    alert: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8v5M12 16.5h.01",
    spin: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
    ok: "M20 6 9 17l-5-5",
    again: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
    grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  };
  const svg = (d: string, size: number, weight = 1.8) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    s.style.cssText = `width:${size}px;height:${size}px;fill:none;stroke:currentColor;stroke-width:${weight};stroke-linecap:round;stroke-linejoin:round;display:block`;
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    s.append(p);
    return s;
  };
  // The card keeps the person's choice under the same name, on the same computer.
  const dark = () => {
    const t = localStorage.getItem("recall-card-theme");
    return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  };
  const box = document.createElement("div");
  box.style.cssText =
    "display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 6px 0 4px;border-radius:13px;white-space:nowrap;font-variant-numeric:tabular-nums";
  document.body.append(box);
  new ResizeObserver(() => wide(Math.ceil(box.offsetWidth) + 12)).observe(box);

  let now: Toast | null = null;
  const draw = () => {
    if (!now) return box.replaceChildren();
    const look = dark() ? TONES.dark : TONES.light;
    const tone = look[now.tone];
    box.setAttribute("role", now.tone === "bad" ? "alert" : "status");
    box.style.background = look.bg;
    box.style.border = `1px solid ${tone.edge}`;
    box.style.borderLeft = `4px solid ${tone.ink}`;
    box.style.boxShadow = look.glow;
    const grip = document.createElement("span");
    grip.title = "Drag to move";
    grip.style.cssText = `display:flex;align-items:center;justify-content:center;width:18px;height:32px;color:${look.faint};cursor:grab;app-region:drag`;
    grip.append(svg(ICONS.grip, 14, 3));
    const mark = document.createElement("span");
    mark.style.cssText = `display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:${tone.soft};color:${tone.ink}`;
    mark.append(svg(ICONS[now.mark], 14));
    const words = document.createElement("span");
    words.textContent = now.text;
    words.style.cssText = `padding-right:4px;color:${tone.ink}`;
    const parts: HTMLElement[] = [grip, mark, words];
    if (now.act) {
      const b = document.createElement("button");
      b.type = "button";
      const act = now.act;
      b.style.cssText = `all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;height:32px;border-radius:9px;background:${look.act};color:${look.onact};font-size:12.5px;font-weight:600;${act === "buy" ? "padding:0 10px" : "width:32px"}`;
      if (act === "buy") b.textContent = "Buy more pass";
      else {
        b.setAttribute("aria-label", "Reconnect");
        b.title = "Reconnect";
        b.append(svg(ICONS.again, 16));
      }
      b.addEventListener("click", (e) => e.isTrusted && press(act));
      parts.push(b);
    }
    box.replaceChildren(...parts);
  };
  on((t) => {
    now = t;
    draw();
  });
  addEventListener("storage", draw);
})();
