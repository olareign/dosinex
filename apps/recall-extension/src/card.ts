import type { CardView } from "@dosinex/recall/extension";
import type { FromCard, Others, ToCard } from "./live";
import type { CardPlace } from "./store";

/*
 * The cue card, on top of the page with the call. It shows what Recall answered and never what was said. It only adds
 * itself to the page and reads nothing from it. It runs as a plain script, so it is one function and imports only types.
 */
(() => {
  const here = window as Window & { recallCard?: true };
  if (here.recallCard) return;
  here.recallCard = true;

  const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.c{--a:.7;--rule:rgb(255 255 255 / 20%);display:flex;flex-direction:column;width:min(408px,calc(100vw - 24px));max-height:min(540px,calc(100vh - 24px));border-radius:18px;
 background:rgb(20 16 50 / var(--a));border:1px solid rgb(255 255 255 / 22%);color:#fff;font:400 15px/1.5 system-ui,sans-serif;
 text-shadow:0 0 2px #100c2c,0 0 4px #100c2c,0 0 7px #100c2c;overflow:hidden;
 backdrop-filter:blur(calc(var(--a) * 18px))}
.c.out{--a:1;width:100%;max-height:none;height:100vh;border:0;border-radius:0}
button{all:unset;box-sizing:border-box;cursor:pointer;min-height:36px;border-radius:9px;font-size:14px;text-align:center}
button:hover{background:rgb(255 255 255 / 14%)}
button:focus-visible,input:focus-visible{outline:2px solid #cfc2ff;outline-offset:-2px}
svg{display:block;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex:none;margin:auto}
.bar{display:flex;align-items:center;gap:4px;padding:8px 12px 4px 16px;cursor:grab;touch-action:none;user-select:none}
.bar:active{cursor:grabbing}.out .bar{cursor:default}
.grip{flex:1;min-width:0;text-align:left;display:flex;align-items:center;gap:12px;min-height:52px;font-size:15px;font-variant-numeric:tabular-nums;cursor:inherit}
.grip:hover{background:none}.ib{width:36px;flex:none}
canvas{display:block;flex:none}.grip canvas{width:52px;height:52px;margin-left:-4px}
.hear{display:grid;justify-items:center;gap:16px;padding:0 0 20px;text-align:center;color:#d6d2f2}.hear canvas{width:168px;height:168px}
.b{padding:4px 24px 8px;overflow:auto;flex:1;overflow-wrap:anywhere;overscroll-behavior:contain}
.b:focus-visible{outline:2px solid #cfc2ff;outline-offset:-3px}
p{margin:0 0 12px}.q{color:#d6d2f2;font-size:15px}.n{color:#fcd34d}
.say{font-size:20px;line-height:1.5;color:#e6e3fa}.say b{color:#fff;font-weight:650}
.m{display:flex;align-items:center;gap:8px;font-size:15px;color:#d6d2f2}.m.own{color:#8ff0b8}.m svg{width:16px;height:16px;margin:0}
ul{margin:0 0 12px;padding:0 0 0 20px}li,li.say{font-size:18px;line-height:1.4;margin-bottom:8px}ul~p.say{font-size:16px}
pre{margin:0 0 12px;padding:12px;border-radius:10px;background:rgb(0 0 0 / 45%);font:13px/1.5 ui-monospace,monospace;overflow:auto;white-space:pre}
.l{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 8px}.l button{min-height:32px;padding:4px 12px}
.l button[aria-pressed=true]{background:#5a31f4;font-weight:600}.l button:disabled{opacity:.55;cursor:default}
.re{display:block;margin:0 0 14px;padding:0 20px;min-height:40px;line-height:40px;background:#5a31f4;font-weight:600}.re:hover{background:#6d49f6}
.wait{display:block;height:18px;margin:0 0 10px;border-radius:6px;background:linear-gradient(100deg,rgb(255 255 255 / 12%) 40%,rgb(255 255 255 / 34%) 50%,rgb(255 255 255 / 12%) 60%) 0 0/300% 100%;animation:s 1.5s linear infinite}
.wait:nth-of-type(2){width:92%}.wait:nth-of-type(3){width:60%}@keyframes s{from{background-position:120% 0}to{background-position:-30% 0}}
.pg{display:flex;align-items:center;justify-content:center;gap:16px;padding:0 24px 8px;color:#d6d2f2;font-size:14px;font-variant-numeric:tabular-nums}
.pg button:disabled{opacity:.35;cursor:default;background:none}
.set{border-top:1px solid var(--rule);padding:8px 0}
label{display:flex;align-items:center;gap:16px;min-height:36px;padding:0 24px;font-size:14px}label input{flex:1;min-width:0;accent-color:#b9a8ff;min-height:24px}
.s{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;padding:0 24px;border-radius:0;font-size:14px;text-align:left}
.s i{width:38px;height:22px;border-radius:11px;background:#77728f;position:relative;flex:none}
.s i::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff}
.s[aria-checked=true] i{background:#7c5cff}.s[aria-checked=true] i::after{left:19px}
.w{margin:0;padding:2px 24px 4px;font-size:13px;line-height:1.4;color:#d6d2f2}.w.see{color:#fcd34d}
.ty{display:flex;gap:4px;padding:8px 12px 0;border-top:1px solid var(--rule)}.ty+.t{border:0}
.ty input{all:unset;box-sizing:border-box;flex:1;min-width:0;min-height:36px;padding:0 12px;border-radius:9px;background:rgb(0 0 0 / 35%);font-size:15px}.ty input::placeholder{color:#d6d2f2}
.t{display:flex;gap:4px;padding:8px 12px;border-top:1px solid var(--rule)}.t button{flex:1}
.t .p,.ty .p{background:#5a31f4}.t .p:hover,.ty .p:hover{background:#6d49f6}.t .e{color:#ff9d94}.t .e:hover{background:#b42318;color:#fff}.t .f{flex:0 0 32px}
.t [aria-pressed=true]{background:rgb(255 255 255 / 20%)}
.fold .t button:not(.f),.fold .set,.fold .ty{display:none}.fold .t{padding:2px 12px}.fold .t .f{flex:1;min-height:28px}
.a{padding:8px 24px 20px}.a h2{margin:0 0 8px;font-size:17px;font-weight:600;line-height:1.35}.a p{margin:0 0 16px}
.a div{display:grid;grid-template-columns:1fr 1fr;gap:8px}.a button{min-height:44px;background:rgb(66 58 120 / 80%)}.a .p{background:#5a31f4}
.ending{--a:1!important}.asking .less,.asking .b,.asking .pg,.asking .set,.asking .ty,.asking .t{display:none}
.small .b,.small .pg,.small .set,.small .ty,.small .t{display:none}.out label,.out .go,.out .less{display:none}
.app{width:408px;max-height:620px;backdrop-filter:none}.app .bar,.app .grip{app-region:drag}.app .less{app-region:no-drag}.app .go{display:none}
.z{display:none}.app .z{display:block;position:absolute;right:0;bottom:0;width:20px;height:20px;min-height:0;padding:0;border-radius:0;cursor:nwse-resize;touch-action:none;app-region:no-drag}
.app .z::after{content:"";position:absolute;right:5px;bottom:5px;width:8px;height:8px;border:solid rgb(255 255 255 / 65%);border-width:0 2px 2px 0;border-radius:0 0 5px}
.app{position:relative}.app.small .z,.asking .z{display:none}
.app.sized:not(.small){width:calc(100vw - 24px);height:calc(100vh - 24px);max-height:none}.app.sized.small{width:calc(100vw - 24px)}
.app.sized.low label{display:none}.app.sized .b{min-height:60px}
@media(prefers-reduced-motion:reduce){.wait{animation:none}}
[hidden]{display:none!important}`;

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    n.textContent = text;
    return n;
  };
  /** Lines on a 24 by 24 grid. Drawn piece by piece, since some call sites refuse ready-made markup. */
  const PICTURES = {
    help: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
    shot: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3zM12 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
    type: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10",
    pause: "M6 4h4v16H6zM14 4h4v16h-4z",
    play: "M6 3l14 9-14 9z",
    end: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7 12.8 12.8 0 0 0 .7 2.8 2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4 12.8 12.8 0 0 0 2.8.7 2 2 0 0 1 1.7 2z",
    down: "m6 9 6 6 6-6",
    up: "m18 15-6-6-6 6",
    left: "m15 18-6-6 6-6",
    right: "m9 18 6-6-6-6",
    less: "M5 12h14",
    more: "M15 3h6v6M21 3l-7 7M3 21l7-7M9 21H3v-6",
    out: "M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
    page: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8",
    send: "m3 3 3 9-3 9 19-9zM6 12h16",
  };
  const picture = (what: keyof typeof PICTURES) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
    line.setAttribute("d", PICTURES[what]);
    svg.append(line);
    return svg;
  };
  /** A button that is only a picture. Its name shows when it is pointed at, and is read out. */
  const named = (b: HTMLButtonElement, name: string, what: keyof typeof PICTURES) => {
    if (b.title === name) return b;
    b.type = "button";
    b.title = name;
    b.setAttribute("aria-label", name);
    b.replaceChildren(picture(what));
    return b;
  };
  const send = (m: FromCard) => void chrome.runtime.sendMessage(m).catch(() => undefined);
  /** Presses made by the page's own scripts do not count. */
  const press = (n: HTMLElement, job: () => void) => n.addEventListener("click", (e) => e.isTrusted && job());

  const host = make("div");
  host.id = "dosinex-recall-card";
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;left:0;top:0";
  // Closed, so the page cannot read the answers. Open only in a build for this computer, for its tests.
  const root = host.attachShadow({ mode: __RECALL_URL__.startsWith("http://localhost:") ? "open" : "closed" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CSS);
  root.adoptedStyleSheets = [sheet];

  const card = make("section", "c");
  card.setAttribute("aria-label", "Recall");
  const bar = make("div", "bar");
  const grip = make("button", "grip");
  grip.type = "button";
  grip.title = "Drag to move, or use the arrow keys";
  const status = make("span");
  grip.append(status);
  const go = named(make("button", "go ib"), "Float outside", "out");
  const less = named(make("button", "less ib"), "Make small", "less");
  bar.append(grip, go, less);
  const body = make("div", "b");
  body.setAttribute("aria-live", "polite");
  body.tabIndex = 0;
  /** Between the answers of this call. */
  const pages = make("div", "pg");
  const before = named(make("button", "ib"), "Earlier answer", "left");
  const after = named(make("button", "ib"), "Later answer", "right");
  const place = make("span");
  pages.append(before, place, after);
  const tools = make("div", "t");
  const tool = (text: string, what: keyof typeof PICTURES, job: () => void, cls = "") => {
    const b = named(make("button", cls), text, what);
    press(b, job);
    tools.append(b);
    return b;
  };
  tool("Help me now", "help", () => send({ card: "help" }), "p");
  const shot = tool("Screenshot", "shot", () => send({ card: "shot" }));
  const type = tool("Type a question", "type", () => typing(ty.hidden));
  const pause = tool("Pause", "pause", () => send({ card: "pause" }));
  // A web page asks for itself. The app asks here, where a shared screen does not show it.
  const end = tool("End", "end", () => (card.classList.contains("app") ? question("end") : send({ card: "end" })), "e");
  const fold = tool(
    "Fold the controls away",
    "down",
    () => {
      const away = card.classList.toggle("fold");
      named(fold, away ? "Show the controls" : "Fold the controls away", away ? "up" : "down");
      fold.setAttribute("aria-expanded", String(!away));
      settle();
    },
    "f",
  );
  fold.setAttribute("aria-expanded", "true");
  /** For a question Recall did not catch. */
  const ty = make("form", "ty");
  ty.hidden = true;
  const typed = make("input");
  typed.placeholder = "Type the question you missed";
  typed.setAttribute("aria-label", "The question you missed");
  typed.maxLength = 500;
  const sent = named(make("button", "p ib"), "Get the answer", "send");
  ty.append(typed, sent);
  const typing = (on: boolean) => {
    ty.hidden = !on;
    type.setAttribute("aria-pressed", String(on));
    if (on) typed.focus();
  };
  const ready = () => {
    const text = typed.value.trim();
    if (!text) return;
    send({ typed: text });
    typed.value = "";
    typing(false);
  };
  press(sent, ready);
  ty.addEventListener("submit", (e) => e.preventDefault());
  typed.addEventListener("keydown", (e) => {
    // The call site has shortcuts of its own. What is typed here is not for them.
    e.stopPropagation();
    if (!e.isTrusted) return;
    if (e.key === "Escape") typing(false);
    if (e.key === "Enter") ready();
  });
  const solid = make("input");
  solid.type = "range";
  solid.min = "0";
  solid.max = "100";
  const fade = make("label", "", "Background");
  fade.append(solid);

  /** Who else sees the card. In the desktop app it can be kept out of a shared screen; on a web page it cannot. */
  const lets = make("button", "s", "Show card to others");
  lets.setAttribute("role", "switch");
  lets.append(make("i"));
  lets.hidden = true;
  const who = make("p", "w see");
  const set = make("div", "set");
  set.append(fade, lets, who);
  const ask = make("div", "a");
  ask.hidden = true;
  ask.setAttribute("role", "alertdialog");
  const no = make("button", "", "Cancel");
  const yes = make("button", "p");
  const pick = make("div");
  pick.append(no, yes);
  const title = make("h2");
  const why = make("p");
  ask.append(title, why, pick);
  const QUESTIONS = {
    others: {
      title: "Show your cue card to others?",
      why: "People on the call will be able to see this card and your answers if you share your whole screen.",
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
  let open: keyof typeof QUESTIONS | null = null;
  /** Takes the card's place, and starts on Cancel. */
  const question = (what: keyof typeof QUESTIONS | null) => {
    if (what === open) return;
    const was = open;
    open = what;
    const q = what && QUESTIONS[what];
    if (q) {
      title.textContent = q.title;
      ask.setAttribute("aria-label", q.title);
      why.textContent = q.why;
      yes.textContent = q.yes;
    }
    ask.hidden = !q;
    card.classList.toggle("asking", !!q);
    card.classList.toggle("ending", what === "end");
    // While it asks, the app keeps this window out of a shared screen even when others may see the card.
    if ((what ?? was) === "end") send({ asking: what === "end" });
    (q ? no : was === "end" ? end : lets).focus();
  };
  press(lets, () => (lets.getAttribute("aria-checked") === "true" ? send({ others: false }) : question("others")));
  press(no, () => question(null));
  press(yes, () => {
    if (!open) return;
    send(QUESTIONS[open].say);
    if (open === "others") question(null);
    else yes.textContent = "Ending";
  });
  ask.addEventListener("keydown", (e) => e.key === "Escape" && question(null));
  const told = (app: boolean, others: Others | undefined) => {
    lets.hidden = !others;
    lets.setAttribute("aria-checked", String(others?.see ?? true));
    // Never says it is hidden where that is not known to work.
    who.classList.toggle("see", !others || others.see || !others.sure);
    who.textContent = !others
      ? `Others see this card if you share ${app ? "" : "this tab or "}your whole screen.`
      : others.see
        ? "Others see this card if you share your whole screen."
        : others.sure
          ? "Kept out of your shared screen. Others see “AI notes on”."
          : "Others see “AI notes on”. On this computer they may see this card too, so share only the call’s window.";
  };
  /** The app's window follows this corner. */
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
  const low = () => card.classList.toggle("low", innerHeight < 420);
  low();
  addEventListener("resize", low);
  card.append(bar, ask, body, pages, set, ty, tools, corner);
  root.append(card);

  let at: CardPlace = { x: 1, y: 1, solid: 70 };
  const EDGE = 12;
  /** The place is kept as a share of the room there is, so it holds when the window changes size. */
  const settle = () => {
    const room = { x: innerWidth - card.offsetWidth - EDGE * 2, y: innerHeight - card.offsetHeight - EDGE * 2 };
    host.style.left = `${EDGE + Math.max(0, room.x) * at.x}px`;
    host.style.top = `${EDGE + Math.max(0, room.y) * at.y}px`;
    card.style.setProperty("--a", String(at.solid / 100));
  };
  const share = (n: number) => Math.min(1, Math.max(0, n));
  let from: { x: number; y: number; left: number; top: number } | null = null;
  bar.addEventListener("pointerdown", (e) => {
    if (outside || card.classList.contains("app") || !e.isTrusted || (e.target as Element).closest(".go,.less")) return;
    from = { x: e.clientX, y: e.clientY, left: host.offsetLeft, top: host.offsetTop };
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener("pointermove", (e) => {
    if (!from) return;
    const wide = Math.max(1, innerWidth - card.offsetWidth - EDGE * 2);
    const high = Math.max(1, innerHeight - card.offsetHeight - EDGE * 2);
    at = {
      ...at,
      x: share((from.left + e.clientX - from.x - EDGE) / wide),
      y: share((from.top + e.clientY - from.y - EDGE) / high),
    };
    settle();
  });
  const drop = () => {
    if (from) send({ place: at });
    from = null;
  };
  bar.addEventListener("pointerup", drop);
  bar.addEventListener("pointercancel", drop);
  grip.addEventListener("keydown", (e) => {
    const to = { ArrowLeft: { x: 0 }, ArrowRight: { x: 1 }, ArrowUp: { y: 0 }, ArrowDown: { y: 1 } }[e.key];
    if (!to || outside) return;
    e.preventDefault();
    at = { ...at, ...to };
    settle();
    send({ place: at });
  });
  solid.addEventListener("input", () => {
    at = { ...at, solid: Number(solid.value) };
    settle();
  });
  solid.addEventListener("change", () => send({ place: at }));
  press(less, () => {
    const small = card.classList.toggle("small");
    named(less, small ? "Show" : "Make small", small ? "more" : "less");
    if (card.classList.contains("app")) send({ small });
    settle();
  });
  addEventListener("resize", settle);
  // The card grows with its answer, and must not grow off the screen.
  new ResizeObserver(() => !outside && settle()).observe(card);

  type Pip = { requestWindow: (o: { width: number; height: number }) => Promise<Window & typeof globalThis> };
  const pip = (window as unknown as { documentPictureInPicture?: Pip }).documentPictureInPicture;
  let outside: Window | null = null;
  go.hidden = !pip;
  const home = () => {
    outside = null;
    card.classList.remove("out");
    root.append(card);
    settle();
  };
  press(go, () => {
    void pip!
      .requestWindow({ width: 408, height: 520 })
      .then((w) => {
        const style = new w.CSSStyleSheet();
        style.replaceSync(`body{margin:0;background:#141032}${CSS}`);
        w.document.adoptedStyleSheets = [style];
        w.document.title = "Recall";
        outside = w;
        card.classList.remove("small");
        named(less, "Make small", "less");
        card.classList.add("out");
        w.document.body.append(card);
        w.addEventListener("pagehide", home);
      })
      .catch((err: unknown) => {
        // Some call sites do not allow such a window. The card on the page carries on.
        console.warn("[recall] no window:", err instanceof Error ? err.name : "unknown");
        go.title = "Not on this site";
        go.setAttribute("aria-label", "Not on this site");
      });
  });

  /*
   * Loose circles laid over one another, their colour at the rim. The same ring as on Recall's own call screen
   * (apps/recall-web/components/spiral.tsx). Large in the middle while there is nothing to read, small beside the
   * clock when there is.
   */
  const ring = make("canvas");
  ring.setAttribute("aria-hidden", "true");
  type Loop = [tint: string, solid: number, way: number, start: number, off: number, size: number];
  const LIGHTS: Loop[] = [
    ["#22b8f0", 1, -0.6, 1.1, 0.085, 0.98],
    ["#e0529c", 1, -0.8, 4.9, 0.08, 1],
    ["#6d4bff", 1, 0.9, 2.7, 0.085, 1],
    ["#ff5a3c", 1, 0.7, 6, 0.075, 0.98],
    ["#ffffff", 0.5, 0.6, 3.3, 0.03, 0.95],
  ];
  const EDGES: Loop[] = [
    ["#ff7a5c", 1, 1.1, 2.9, 0.1, 1],
    ["#5cc8ff", 1, -0.9, 4, 0.095, 1.01],
    ["#b79cff", 1, 0.8, 1.9, 0.1, 0.99],
    ["#ffffff", 1, -0.5, 0.9, 0.05, 0.96],
  ];
  const TAU = Math.PI * 2;
  const loop = (mid: number, r: number, turn: number, [, , way, start, off, size]: Loop) => {
    const p = turn * way + start;
    const path = new Path2D();
    const x = mid + Math.cos(p) * r * off * 1.6;
    const y = mid + Math.sin(p) * r * off * 1.6;
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * TAU;
      const wave = 1 + off * 0.8 * Math.sin(2 * a + p * 1.3) + off * 0.55 * Math.sin(3 * a - p * 0.9);
      path[i ? "lineTo" : "moveTo"](x + r * size * wave * Math.cos(a), y + r * size * wave * Math.sin(a));
    }
    path.closePath();
    return { path, x, y };
  };
  const paint = (turn: number) => {
    const size = ring.clientWidth;
    const g = ring.getContext("2d");
    if (!size || !g) return;
    const sharp = Math.min(2, devicePixelRatio || 1);
    const px = Math.round(size * sharp);
    if (ring.width !== px) ring.width = ring.height = px;
    const little = size < 80;
    const mid = size / 2;
    const r = size * 0.375 * (1 + 0.012 * Math.sin(turn * 2.2));
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.clearRect(0, 0, size, size);
    g.globalCompositeOperation = "screen";
    for (const one of LIGHTS) {
      const [tint, solidity] = one;
      const { path, x, y } = loop(mid, r, turn, one);
      const glow = g.createRadialGradient(mid, mid, r * (little ? 0.5 : 0.62), x, y, r * one[5] * 1.06);
      glow.addColorStop(0, `${tint}00`);
      glow.addColorStop(0.45, `${tint}1a`);
      glow.addColorStop(0.8, `${tint}73`);
      glow.addColorStop(1, `${tint}e6`);
      g.globalAlpha = solidity * 0.85;
      g.fillStyle = glow;
      g.fill(path);
      g.globalAlpha = 0.75;
      g.strokeStyle = tint;
      g.lineWidth = little ? 0.6 : 1;
      g.stroke(path);
    }
    for (const one of little ? EDGES.slice(0, 2) : EDGES) {
      g.globalAlpha = 0.8;
      g.strokeStyle = one[0];
      g.lineWidth = little ? 0.6 : 1.1;
      g.stroke(loop(mid, r, turn, one).path);
    }
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let mood: "paused" | "listening" | "writing" = "listening";
  let last = 0;
  let turned = 0;
  let pace = 0.0005;
  let going = false;
  const step = (now: number) => {
    // Away from the page there is nothing to draw. Showing the card starts it again.
    if (!host.isConnected) return void (going = false);
    const dt = last ? Math.min(60, Math.max(0, now - last)) : 0;
    last = now;
    const to = mood === "paused" ? 0 : mood === "writing" ? 0.0024 : 0.0007;
    pace += (to - pace) * Math.min(1, dt / 400);
    if (!calm.matches) turned += dt * pace;
    paint(turned);
    (outside ?? window).requestAnimationFrame(step);
  };
  const spin = () => {
    if (going) return;
    going = true;
    last = 0;
    (outside ?? window).requestAnimationFrame(step);
  };

  let was = "";
  /** Every whole answer of this call, and which one is on show. Null: the newest, whatever comes. */
  let kept: CardView[] = [];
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
  press(before, () => turnTo(-1));
  press(after, () => turnTo(1));
  body.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") turnTo(-1);
    else if (e.key === "ArrowRight") turnTo(1);
  });
  // A swipe with a finger, or with two on a touchpad. Code that is wider than the card scrolls instead.
  const inCode = (e: Event) => (e.target as Element).closest("pre") !== null;
  let finger = 0;
  body.addEventListener("touchstart", (e) => (finger = inCode(e) ? NaN : e.touches[0]!.clientX), { passive: true });
  body.addEventListener("touchend", (e) => {
    const moved = e.changedTouches[0]!.clientX - finger;
    if (Math.abs(moved) > 48) turnTo(moved > 0 ? -1 : 1);
  });
  let slid = 0;
  let rested = 0;
  body.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || inCode(e)) return;
      // One swipe goes on sending for a while. It counts once.
      const fresh = e.timeStamp - rested > 220;
      rested = e.timeStamp;
      if (fresh) slid = 0;
      if (!Number.isFinite(slid)) return;
      slid += e.deltaX;
      if (Math.abs(slid) < 40) return;
      turnTo(slid > 0 ? 1 : -1);
      slid = Infinity;
    },
    { passive: true },
  );
  /** Every language is on offer, not only the usual ones. */
  let wide = false;
  const languages = (v: CardView) => {
    const row = make("div", "l");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Language of the code");
    row.append(
      ...v.langs
        .filter((l) => wide || l.near || l.on)
        .map((l) => {
          const b = make("button", "", l.name === v.turning ? `Writing ${l.name}` : l.name);
          b.type = "button";
          b.ariaPressed = String(l.on);
          // Only the newest answer can still be turned into another language.
          b.disabled = v.turning !== "" || v !== newest;
          press(b, () => l.on || send({ language: l.name }));
          return b;
        }),
    );
    if (v.langs.some((l) => !l.near && !l.on)) {
      const more = make("button", "", wide ? "Fewer" : "More");
      more.type = "button";
      press(more, () => {
        wide = !wide;
        row.replaceWith(languages(v));
      });
      row.append(more);
    }
    return row;
  };
  /** What to say, with its key words standing out. */
  const words = (text: string, tag: "p" | "li" = "p") => {
    const p = make(tag, "say");
    text.split("**").forEach((t, i) => t && p.append(i % 2 ? make("b", "", t) : t));
    return p;
  };
  /** The first sentence, then its bullets. */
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
    // An answer that is still being written comes after the whole ones.
    const all = v.id || !v.asked ? kept : [...kept, v];
    const at = Math.min(shown ?? all.length - 1, all.length - 1);
    const one = all[at] ?? v;
    const parts: HTMLElement[] = [];
    if (v.note) parts.push(make("p", "n", v.note));
    if (v.broken) {
      const back = make("button", "re", "Reconnect");
      back.type = "button";
      press(back, () => send({ card: "again" }));
      parts.push(back);
    }
    const blank = !one.asked && !one.say && !one.points.length && !one.code;
    if (one.asked) parts.push(make("p", "q", one.asked));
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
      const hear = make("div", "hear");
      hear.append(ring, make("p", "", "Your answer shows here when they ask something."));
      parts.push(hear);
    } else {
      if (one.writing && !one.say && !one.points.length) parts.push(...[1, 2, 3].map(() => make("i", "wait")));
      if (ring.parentNode !== grip) grip.prepend(ring);
    }
    body.replaceChildren(...parts);
    pages.hidden = all.length < 2;
    place.textContent = `${at + 1} of ${all.length}`;
    before.disabled = at <= 0;
    after.disabled = at >= all.length - 1;
  };
  const draw = (v: CardView) => {
    mood = v.state === "paused" ? "paused" : v.writing ? "writing" : "listening";
    status.textContent = `${v.broken ? "Reconnecting" : v.starting ? "Starting" : mood === "paused" ? "Paused" : mood === "writing" ? "Writing" : "Listening"}, ${v.clock}`;
    named(pause, v.state === "paused" ? "Carry on" : "Pause", v.state === "paused" ? "play" : "pause");
    shot.hidden = !v.shots;
    // Drawn again only when it changed, so reading and scrolling are not disturbed every second.
    const now = JSON.stringify({ ...v, clock: "", state: "" });
    if (now === was) return;
    was = now;
    // A new question brings the person back to the newest answer.
    if (v.asked !== newest?.asked) shown = null;
    newest = v;
    const old = kept.findIndex((k) => k.id === v.id);
    if (v.id) kept = old < 0 ? [...kept, v] : kept.with(old, v);
    fill();
  };

  chrome.runtime.onMessage.addListener((m: ToCard, sender) => {
    if (sender.id !== chrome.runtime.id) return;
    if ("view" in m) {
      if (m.app) card.classList.add("app");
      if (m.sized !== undefined) card.classList.toggle("sized", m.sized);
      if (m.place) {
        at = m.place;
        solid.value = String(at.solid);
      } else if (!host.isConnected) solid.value = String(at.solid);
      told(!!m.app, m.others);
      draw(m.view);
      if (host.isConnected) return;
      document.documentElement.append(host);
      spin();
      settle();
    } else if ("ask" in m) {
      if (m.ask === "end" || !lets.hidden) question(m.ask);
    } else if ("clear" in m) host.style.visibility = m.clear ? "hidden" : "visible";
    else {
      outside?.close();
      host.remove();
      was = "";
      kept = [];
      shown = newest = null;
    }
  });
})();
