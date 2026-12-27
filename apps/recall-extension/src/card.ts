import type { CardPress, CardView } from "@dosinex/recall/extension";
import type { FromCard, Others, ToCard } from "./live";
import type { CardPlace } from "./store";

/*
 * The answer card, on top of the page with the call. It shows what Recall answered and never what was said. It only adds
 * itself to the page and reads nothing from it. It runs as a plain script, so it is one function and imports only types.
 */
(() => {
  const here = window as Window & { recallCard?: true };
  if (here.recallCard) return;
  here.recallCard = true;

  const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.c{--a:.7;display:flex;flex-direction:column;width:min(380px,calc(100vw - 24px));max-height:min(460px,calc(100vh - 24px));border-radius:18px;
 background:rgb(20 16 50 / var(--a));border:1px solid rgb(255 255 255 / 22%);color:#fff;font:400 15px/1.5 system-ui,sans-serif;
 text-shadow:0 0 2px #100c2c,0 0 4px #100c2c,0 0 7px #100c2c;overflow:hidden;
 backdrop-filter:blur(calc(var(--a) * 18px))}
.c.out{--a:1;width:100%;max-height:none;height:100vh;border:0;border-radius:0}
.bar{display:flex;align-items:center;gap:4px;padding:6px;cursor:grab;touch-action:none;user-select:none}
.bar:active{cursor:grabbing}.out .bar{cursor:default}
.grip{flex:1;min-width:0;text-align:left;display:flex;align-items:center;gap:8px;cursor:inherit}
.dot{width:8px;height:8px;border-radius:50%;background:#ff6b5e;flex:none}.paused .dot{background:#b2b2d2}
button{all:unset;box-sizing:border-box;cursor:pointer;min-height:36px;padding:6px 10px;border-radius:10px;font-size:13px;text-align:center}
button:hover{background:rgb(255 255 255 / 14%)}
button:focus-visible,input:focus-visible{outline:2px solid #b9a8ff;outline-offset:-2px}
.b{padding:2px 16px 12px;overflow:auto;flex:1;overflow-wrap:anywhere}
p{margin:0 0 8px}.q{color:#ece7ff;font-size:13.5px}.n{color:#fcd34d}.m{font-size:12.5px;color:#ece7ff}
ul{margin:0 0 8px;padding:0 0 0 18px}li{font-size:18px;line-height:1.35;margin-bottom:6px}
pre{margin:0 0 8px;padding:10px;border-radius:10px;background:rgb(0 0 0 / 45%);font:13px/1.45 ui-monospace,monospace;overflow:auto;white-space:pre}
.l{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}.l button{background:rgb(66 58 120 / 80%);min-height:32px;padding:4px 10px}
.l button[aria-pressed=true]{background:#5a31f4;font-weight:600}.l button:disabled{opacity:.55;cursor:default}
.t{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;padding:10px 16px 14px;border-top:1px solid rgb(255 255 255 / 16%)}
.t button{background:rgb(66 58 120 / 80%);min-height:40px;padding:6px 4px}.t .p{background:#5a31f4}.t .e{background:#b42318}
label{display:flex;align-items:center;gap:10px;padding:0 16px 10px;font-size:12.5px}input{flex:1;accent-color:#b9a8ff;min-height:24px}
.w{margin:0;padding:0 16px 8px;font-size:12.5px;line-height:1.4;color:#ece7ff}.w.see{color:#fcd34d}
.s{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 16px;border-radius:0;font-size:14px;text-align:left;min-height:40px}
.s i{width:40px;height:24px;border-radius:12px;background:#77728f;position:relative;flex:none}
.s i::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff}
.s[aria-checked=true] i{background:#7c5cff}.s[aria-checked=true] i::after{left:19px}
.a{padding:6px 16px 16px}.a h2{margin:0 0 8px;font-size:17px;font-weight:600;line-height:1.35}.a p{margin:0 0 14px}
.a div{display:grid;grid-template-columns:1fr 1fr;gap:8px}.a button{min-height:44px;background:rgb(66 58 120 / 80%)}.a .p{background:#5a31f4}
.ending{--a:1!important}.asking .less,.asking .s,.asking .w,.asking .b,.asking .t,.asking label{display:none}
.small .b,.small .t,.small label,.small .s,.small .w{display:none}.out label,.out .go,.out .less{display:none}
.app{width:380px;max-height:540px;backdrop-filter:none}.app .bar,.app .grip{app-region:drag}.app .less{app-region:no-drag}.app .go{display:none}
.z{display:none}.app .z{display:block;position:absolute;right:0;bottom:0;width:24px;height:24px;min-height:0;padding:0;border-radius:0;cursor:nwse-resize;touch-action:none;app-region:no-drag}
.app .z::after{content:"";position:absolute;right:5px;bottom:5px;width:9px;height:9px;border:solid rgb(255 255 255 / 65%);border-width:0 2px 2px 0;border-radius:0 0 5px}
.app{position:relative}.app.small .z,.asking .z{display:none}
.app.sized:not(.small){width:calc(100vw - 24px);height:calc(100vh - 24px);max-height:none}.app.sized.small{width:calc(100vw - 24px)}
.app.sized.low>label{display:none}.app.sized .b{min-height:60px}
[hidden]{display:none!important}`;

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    n.textContent = text;
    return n;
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
  grip.append(make("span", "dot"), status);
  const go = make("button", "go", "Float outside");
  go.title = "Keep this card above your other apps";
  const less = make("button", "less", "Make small");
  bar.append(grip, go, less);
  const body = make("div", "b");
  body.setAttribute("aria-live", "polite");
  const tools = make("div", "t");
  const tool = (what: CardPress, text: string, cls = "", job: () => void = () => send({ card: what })) => {
    const b = make("button", cls, text);
    press(b, job);
    tools.append(b);
    return b;
  };
  tool("help", "Help me", "p");
  const shot = tool("shot", "Screenshot");
  const pause = tool("pause", "Pause");
  // A web page asks for itself. The app asks here, where a shared screen does not show it.
  const end = tool("end", "End", "e", () => (card.classList.contains("app") ? question("end") : send({ card: "end" })));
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
      why: "Recall stops listening and writes your feedback. Cancel brings your card back.",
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
  card.append(bar, lets, who, ask, body, fade, tools, corner);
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
    less.textContent = small ? "Show" : "Make small";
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
      .requestWindow({ width: 380, height: 420 })
      .then((w) => {
        const style = new w.CSSStyleSheet();
        style.replaceSync(`body{margin:0;background:#141032}${CSS}`);
        w.document.adoptedStyleSheets = [style];
        w.document.title = "Recall";
        outside = w;
        card.classList.remove("small");
        less.textContent = "Make small";
        card.classList.add("out");
        w.document.body.append(card);
        w.addEventListener("pagehide", home);
      })
      .catch((err: unknown) => {
        // Some call sites do not allow such a window. The card on the page carries on.
        console.warn("[recall] no window:", err instanceof Error ? err.name : "unknown");
        go.textContent = "Not on this site";
      });
  });

  let was = "";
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
          b.disabled = v.turning !== "";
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
  const draw = (v: CardView) => {
    card.classList.toggle("paused", v.state === "paused");
    status.textContent = `${v.state === "paused" ? "Paused" : "Listening"}, ${v.clock}`;
    pause.textContent = v.state === "paused" ? "Carry on" : "Pause";
    shot.hidden = !v.shots;
    // Drawn again only when it changed, so reading and scrolling are not disturbed every second.
    const now = JSON.stringify({ ...v, clock: "" });
    if (now === was) return;
    was = now;
    const parts: HTMLElement[] = [];
    if (v.note) parts.push(make("p", "n", v.note));
    if (v.asked) parts.push(make("p", "q", v.asked));
    if (v.points.length) {
      const list = make("ul");
      list.append(...v.points.map((p) => make("li", "", p)));
      parts.push(list);
    }
    if (v.code) {
      if (v.langs.length) parts.push(languages(v));
      parts.push(make("pre", "", v.code));
    }
    if (v.say) parts.push(make("p", "", v.say));
    if (v.basis) parts.push(make("p", "m", v.basis));
    if (v.writing && !v.points.length) parts.push(make("p", "", "Writing your answer"));
    if (!parts.length) parts.push(make("p", "", "Listening for a question. The answer shows here."));
    body.replaceChildren(...parts);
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
      settle();
    } else if ("ask" in m) {
      if (m.ask === "end" || !lets.hidden) question(m.ask);
    } else if ("clear" in m) host.style.visibility = m.clear ? "hidden" : "visible";
    else {
      outside?.close();
      host.remove();
      was = "";
    }
  });
})();
