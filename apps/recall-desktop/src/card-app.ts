import type { Call, CallSummary, SavedCv, Speed } from "@dosinex/recall";
import type { CardView, WorkspaceRequest, WorkspaceReply } from "@dosinex/recall/extension";
import type { FromCard, Others, ToCard } from "../../recall-extension/src/live";
import type { CardPlace } from "../../recall-extension/src/store";
import type { CardBridge } from "./overlay";

/*
 * The desktop app's cue card, in a window of its own. It speaks the same messages as the extension's card, and is drawn
 * for the app alone: light or dark, an ask bar at the foot, and the settings for this call in one row. Time left and the
 * connection show in the corner alert where available. It shows what
 * Recall answered and never what was said.
 */
(() => {
  const { send: post, tall, on } = (window as unknown as { recallCardApp: CardBridge }).recallCardApp;
  const send = (m: FromCard) => post(m);

  const LIGHT =
    "--bg:255 255 255;--ink:#111118;--onink:#fff;--sub:#45475a;--faint:#6b6d7e;--line:#dedee6;--line2:#ececf1;--soft:#f1f1f5;--field:#f7f7f9;--code:#f5f5f8;--muted:#2f3142;--strong:#000;--say:#2b2c3b;--ok:#157a45;--bad:#c0241b;--badline:#eba59d;--warn:#8a4a00;--accent:#5a31f4;--glow:0 18px 48px rgb(20 20 40 / 18%)";
  const DARK =
    "--bg:38 39 45;--ink:#f1f1f4;--onink:#1e1f24;--sub:#cfd0da;--faint:#a8a9b6;--line:#44454e;--line2:#3a3b43;--soft:#34353d;--field:#2e2f36;--code:#2e2f36;--muted:#e0e1e8;--strong:#fff;--say:#e6e6ec;--ok:#6ad8a2;--bad:#ff9b92;--badline:#8a443e;--warn:#ffc76b;--accent:#9c85ff;--glow:0 0 0 1px rgb(156 133 255 / 14%),0 0 24px rgb(124 92 255 / 12%),0 16px 40px rgb(0 0 0 / 30%),inset 0 1px 0 rgb(255 255 255 / 6%)";
  const CSS = `
*{box-sizing:border-box}
html,body{margin:0;background:transparent;overflow:hidden}
body{padding:12px;font:400 14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
.c{--a:1;position:relative;display:flex;flex-direction:column;max-height:620px;border-radius:18px;background:rgb(var(--bg) / var(--a));
 border:1px solid var(--line);box-shadow:var(--glow);color:var(--ink);overflow:hidden}
.c.sized{height:calc(100vh - 24px);max-height:none}.c.sized.small{height:auto}
button{all:unset;box-sizing:border-box;cursor:pointer;border-radius:9px;text-align:center}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
button:disabled{opacity:.4;cursor:default}
svg{display:block;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.ib{display:flex;align-items:center;justify-content:center;width:32px;height:32px;color:var(--muted)}.ib:hover:not(:disabled){background:var(--soft)}
.ib[aria-pressed=true]{background:var(--soft);color:var(--ink)}
.bar{display:flex;align-items:center;gap:4px;padding:8px 12px;border-bottom:1px solid var(--line2);-webkit-app-region:drag;user-select:none}
.bar button:not(.grip),.bar .pg{app-region:no-drag}
.grip{display:flex;align-items:center;gap:6px;min-height:32px;padding:0 4px;margin-left:-4px;cursor:grab;text-align:left}
.wave{display:flex;align-items:center;gap:2px;height:18px;color:var(--ok)}
.wave i{width:2px;height:9px;border-radius:2px;background:currentColor;animation:wave .8s ease-in-out infinite alternate}
.wave i:nth-child(2n){height:15px;animation-delay:-.4s}.wave i:nth-child(3n){height:12px;animation-delay:-.2s}
@keyframes wave{to{transform:scaleY(.4)}}
.paused .wave,.trouble .wave{display:none}
@media(prefers-reduced-motion:reduce){.wave i{animation:none}}
.dot{width:8px;height:8px;border-radius:50%;background:var(--ok);flex:none}
.st{font-size:13px;font-weight:600;color:var(--ok);white-space:nowrap}
.clk{font-size:13px;color:var(--sub);font-variant-numeric:tabular-nums;margin-left:4px}
.c.paused .dot{background:var(--faint)}.c.paused .st{color:var(--sub)}
.c.trouble .dot{background:var(--warn)}.c.trouble .st{color:var(--warn)}
.pg{display:flex;align-items:center;gap:0;margin-left:4px;font-size:12px;color:var(--sub);font-variant-numeric:tabular-nums}
.pg .ib{width:26px;height:26px}
.gap{flex:1}
.end{height:32px;padding:0 12px;border:1px solid var(--badline);color:var(--bad);font-size:13px;font-weight:600;margin-left:2px}
.end:hover{background:var(--bad);border-color:var(--bad);color:#fff}
.b{padding:14px 18px 6px;overflow:auto;flex:1;overflow-wrap:anywhere;overscroll-behavior:contain;min-height:48px}
p{margin:0 0 10px}
.q{font-size:13px;color:var(--sub)}
.n{font-size:13px;font-weight:600;color:var(--warn)}
.say{font-size:17px;line-height:1.5;color:var(--say)}.say b{color:var(--strong);font-weight:650}
ul{margin:0 0 10px;padding:0 0 0 20px}li,li.say{font-size:15px;line-height:1.5;margin-bottom:4px;color:var(--say)}li b{color:var(--strong)}
pre{margin:0 0 8px;padding:10px 12px;border-radius:10px;background:var(--code);border:1px solid var(--line2);font:12.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--ink);overflow:auto;white-space:pre}
.m{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--sub)}.m.own{color:var(--ok)}.m svg{width:14px;height:14px}
.l{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}
.chip{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border:1px solid var(--line);font-size:13px;font-weight:500;color:var(--ink);white-space:nowrap}
.chip:hover:not(:disabled){background:var(--soft)}.l .chip{height:28px}
.chip[aria-pressed=true]{background:var(--ink);color:var(--onink);border-color:var(--ink)}
.re{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 14px;margin:0 0 10px;background:var(--ink);color:var(--onink);font-size:13px;font-weight:600}
.wait{display:block;height:14px;margin:4px 0 10px;border-radius:6px;background:linear-gradient(100deg,var(--soft) 40%,var(--line) 50%,var(--soft) 60%) 0 0/300% 100%;animation:s 1.5s linear infinite}
.wait:nth-of-type(2){width:90%}.wait:nth-of-type(3){width:58%}@keyframes s{from{background-position:120% 0}to{background-position:-30% 0}}
.empty{display:flex;align-items:center;gap:10px;padding:10px 0 14px;color:var(--sub);font-size:14px}
.pulse{width:10px;height:10px;border-radius:50%;background:var(--ok);animation:p 2s ease-in-out infinite;flex:none}
@keyframes p{0%,100%{opacity:.35}50%{opacity:1}}
.ask{padding:8px 10px 4px}
.ask form{display:flex;align-items:center;gap:2px;height:44px;padding:0 4px;border:1px solid var(--line);border-radius:12px;background:var(--field)}
.ask input{all:unset;flex:1;min-width:0;height:40px;padding:0 4px;font-size:13.5px;color:var(--ink)}
.ask input::placeholder{color:var(--faint)}
.help{display:flex;align-items:center;gap:6px;height:34px;padding:0 4px 0 10px;color:var(--accent);font-size:13px;font-weight:600;white-space:nowrap}
.help:hover{background:var(--soft)}
.help i{display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;background:var(--accent);color:var(--onink)}
.help i svg{width:14px;height:14px;stroke-width:2.4}
.row{display:flex;align-items:center;gap:6px;padding:6px 10px;background:var(--soft)}
.slide{display:flex;align-items:center;gap:12px;padding:4px 8px 8px;font-size:13px;color:var(--sub)}.slide input{flex:1;accent-color:var(--ink);margin:0}
.row .chip{padding:0 9px;gap:6px}.row .chip[aria-expanded=true]{background:var(--soft)}
.passmeter{display:block;width:48px;height:5px;border-radius:8px;background:var(--line);overflow:hidden}.passmeter i{display:block;height:100%;background:var(--ok)}
.editform{display:grid;gap:10px;padding:8px}.editlabel{display:grid;gap:4px;font-size:13px;color:var(--sub)}.editlabel input,.editlabel select,.editlabel textarea{font:inherit;color:var(--ink);background:var(--field);border:1px solid var(--line);border-radius:8px;padding:8px;min-width:0}.editlabel textarea{min-height:70px;resize:vertical}.historygrid{display:grid;grid-template-columns:1fr 2fr;gap:12px}.historylist{display:grid;align-content:start;gap:4px}.historybody{font-size:13px;overflow-wrap:anywhere}.historybody p{margin:6px 0}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:2px}.grid .opt{min-height:32px;padding:4px 8px;font-size:13px}
.chip.low{color:var(--warn);border-color:var(--warn)}.chip.out{color:var(--bad);border-color:var(--badline)}
.panel{max-height:400px;overflow:auto;flex:none;margin:0 10px 10px;padding:8px;border:1px solid var(--line);border-radius:14px;background:rgb(var(--bg))}
.lab{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--sub);padding:4px 8px}
.opt{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:40px;padding:6px 8px;text-align:left;font-size:14px;color:var(--ink)}
.opt:hover{background:var(--soft)}.opt[aria-selected=true]{background:var(--soft)}.opt small{display:block;font-size:12px;color:var(--sub)}.opt .tick{color:var(--ok);font-weight:700}
.own{display:flex;gap:6px;padding:8px 4px 2px;margin-top:6px;border-top:1px solid var(--line2)}
.own input{all:unset;box-sizing:border-box;flex:1;min-width:0;height:36px;padding:0 10px;border:1px solid var(--line);border-radius:9px;background:var(--field);font-size:13px;color:var(--ink)}
.own input::placeholder{color:var(--faint)}.own button{height:36px;padding:0 12px;background:var(--ink);color:var(--onink);font-size:13px;font-weight:600}
.hint{margin:6px 8px 2px;font-size:12px;color:var(--sub)}
.keys{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;padding:4px 8px 6px;font-size:13px;align-items:center}
kbd{font:500 12px ui-monospace,monospace;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:2px 6px;color:var(--ink)}
.pass{padding:6px 8px;font-size:13px;color:var(--sub)}.pass b{display:block;font-size:14px;color:var(--ink);margin-bottom:6px}
.pass .go{display:inline-flex;height:32px;align-items:center;padding:0 12px;margin-top:10px;background:var(--ink);color:var(--onink);font-weight:600}
.a{padding:12px 18px 18px}.a h2{margin:0 0 6px;font-size:16px;font-weight:650}.a p{color:var(--sub);font-size:14px}
.a div{display:grid;grid-template-columns:1fr 1fr;gap:8px}.a button{height:40px;border:1px solid var(--line);font-weight:600}
.a .p{background:var(--ink);color:var(--onink);border-color:var(--ink)}.a .p.e{background:var(--bad);border-color:var(--bad);color:#fff}
.asking .b,.asking .ask,.asking .row,.asking .panel,.asking .pg,.asking .end{display:none}
.small .b,.small .ask,.small .row,.small .panel{display:none}.small .bar{border-bottom:0}
.z{position:absolute;right:0;bottom:0;width:18px;height:18px;border-radius:0;cursor:nwse-resize;touch-action:none}
.z::after{content:"";position:absolute;right:5px;bottom:5px;width:8px;height:8px;border:solid var(--faint);border-width:0 2px 2px 0;border-radius:0 0 4px}
.small .z,.asking .z{display:none}
@media(prefers-reduced-motion:reduce){.wait,.pulse{animation:none}}
[hidden]{display:none!important}`;

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  /** Lines on a 24 by 24 grid, drawn piece by piece so the page needs no markup from outside. */
  const PICTURES = {
    shot: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
    pause: "M7 5h3v14H7zM14 5h3v14h-3z",
    play: "M7 4l13 8-13 8z",
    left: "m15 18-6-6 6-6",
    right: "m9 18 6-6-6-6",
    less: "M5 12h14",
    more: "M15 3h6v6M21 3l-7 7M3 21l7-7M9 21H3v-6",
    page: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8",
    up: "M12 19V5M5 12l7-7 7 7",
    sun: "M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1l-1.4 1.4M20.5 3.5l-1.4 1.4M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10",
    moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
    hidden:
      "M2 2l20 20M10.6 6.1A10 10 0 0 1 22 12a17 17 0 0 1-2.6 3.4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2",
    shown: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
    bolt: "M13 2 3 14h9l-1 8 10-12h-9z",
    case: "M20 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2",
    clock: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l3 2",
    keys: "M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2M7 14h10M7 10h.01M11 10h.01M15 10h.01",
    fade: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 3v18",
    again: "M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5",
    down: "m6 9 6 6 6-6",
  };
  type Picture = keyof typeof PICTURES;
  const picture = (what: Picture) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", PICTURES[what]);
    svg.append(line);
    return svg;
  };
  /** A button that is only a picture. Its name shows when it is pointed at, and is read out. */
  const named = (b: HTMLButtonElement, name: string, what: Picture) => {
    b.type = "button";
    b.title = name;
    b.setAttribute("aria-label", name);
    b.replaceChildren(picture(what));
    return b;
  };
  const icon = (name: string, what: Picture, job: () => void, cls = "ib") => {
    const b = named(make("button", cls), name, what);
    press(b, job);
    return b;
  };
  /** Presses made by scripts do not count. */
  const press = (n: HTMLElement, job: () => void) => n.addEventListener("click", (e) => e.isTrusted && job());

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  document.adoptedStyleSheets = [sheet];

  // ── Light or dark, kept on this computer ─────────────────────────────────
  const THEME = "recall-card-theme";
  const system = matchMedia("(prefers-color-scheme: dark)");
  const saved = () => {
    const t = localStorage.getItem(THEME);
    return t === "dark" || t === "light" ? t : null;
  };
  const dark = () => (saved() ?? (system.matches ? "dark" : "light")) === "dark";

  const card = make("section", "c");
  card.setAttribute("aria-label", "Recall");
  const paint = () => {
    card.style.cssText = `${dark() ? DARK : LIGHT};--a:${at.solid / 100}`;
    document.documentElement.style.colorScheme = dark() ? "dark" : "light";
    named(theme, dark() ? "Light mode" : "Dark mode", dark() ? "sun" : "moon");
  };
  system.addEventListener("change", () => saved() || paint());

  // ── The bar along the top ───────────────────────────────────────────────
  const bar = make("div", "bar");
  const dot = make("span", "dot");
  const state = make("span", "st", "Listening");
  const clock = make("span", "clk");
  const pages = make("div", "pg");
  const before = icon("Earlier answer", "left", () => turnTo(-1));
  const after = icon("Later answer", "right", () => turnTo(1));
  const place = make("span");
  pages.append(before, place, after);
  const theme = icon("Dark mode", "moon", () => {
    localStorage.setItem(THEME, dark() ? "light" : "dark");
    send({ theme: dark() });
    paint();
  });
  const eye = icon("Hidden from screen share. Show to others", "hidden", () =>
    eye.getAttribute("aria-pressed") === "true" ? send({ others: false }) : question("others"),
  );
  eye.hidden = true;
  const pause = icon("Pause (Alt P)", "pause", () => send({ card: "pause" }));
  const less = icon("Fold to the bar", "less", () => {
    const small = card.classList.toggle("small");
    named(less, small ? "Show the card" : "Fold to the bar", small ? "more" : "less");
    send({ small });
  });
  const end = make("button", "end", "End call");
  end.type = "button";
  end.title = "End call (Alt X)";
  press(end, () => question("end"));
  /** Dragged with the pointer, or sent to another corner with the arrow keys. */
  const grip = make("button", "grip");
  grip.type = "button";
  grip.title = "Drag to move, or use the arrow keys";
  const wave = make("span", "wave");
  wave.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 5; i++) wave.append(make("i"));
  grip.append(wave, dot, state, clock);
  grip.addEventListener("keydown", (e) => {
    const to = { ArrowLeft: { x: 0 }, ArrowRight: { x: 1 }, ArrowUp: { y: 0 }, ArrowDown: { y: 1 } }[e.key];
    if (!to || !e.isTrusted) return;
    e.preventDefault();
    at = { ...at, ...to };
    send({ place: at });
  });
  bar.append(grip, pages, make("span", "gap"));

  // ── The answer ──────────────────────────────────────────────────────────
  const body = make("div", "b");
  body.setAttribute("aria-live", "polite");
  body.tabIndex = 0;

  // ── Asking: the bar at the foot ─────────────────────────────────────────
  const ask = make("div", "ask");
  const form = make("form");
  const shot = icon("Take a screenshot (Alt S)", "shot", () => send({ card: "shot" }));
  const typed = make("input");
  typed.placeholder = "Ask a question, or press Alt T from any app";
  typed.setAttribute("aria-label", "Ask a question");
  typed.maxLength = 500;
  const help = make("button", "help");
  help.type = "submit";
  help.title = "Help me now (Alt A)";
  const arrow = make("i");
  arrow.append(picture("up"));
  help.append("Help me now", arrow);
  form.append(shot, typed, help);
  ask.append(form);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!(e as SubmitEvent).isTrusted) return;
    const text = typed.value.trim();
    // An empty bar asks for help with what was just said.
    if (text) send({ typed: text });
    else send({ card: "help" });
    typed.value = "";
  });
  typed.addEventListener("keydown", (e) => e.key === "Escape" && typed.blur());

  // ── This call's settings, in one row, with one panel open at a time ──────
  const row = make("div", "row");
  const panel = make("div", "panel");
  panel.hidden = true;
  type Open = "field" | "speed" | "fade" | "pass" | "keys" | "history" | null;
  let open: Open = null;
  const chip = (what: Exclude<Open, null>, pic: Picture, label: string) => {
    const b = make("button", "chip");
    b.type = "button";
    b.setAttribute("aria-expanded", "false");
    const words = make("span", "", label);
    b.append(picture(pic), words);
    press(b, () => unfold(open === what ? null : what));
    return { b, words };
  };
  const fieldChip = chip("field", "case", "Field of work");
  fieldChip.b.hidden = true;
  fieldChip.words.style.cssText = "max-width:104px;overflow:hidden;text-overflow:ellipsis";
  const speedChip = chip("speed", "bolt", "Fast");
  speedChip.b.hidden = true;
  const fadeChip = chip("fade", "fade", "100%");
  fadeChip.b.title = "Opacity";
  fadeChip.b.setAttribute("aria-label", "Opacity, 100%");
  /** Kept between panels, so a slide is never lost when another panel opens. */
  const solid = make("input");
  solid.type = "range";
  solid.min = "40";
  solid.max = "100";
  solid.setAttribute("aria-label", "Opacity");
  const solidNow = fadeChip.words;
  const passChip = chip("pass", "clock", "");
  const meter = make("span", "passmeter");
  meter.append(make("i"));
  passChip.b.append(meter);
  passChip.b.title = "Your pass";
  passChip.b.setAttribute("aria-label", "Your pass");
  passChip.b.hidden = true;
  const keysChip = chip("keys", "keys", "");
  keysChip.b.classList.replace("chip", "ib");
  keysChip.b.style.border = "1px solid var(--line)";
  keysChip.b.setAttribute("aria-label", "Shortcuts");
  keysChip.b.title = "Shortcuts";
  bar.append(passChip.b, less);
  const historyChip = chip("history", "page", "");
  historyChip.b.classList.replace("chip", "ib");
  historyChip.b.title = "Past calls";
  historyChip.b.setAttribute("aria-label", "Past calls");
  row.append(
    fieldChip.b,
    speedChip.b,
    fadeChip.b,
    keysChip.b,
    historyChip.b,
    make("span", "gap"),
    theme,
    eye,
    pause,
    end,
  );

  const SPEEDS: { id: Speed; name: string; about: string }[] = [
    { id: "fast", name: "Fast", about: "Shortest wait. Good for quick, spoken questions." },
    { id: "balanced", name: "Balanced", about: "Thinks a little longer, for screenshots and code." },
    { id: "deep", name: "Deep", about: "The most careful answers, for hard technical rounds." },
  ];
  const KEYS: [string, string][] = [
    ["Alt X", "End the call"],
    ["Alt A", "Help me now"],
    ["Alt S", "Screenshot"],
    ["Alt T", "Type a question"],
    ["Alt P", "Pause or carry on"],
    ["Alt W", "Hide or show the card"],
    ["Alt V", "Show the card to others"],
  ];
  const unfold = (to: Open) => {
    open = to;
    for (const [k, c] of [
      ["field", fieldChip],
      ["speed", speedChip],
      ["fade", fadeChip],
      ["pass", passChip],
      ["keys", keysChip],
      ["history", historyChip],
    ] as const)
      c.b.setAttribute("aria-expanded", String(k === to));
    panel.hidden = !to;
    if (!to || !newest) return panel.replaceChildren();
    if (to === "field" || to === "history") {
      panelMessage("Loading…");
      request({ kind: to === "field" ? "details" : "history" });
      return;
    }
    if (to === "fade") {
      const line = make("label", "slide");
      line.append(make("span", "", "Opacity"), solid);
      panel.replaceChildren(make("div", "lab", "See-through"), line);
      solid.focus();
      return;
    }
    if (to === "speed") {
      const list = make("div");
      list.setAttribute("role", "listbox");
      list.setAttribute("aria-label", "Answer speed");
      list.append(
        make("div", "lab", "Answer speed"),
        ...SPEEDS.map((s) => {
          const o = make("button", "opt");
          o.type = "button";
          o.setAttribute("role", "option");
          o.setAttribute("aria-selected", String(newest?.speed === s.id));
          const text = make("span");
          text.append(make("b", "", s.name), make("small", "", s.about));
          o.append(text, make("span", "tick", newest?.speed === s.id ? "✓" : ""));
          press(o, () => {
            send({ speed: s.id });
            unfold(null);
          });
          return o;
        }),
      );
      panel.replaceChildren(list);
    } else if (to === "pass") {
      const box = make("div", "pass");
      const left = newest.left;
      box.append(
        make("b", "", left === 0 ? "Your pass is used up" : "Your pass"),
        left === null
          ? ""
          : left === 0
            ? "Live answers stop until you add time."
            : `${spoken(left)} of live time left.`,
        make(
          "p",
          "",
          newest.passTotal && left !== null
            ? spoken(Math.max(0, newest.passTotal - left)) + " used of " + spoken(newest.passTotal) + "."
            : "Time counts while listening.",
        ),
        make("p", "", "Time stops while the connection is lost."),
      );
      const buy = make("button", "go", "Buy more pass");
      buy.type = "button";
      press(buy, () => send({ open: "plan" }));
      box.append(buy);
      panel.replaceChildren(box);
    } else {
      const box = make("div");
      const grid = make("div", "keys");
      for (const [k, what] of KEYS) grid.append(make("kbd", "", k), make("span", "", what));
      box.append(make("div", "lab", "Shortcuts, in any app"), grid);
      panel.replaceChildren(box);
    }
  };
  /** Seconds as people say them: "1 h 24 min", "9 min". */
  const spoken = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
  };
  // The panels use the signed-in page for account data and changes.
  type DetailData = { call: Call; cvs: SavedCv[]; fields: string[]; past: CallSummary[]; field: string };
  let context: DetailData | null = null;
  let suggestions = { fields: [] as string[], roles: [] as string[], topics: [] as string[] };
  let draft = { title: "", company: "", about: "", cvId: null as string | null, field: "" };
  let summary = "";
  let keepSummary = false;
  let step = 0;
  let selected: Call | null = null;
  let historyTab: "remarks" | "talk" = "remarks";
  const request = (workspace: WorkspaceRequest) => send({ workspace });
  const panelMessage = (text: string) => panel.replaceChildren(make("p", "hint", text));
  const labelInput = (
    label: string,
    value: string,
    change: (s: string) => void,
    multi = false,
    choices: string[] = [],
  ) => {
    const wrap = make("label", "editlabel");
    const input = multi ? make("textarea") : make("input");
    input.value = value;
    input.addEventListener("input", () => change(input.value));
    wrap.append(make("span", "", label), input);
    if (!multi && choices.length && input instanceof HTMLInputElement) {
      const list = make("datalist");
      list.id = "choices-" + Math.random().toString(36).slice(2);
      list.append(
        ...choices.map((s) => {
          const o = make("option");
          o.value = s;
          return o;
        }),
      );
      input.setAttribute("list", list.id);
      wrap.append(list);
    }
    return wrap;
  };
  const action = (name: string, fn: () => void) => {
    const b = make("button", "chip", name);
    b.type = "button";
    press(b, fn);
    return b;
  };
  const detailsPanel = () => {
    const tabs = make("div", "l");
    for (const [i, label] of ["Resume & projects", "Target job & role", "Interview focus area"].entries()) {
      const b = action(i + 1 + ". " + label, () => {
        step = i;
        detailsPanel();
      });
      b.setAttribute("aria-pressed", String(step === i));
      tabs.append(b);
    }
    const form = make("div", "editform");
    if (step === 0) {
      const label = make("label", "editlabel");
      const select = make("select");
      const options = [{ id: "", name: "No CV, only my memory" }, ...(context?.cvs ?? [])];
      for (const c of options) {
        const o = make("option", "", c.name);
        o.value = c.id;
        select.append(o);
      }
      select.value = draft.cvId ?? "";
      select.addEventListener("change", () => {
        draft.cvId = select.value || null;
        summary = "";
        keepSummary = false;
        suggestions = { fields: [], roles: [], topics: [] };
        if (draft.cvId) request({ kind: "cv", id: draft.cvId });
      });
      label.append(make("span", "", "Answers follow this CV"), select);
      const file = make("input");
      file.type = "file";
      file.accept = ".pdf,.docx,.txt,.md";
      file.hidden = true;
      file.addEventListener("change", () => {
        const f = file.files?.[0];
        if (!f) return;
        if (f.size > 3_000_000) return panelMessage("Choose a CV smaller than 3 MB.");
        const oldest = context?.cvs.length === 5 ? context.cvs.at(-1) : undefined;
        const reader = new FileReader();
        reader.onload = () => {
          const data = String(reader.result).split(",")[1];
          if (!data) return;
          if (!oldest) return request({ kind: "upload", name: f.name, data });
          const confirm = make("div", "row");
          confirm.append(
            make("span", "", "Replace " + oldest.name + "?"),
            action("Cancel", () => detailsPanel()),
            action("Replace", () => request({ kind: "upload", name: f.name, data, replaces: oldest.id })),
          );
          panel.replaceChildren(confirm);
        };
        reader.readAsDataURL(f);
      });
      form.append(
        label,
        action("Upload a CV", () => file.click()),
        file,
        labelInput("Summary of your CV", summary, (s) => (summary = s), true),
      );
    } else if (step === 1) {
      form.append(
        labelInput(
          "Field of work",
          draft.field,
          (s) => (draft.field = s),
          false,
          suggestions.fields.length ? suggestions.fields : (context?.fields ?? []),
        ),
        labelInput("Target job and role", draft.title, (s) => (draft.title = s), false, suggestions.roles),
        labelInput("Company", draft.company, (s) => (draft.company = s)),
        labelInput("Job responsibilities and description", draft.about, (s) => (draft.about = s), true),
      );
    } else {
      form.append(make("p", "hint", "Choose topics from your CV or type your own."));
      const topics = make("div", "l");
      for (const topic of suggestions.topics)
        topics.append(
          action(topic, () => {
            const current = draft.about.split("\nFocus: ")[1] ?? "";
            const all = current.split(", ").filter(Boolean);
            const next = all.includes(topic) ? all.filter((t) => t !== topic) : [...all, topic];
            draft.about = draft.about.split("\nFocus: ")[0] + (next.length ? "\nFocus: " + next.join(", ") : "");
            detailsPanel();
          }),
        );
      form.append(
        topics,
        labelInput(
          "Interview focus topics",
          draft.about.includes("\nFocus: ") ? (draft.about.split("\nFocus: ").at(-1) ?? "") : "",
          (s) => {
            draft.about = draft.about.split("\nFocus: ")[0] + (s ? "\nFocus: " + s : "");
          },
          true,
        ),
      );
    }
    const actions = make("div", "row");
    actions.append(action("Cancel", () => unfold(null)));
    if (step < 2)
      actions.append(
        action("Next", () => {
          step++;
          detailsPanel();
        }),
      );
    actions.append(
      action("Save", () => {
        if (draft.title.trim().length < 2) {
          step = 1;
          detailsPanel();
          return;
        }
        const about = (draft.about + (summary ? "\nCV summary: " + summary : "")).slice(0, 20000);
        request({
          kind: "save",
          details: { title: draft.title, company: draft.company, about, cvId: draft.cvId },
          field: draft.field,
        });
      }),
    );
    panel.replaceChildren(make("div", "lab", "Before your meeting"), tabs, form, actions);
  };
  const historyPanel = () => {
    const list = make("div", "historylist");
    const article = make("article", "historybody");
    if (!context?.past.length) list.append(make("p", "hint", "No past calls yet."));
    for (const c of context?.past ?? []) list.append(action(c.title, () => request({ kind: "call", id: c.id })));
    if (selected) {
      const remove = action("Delete call", () => {
        const confirm = make("div", "row");
        confirm.append(
          make("span", "", "Delete this call and its conversation?"),
          action("Cancel", () => historyPanel()),
          action("Delete", () => request({ kind: "delete", id: selected!.id })),
        );
        article.replaceChildren(confirm);
      });
      article.append(
        make("b", "", selected.title),
        action("How it went", () => {
          historyTab = "remarks";
          historyPanel();
        }),
        action("Conversation", () => {
          historyTab = "talk";
          historyPanel();
        }),
        remove,
      );
      if (historyTab === "remarks") {
        article.append(make("p", "", selected.remarks?.headline ?? "Remarks are not ready yet."));
        for (const p of [...(selected.remarks?.well ?? []), ...(selected.remarks?.improve ?? [])])
          article.append(make("p", "", p.title + ". " + p.detail));
      } else {
        for (const l of selected.talk?.lines ?? [])
          article.append(make("p", "", (l.who === "me" ? "You: " : "Interviewer: ") + l.text));
        if (!selected.talk?.lines.length) article.append(make("p", "", "No conversation saved."));
      }
    }
    const grid = make("div", "historygrid");
    grid.append(list, article);
    panel.replaceChildren(make("div", "lab", "Past calls"), grid);
  };
  const received = (reply: WorkspaceReply) => {
    if (reply.error) return panelMessage(reply.error);
    if (reply.kind === "details" || reply.kind === "history") {
      if ((reply.kind === "details" && open !== "field") || (reply.kind === "history" && open !== "history")) return;
      context = reply.data as DetailData;
      selected = null;
      historyTab = "remarks";
      if (reply.kind === "history") return historyPanel();
      const c = context.call;
      draft = {
        title: c.title,
        company: c.company,
        about: c.about.split(/(?:^|\n)CV summary: /)[0] ?? "",
        cvId: c.cv?.id ?? null,
        field: context.field,
      };
      summary = c.about.split(/(?:^|\n)CV summary: /)[1] ?? "";
      step = 0;
      suggestions = { fields: [], roles: [], topics: [] };
      keepSummary = !!summary;
      detailsPanel();
      if (draft.cvId) request({ kind: "cv", id: draft.cvId });
    } else if (reply.kind === "cv") {
      const data = reply.data as { text: string; fields: string[]; roles: string[]; topics: string[] };
      if (!keepSummary) summary = data.text;
      suggestions = data;
      if (open === "field" && step === 0) detailsPanel();
    } else if (reply.kind === "upload") {
      const cv = reply.data as SavedCv;
      if (context) context.cvs = [cv, ...context.cvs.filter((c) => c.id !== cv.id)].slice(0, 5);
      keepSummary = false;
      draft.cvId = cv.id;
      request({ kind: "cv", id: cv.id });
    } else if (reply.kind === "call") {
      selected = reply.data as Call;
      historyTab = "remarks";
      historyPanel();
    } else if (reply.kind === "delete") {
      if (context && selected) context.past = context.past.filter((c) => c.id !== selected!.id);
      selected = null;
      historyPanel();
    } else if (reply.kind === "save") unfold(null);
  };
  addEventListener("keydown", (e) => e.key === "Escape" && open && unfold(null));

  // ── Asking before something that only this person sees ──────────────────
  const dialog = make("div", "a");
  dialog.hidden = true;
  dialog.setAttribute("role", "alertdialog");
  const title = make("h2");
  const why = make("p");
  const no = make("button", "", "Cancel");
  const yes = make("button", "p");
  const pick = make("div");
  pick.append(no, yes);
  dialog.append(title, why, pick);
  const QUESTIONS = {
    others: {
      title: "Show your cue card to others?",
      why: "People on the call will see this card and your answers if you share your whole screen.",
      yes: "Show it to them",
      say: { others: true },
    },
    end: {
      title: "End this call?",
      why: "Recall stops listening and writes how it went. Cancel brings your card back.",
      yes: "End call",
      say: { card: "end" },
    },
  } as const satisfies Record<string, { title: string; why: string; yes: string; say: FromCard }>;
  let asked: keyof typeof QUESTIONS | null = null;
  const question = (what: keyof typeof QUESTIONS | null) => {
    if (what === asked) return;
    const was = asked;
    asked = what;
    const q = what && QUESTIONS[what];
    if (q) {
      title.textContent = q.title;
      dialog.setAttribute("aria-label", q.title);
      why.textContent = q.why;
      yes.textContent = q.yes;
      yes.classList.toggle("e", what === "end");
    }
    dialog.hidden = !q;
    card.classList.toggle("asking", !!q);
    // While it asks, the app keeps this window out of a shared screen even when others may see the card.
    if ((what ?? was) === "end") send({ asking: what === "end" });
    (q ? no : was === "end" ? end : eye).focus();
  };
  press(no, () => question(null));
  press(yes, () => {
    if (!asked) return;
    send(QUESTIONS[asked].say);
    if (asked === "others") question(null);
    else yes.textContent = "Ending";
  });
  dialog.addEventListener("keydown", (e) => e.key === "Escape" && question(null));
  const told = (others: Others | undefined) => {
    eye.hidden = !others;
    const see = others?.see ?? true;
    eye.setAttribute("aria-pressed", String(see));
    // Never says it is hidden where that is not known to work.
    named(
      eye,
      see
        ? "Others can see this card if you share your whole screen. Hide it from them"
        : others?.sure
          ? "Hidden from screen share. Show to others"
          : "On this computer others may still see this card. Share only the call\u2019s window. Show to others",
      see ? "shown" : "hidden",
    );
  };

  // ── Size: the corner follows the pointer, twice to fit the answer again ──
  const corner = make("button", "z");
  corner.type = "button";
  corner.title = "Drag to change the size. Press twice to fit the answer again";
  corner.setAttribute("aria-label", "Change the size of the card. Use the arrow keys");
  const shape = (size: { w: number; h: number } | null) => {
    card.classList.toggle("sized", size !== null);
    send({ size });
  };
  let held: { x: number; y: number; w: number; h: number } | null = null;
  corner.addEventListener("pointerdown", (e) => {
    if (!e.isTrusted) return;
    held = { x: e.screenX, y: e.screenY, w: innerWidth, h: innerHeight };
    corner.setPointerCapture(e.pointerId);
  });
  corner.addEventListener("pointermove", (e) => {
    if (!held || Math.hypot(e.screenX - held.x, e.screenY - held.y) < 3) return;
    shape({ w: held.w + e.screenX - held.x, h: held.h + e.screenY - held.y });
  });
  const release = () => (held = null);
  corner.addEventListener("pointerup", release);
  corner.addEventListener("pointercancel", release);
  corner.addEventListener("dblclick", (e) => e.isTrusted && shape(null));
  corner.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (!by) return;
    e.preventDefault();
    shape({ w: innerWidth + by[0]!, h: innerHeight + by[1]! });
  });

  card.append(bar, dialog, body, ask, row, panel, corner);

  let at: CardPlace = { x: 1, y: 1, solid: 100 };
  solid.addEventListener("input", () => {
    at = { ...at, solid: Number(solid.value) };
    solidNow.textContent = `${at.solid}%`;
    fadeChip.b.setAttribute("aria-label", `Opacity, ${at.solid}%`);
    paint();
  });
  solid.addEventListener("change", () => send({ place: at }));

  // ── Answers, earlier and later ──────────────────────────────────────────
  let was = "";
  let kept: CardView[] = [];
  /** Which answer is on show. Null: the newest, whatever comes. */
  let shown: number | null = null;
  let newest: CardView | null = null;
  const turnTo = (by: number) => {
    const count = kept.length + (newest && !newest.id && newest.asked ? 1 : 0);
    const now = Math.min(shown ?? count - 1, count - 1);
    const to = Math.min(count - 1, Math.max(0, now + by));
    if (count < 2 || to === now) return;
    shown = to === count - 1 ? null : to;
    fill();
    body.scrollTop = 0;
  };
  body.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") turnTo(-1);
    else if (e.key === "ArrowRight") turnTo(1);
  });
  let wide = false;
  const languages = (v: CardView) => {
    const list = make("div", "l");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "Language of the code");
    list.append(
      ...v.langs
        .filter((l) => wide || l.near || l.on)
        .map((l) => {
          const b = make("button", "chip", l.name === v.turning ? `Writing ${l.name}` : l.name);
          b.type = "button";
          b.ariaPressed = String(l.on);
          // Only the newest answer can still be turned into another language.
          b.disabled = v.turning !== "" || v !== newest;
          press(b, () => l.on || send({ language: l.name }));
          return b;
        }),
    );
    if (v.langs.some((l) => !l.near && !l.on)) {
      const more = make("button", "chip", wide ? "Fewer" : "More");
      more.type = "button";
      press(more, () => {
        wide = !wide;
        list.replaceWith(languages(v));
      });
      list.append(more);
    }
    return list;
  };
  /** What to say, with its key words standing out. */
  const words = (text: string, tag: "p" | "li" = "p") => {
    const p = make(tag, "say");
    text.split("**").forEach((t, i) => t && p.append(i % 2 ? make("b", "", t) : t));
    return p;
  };
  const lines = (marked: string) => {
    const out: HTMLElement[] = [];
    for (const l of marked.split("\n").filter((x) => x.trim())) {
      if (!l.startsWith("- ")) {
        out.push(words(l));
        continue;
      }
      if (out.at(-1)?.tagName !== "UL") out.push(make("ul"));
      out.at(-1)!.append(words(l.slice(2), "li"));
    }
    return out;
  };
  const fill = () => {
    const v = newest;
    if (!v) return;
    const all = v.id || !v.asked ? kept : [...kept, v];
    const now = Math.min(shown ?? all.length - 1, all.length - 1);
    const one = all[now] ?? v;
    const parts: HTMLElement[] = [];
    // Time and connection status can appear in the corner alert.
    const corner = v.hide && v.about !== "";
    if (v.note && !corner) parts.push(make("p", "n", v.note));
    if ((v.broken || v.lost) && !corner) {
      const back = make("button", "re");
      back.type = "button";
      back.append(picture("again"), "Reconnect");
      press(back, () => send({ card: "again" }));
      parts.push(back);
    }
    const blank = !one.asked && !one.say && !one.points.length && !one.code;
    if (one.asked) parts.push(make("p", "q", `Asked: ${one.asked}`));
    const listed = one.marked.includes("\n");
    if (listed) parts.push(...lines(one.marked));
    else if (one.say) parts.push(words(one.marked || one.say));
    if (one.points.length && !listed) {
      const list = make("ul");
      list.append(...one.points.map((p) => make("li", "", p)));
      parts.push(list);
    }
    if (one.code) {
      if (one.langs.length > 1) parts.push(languages(one));
      parts.push(make("pre", "", one.code));
    }
    if (one.basis) {
      const from = make("p", "m");
      const own = /^From your (CV|memory)/.test(one.basis);
      if (own) from.classList.add("own");
      from.append(...(own ? [picture("page")] : []), make("span", "", one.basis));
      parts.push(from);
    }
    if (blank) {
      const empty = make("div", "empty");
      empty.append(make("span", "pulse"), "Your answer shows here when they ask something.");
      parts.push(empty);
    } else if (one.writing && !one.say && !one.points.length) parts.push(...[1, 2, 3].map(() => make("i", "wait")));
    body.replaceChildren(...parts);
    pages.hidden = all.length < 2;
    place.textContent = `${now + 1} of ${all.length}`;
    before.disabled = now <= 0;
    after.disabled = now >= all.length - 1;
  };
  const draw = (v: CardView) => {
    const paused = v.state === "paused";
    const trouble = v.broken || v.lost;
    card.classList.toggle("paused", paused && !trouble);
    card.classList.toggle("trouble", trouble);
    state.textContent = v.lost
      ? "Not connected"
      : v.broken
        ? "Reconnecting"
        : v.starting
          ? "Starting"
          : paused
            ? "Paused"
            : v.writing
              ? "Writing"
              : "Listening";
    clock.textContent = v.clock;
    named(pause, paused ? "Carry on (Alt P)" : "Pause (Alt P)", paused ? "play" : "pause");
    shot.hidden = !v.shots;
    fieldChip.b.hidden = false;
    fieldChip.words.textContent = v.field || "General";
    speedChip.b.hidden = v.speed === null;
    if (v.speed) speedChip.words.textContent = SPEEDS.find((s) => s.id === v.speed)!.name;
    passChip.b.hidden = v.left === null;
    meter.hidden = !v.passTotal;
    (meter.firstElementChild as HTMLElement).style.width =
      (v.passTotal && v.left !== null ? Math.max(0, Math.min(100, (1 - v.left / v.passTotal) * 100)) : 0) + "%";
    if (v.left !== null) passChip.words.textContent = v.left === 0 ? "Used up" : `${(v.left / 3600).toFixed(1)} h`;
    passChip.b.classList.toggle("low", v.left !== null && v.left > 0 && v.left <= 1800);
    passChip.b.classList.toggle("out", v.left === 0);
    // Drawn again only when it changed, so reading and scrolling are not disturbed every second.
    const now = JSON.stringify({ ...v, clock: "", state: "", left: v.left === null ? null : v.left > 0 });
    if (now === was) {
      newest = v;
      if (open === "pass") unfold("pass");
      return;
    }
    was = now;
    if (v.asked !== newest?.asked) shown = null;
    newest = v;
    const old = kept.findIndex((k) => k.id === v.id);
    if (v.id) kept = old < 0 ? [...kept, v] : kept.with(old, v);
    fill();
    if (open && open !== "field" && open !== "history") unfold(open);
  };

  // The window is never larger than what can be seen, so nothing under it is blocked.
  new ResizeObserver(() => tall(Math.ceil(card.offsetHeight))).observe(card);

  on((m: ToCard) => {
    if ("view" in m) {
      if (m.dark !== undefined) localStorage.setItem(THEME, m.dark ? "dark" : "light");
      if (m.sized !== undefined) card.classList.toggle("sized", m.sized);
      if (m.place) at = { ...m.place, solid: Math.max(40, m.place.solid) };
      solid.value = String(at.solid);
      solidNow.textContent = `${at.solid}%`;
      told(m.others);
      draw(m.view);
      if (!card.isConnected) {
        document.body.append(card);
        paint();
      }
    } else if ("workspace" in m) {
      if (open === "field" || open === "history") received(m.workspace);
    } else if ("ask" in m) {
      if (m.ask === "end" || !eye.hidden) question(m.ask);
    } else if ("clear" in m) card.style.visibility = m.clear ? "hidden" : "visible";
    else {
      card.remove();
      was = "";
      kept = [];
      shown = newest = null;
    }
  });
})();
