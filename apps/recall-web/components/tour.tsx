"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Ico } from "./site/pic";
import "./tour.css";

const STEPS = [
  {
    at: "add",
    title: "Add your work history",
    text: "Upload a CV, or paste what your AI app knows about your work.",
  },
  {
    at: "memory",
    title: "Check your memory",
    text: "Recall sorts your history into items here. Keep the ones that are right, because only those are used.",
  },
  {
    at: "practice",
    title: "Practise your answers",
    text: "Answer likely questions out loud. Recall says what worked and picks one thing to change.",
  },
  {
    at: "live",
    title: "Get help on a call",
    text: "Start here when a call begins. Recall listens for questions and shows reminders from your stories.",
  },
  {
    at: "pass",
    title: "Your pass",
    text: "Real calls need a pass. Buy one here, and see how many hours you have left.",
  },
] as const;
type Step = { at: string; title: string; text: string };
/** Pages every person has, which a phone keeps under More. */
const UNDER_MORE = ["memory", "practice"];

export const TOUR_KEY = "recall-shown-around";
let open = false;
const listeners = new Set<() => void>();
const put = (to: boolean) => {
  open = to;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
/** From the account menu, for anyone who wants to see it again. */
export const showAround = () => put(true);

/** On the home page of someone with nothing in Recall yet: it opens by itself, once on this device. */
export function NewHere() {
  useEffect(() => {
    try {
      if (localStorage.getItem(TOUR_KEY)) return;
    } catch {
      // Without storage it could not be remembered, and would come back on every visit.
      return;
    }
    put(true);
  }, []);
  return null;
}

/** Each stop's title takes the focus once, when its card arrives, so it is read out. */
const focused = (title: HTMLHeadingElement | null) => title?.focus();

/** The menu is drawn twice, for a computer and for a phone. The one on screen counts. */
const target = (at: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${at}"]`)].find(
    (e) => e.checkVisibility({ visibilityProperty: true }) && e.offsetWidth > 0,
  );
/** False on the server, where there is no window. */
const phone = () => typeof window !== "undefined" && window.innerWidth < 700;

/** A welcome, then a walk along the menu: everything is blurred except the one button being explained. */
export function Tour({ name }: { name: string }) {
  const shown = useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
  const router = useRouter();
  const path = usePathname();
  const box = useRef<HTMLDialogElement>(null);
  /** Null is the welcome. */
  const [at, setAt] = useState<number | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [spot, setSpot] = useState<DOMRect | null>(null);
  const step = at === null ? undefined : steps[at];

  const close = useCallback(() => {
    try {
      localStorage.setItem(TOUR_KEY, "yes");
    } catch {
      // Nothing to remember it with; it stays closed until the page is opened again.
    }
    put(false);
    setAt(null);
    setSpot(null);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const dialog = box.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [shown]);
  useEffect(() => {
    if (!shown || !step) return;
    const el = target(step.at);
    el?.scrollIntoView({ block: phone() ? "center" : "nearest" });
    const measure = () => setSpot(target(step.at)?.getBoundingClientRect() ?? null);
    measure();
    // The page may still be easing in, turning or scrolling under the highlight.
    const moves = ["animationend", "transitionend", "scroll", "resize"] as const;
    moves.forEach((m) => addEventListener(m, measure, true));
    return () => moves.forEach((m) => removeEventListener(m, measure, true));
  }, [shown, step]);

  const begin = () => {
    // A step whose button is not on this page, such as passes while none are sold, is left out.
    const here = STEPS.flatMap((s): Step[] => {
      if (target(s.at)) return [s];
      if (!UNDER_MORE.includes(s.at) || !target("more")) return [];
      return [{ ...s, at: "more", text: `${s.text} You find it under More.` }];
    });
    if (!here.length) return close();
    setSteps(here);
    setAt(0);
  };
  const last = at === steps.length - 1;
  const edge = phone() ? 2 : 6;
  return (
    <dialog
      ref={box}
      className="tour"
      data-step={step ? "" : undefined}
      aria-labelledby="tour-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {shown && !step && (
        <div className="welcome">
          <Image src="/site/hero.jpg" alt="" width={420} height={526} sizes="420px" />
          <div>
            <h2 id="tour-title">Welcome to Recall, {name}</h2>
            <p className="mut">It keeps your work history and reminds you of it during interviews and calls.</p>
            <ol>
              <li>
                <Ico name="document-text-48" /> Add your work history
              </li>
              <li>
                <Ico name="mic-48" /> Practise your answers
              </li>
              <li>
                <Ico name="headset-48" /> Get reminders on a call
              </li>
            </ol>
            <div className="btns">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  if (path !== "/home") router.push("/home");
                  begin();
                }}
              >
                Show me around
              </button>
              <button type="button" className="btn bare" onClick={close}>
                Skip
              </button>
            </div>
          </div>
        </div>
      )}
      {shown && step && spot && (
        <>
          {/* Four blurred panels leave a clear window around the button. */}
          <i style={{ inset: "0 0 auto", height: Math.max(0, spot.top - edge) }} />
          <i style={{ inset: `${spot.bottom + edge}px 0 0` }} />
          <i
            style={{
              top: spot.top - edge,
              height: spot.height + edge * 2,
              left: 0,
              width: Math.max(0, spot.left - edge),
            }}
          />
          <i style={{ top: spot.top - edge, height: spot.height + edge * 2, left: spot.right + edge, right: 0 }} />
          <b
            style={{
              top: spot.top - edge,
              left: spot.left - edge,
              width: spot.width + edge * 2,
              height: spot.height + edge * 2,
            }}
          />
          <div className="tour-card" style={place(spot, edge)} key={step.title}>
            <h2 id="tour-title" ref={focused} tabIndex={-1}>
              {step.title}
            </h2>
            <p className="mut">{step.text}</p>
            <div className="tour-foot">
              <span className="dots" role="img" aria-label={`Step ${at! + 1} of ${steps.length}`}>
                {steps.map((s, i) => (
                  <u key={s.title} data-on={i === at || undefined} />
                ))}
              </span>
              <button type="button" className="btn bare" onClick={at ? () => setAt(at - 1) : close}>
                {at ? "Back" : "Skip"}
              </button>
              <button type="button" className="btn primary" onClick={() => (last ? close() : setAt(at! + 1))}>
                {last ? "Start" : "Next"}
              </button>
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}

/** Beside the button when there is room, otherwise above or below it, and always inside the screen. */
function place(spot: DOMRect, edge: number): React.CSSProperties {
  const width = Math.min(350, innerWidth - 24);
  const gap = edge + 14;
  if (spot.right < 340 && innerWidth > spot.right + gap + width)
    return spot.top > innerHeight / 2
      ? { width, left: spot.right + gap, bottom: Math.max(12, innerHeight - spot.bottom - edge) }
      : { width, left: spot.right + gap, top: Math.max(12, spot.top - edge) };
  const left = Math.min(Math.max(12, spot.left - edge), innerWidth - width - 12);
  return spot.top > innerHeight / 2
    ? { width, left, bottom: innerHeight - spot.top + gap }
    : { width, left, top: spot.bottom + gap };
}
