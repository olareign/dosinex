"use client";

import Image from "next/image";
import { useRef, useState } from "react";

export type Quote = { text: string; name: string; role: string; photo: string; sample?: boolean };

export function Quotes({ quotes }: { quotes: Quote[] }) {
  const rail = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const slides = () => [...rail.current!.children] as HTMLElement[];
  const middle = (e: HTMLElement) => e.offsetLeft + e.clientWidth / 2;
  const to = (n: number) => {
    const slide = slides()[(n + quotes.length) % quotes.length];
    rail.current!.scrollTo({
      left: middle(slide) - rail.current!.clientWidth / 2,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };
  return (
    <div className="x">
      <div
        className="sl"
        ref={rail}
        tabIndex={0}
        role="group"
        aria-label="Quotes. Use the left and right arrow keys."
        onScroll={() => {
          const centre = rail.current!.scrollLeft + rail.current!.clientWidth / 2;
          const far = slides().map((s) => Math.abs(middle(s) - centre));
          setAt(far.indexOf(Math.min(...far)));
        }}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          to(at + step);
        }}
      >
        {quotes.map((q, i) => (
          <figure key={q.text} className={i === at ? "on" : undefined} aria-label={`${i + 1} of ${quotes.length}`}>
            <div className="pt">
              <Image src={q.photo} alt="" fill sizes="(max-width: 640px) 100vw, 400px" draggable={false} />
            </div>
            <div className="qt">
              {q.sample && <span className="t">Sample</span>}
              <svg className="qm" viewBox="0 0 54 40" fill="currentColor" aria-hidden="true">
                <path d="M0 40V22C0 9 7 1 21 0v9c-6 1-9 5-9 11h9v20zM32 40V22C32 9 39 1 53 0v9c-6 1-9 5-9 11h9v20z" />
              </svg>
              <blockquote>{q.text}</blockquote>
              <figcaption>
                <b>{q.name}</b>
                <span className="m">{q.role}</span>
              </figcaption>
            </div>
          </figure>
        ))}
      </div>
      <div className="ctl">
        <button type="button" className="b" aria-label="Previous quote" onClick={() => to(at - 1)}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className="dots">
          {quotes.map((q, i) => (
            <button
              type="button"
              key={q.text}
              aria-label={`Quote ${i + 1}`}
              aria-current={i === at || undefined}
              onClick={() => to(i)}
            >
              <i />
            </button>
          ))}
        </div>
        <button type="button" className="b" aria-label="Next quote" onClick={() => to(at + 1)}>
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
