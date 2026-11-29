"use client";

import type { Frame, Shape } from "@/content/design-scene";

/*
 * Draws one screen of a design scene as SVG. Used by the studio's canvas, the prototype player and the review page,
 * so a design looks the same everywhere. Text wraps inside its box (foreignObject).
 */

export function ShapeSvg({ s, onPointerDown }: { s: Shape; onPointerDown?: (e: React.PointerEvent) => void }) {
  if (s.hidden) return null;
  const common = {
    opacity: s.opacity,
    onPointerDown,
    "data-shape": s.id,
    style: { cursor: onPointerDown ? (s.locked ? "default" : "move") : undefined },
  } as const;
  const stroke = s.stroke === "transparent" || s.strokeWidth === 0 ? "none" : s.stroke;
  const textBox = (content: string, color: string, center: boolean, muted = false) => (
    <foreignObject x={s.x} y={s.y} width={s.w} height={s.h} style={{ pointerEvents: "none" }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: center ? "center" : "flex-start",
          justifyContent: s.align === "center" || center ? "center" : s.align === "right" ? "flex-end" : "flex-start",
          textAlign: s.align,
          padding: center ? "0 10px" : 0,
          boxSizing: "border-box",
          color,
          opacity: muted ? 0.55 : 1,
          font: `${s.fontWeight} ${s.fontSize}px/1.3 system-ui, -apple-system, sans-serif`,
          overflow: "hidden",
          wordBreak: "break-word",
          whiteSpace: "pre-wrap",
        }}
      >
        {content}
      </div>
    </foreignObject>
  );
  switch (s.kind) {
    case "rect":
      return (
        <rect
          {...common}
          x={s.x}
          y={s.y}
          width={s.w}
          height={s.h}
          rx={s.radius}
          fill={s.fill}
          stroke={stroke}
          strokeWidth={s.strokeWidth}
        />
      );
    case "ellipse":
      return (
        <ellipse
          {...common}
          cx={s.x + s.w / 2}
          cy={s.y + s.h / 2}
          rx={s.w / 2}
          ry={s.h / 2}
          fill={s.fill}
          stroke={stroke}
          strokeWidth={s.strokeWidth}
        />
      );
    case "line":
      return (
        <g {...common}>
          <line
            x1={s.x}
            y1={s.y}
            x2={s.x + s.w}
            y2={s.y + s.h}
            stroke={s.stroke === "transparent" ? s.fill : s.stroke}
            strokeWidth={Math.max(1, s.strokeWidth || 2)}
            strokeLinecap="round"
          />
          <line x1={s.x} y1={s.y} x2={s.x + s.w} y2={s.y + s.h} stroke="transparent" strokeWidth={14} />
        </g>
      );
    case "text":
      return (
        <g {...common}>
          <rect
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            fill={s.fill === "transparent" ? "transparent" : s.fill}
            rx={s.radius}
          />
          {textBox(s.text || "Text", s.color, false)}
        </g>
      );
    case "button":
      return (
        <g {...common}>
          <rect
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            rx={s.radius}
            fill={s.fill}
            stroke={stroke}
            strokeWidth={s.strokeWidth}
          />
          {textBox(s.text || "Button", s.color, true)}
        </g>
      );
    case "input":
      return (
        <g {...common}>
          <rect
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            rx={s.radius}
            fill={s.fill}
            stroke={stroke === "none" ? "#94a3b8" : stroke}
            strokeWidth={Math.max(1, s.strokeWidth)}
          />
          <foreignObject
            x={s.x + 12}
            y={s.y}
            width={Math.max(1, s.w - 24)}
            height={s.h}
            style={{ pointerEvents: "none" }}
          >
            <div
              style={{
                height: "100%",
                display: "flex",
                alignItems: "center",
                color: s.color,
                opacity: 0.55,
                font: `400 ${s.fontSize}px/1.3 system-ui, sans-serif`,
                overflow: "hidden",
                whiteSpace: "nowrap",
              }}
            >
              {s.text || "Placeholder"}
            </div>
          </foreignObject>
        </g>
      );
    case "image":
      return (
        <g {...common}>
          <rect
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            rx={s.radius}
            fill={s.fill === "#e8eef9" ? "#dbe3f1" : s.fill}
          />
          <path
            d={`M${s.x + s.w * 0.2} ${s.y + s.h * 0.75} L${s.x + s.w * 0.42} ${s.y + s.h * 0.45} L${s.x + s.w * 0.58} ${s.y + s.h * 0.62} L${s.x + s.w * 0.68} ${s.y + s.h * 0.52} L${s.x + s.w * 0.82} ${s.y + s.h * 0.75} Z`}
            fill="#94a3b8"
            style={{ pointerEvents: "none" }}
          />
          <circle
            cx={s.x + s.w * 0.68}
            cy={s.y + s.h * 0.3}
            r={Math.min(s.w, s.h) * 0.07}
            fill="#94a3b8"
            style={{ pointerEvents: "none" }}
          />
        </g>
      );
  }
}

/** A whole screen: its background and its shapes in layer order (first is at the back). */
export function FrameSvg({
  frame,
  shapes,
  className,
  children,
  svgRef,
  onBackground,
  shapeHandler,
  onPointerMove,
  onPointerUp,
}: {
  onPointerMove?: (e: React.PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: React.PointerEvent<SVGSVGElement>) => void;
  frame: Frame;
  shapes: Shape[];
  className?: string;
  children?: React.ReactNode;
  svgRef?: React.Ref<SVGSVGElement>;
  onBackground?: (e: React.PointerEvent<SVGRectElement>) => void;
  shapeHandler?: (s: Shape) => ((e: React.PointerEvent) => void) | undefined;
}) {
  return (
    <svg
      ref={svgRef}
      className={className}
      viewBox={`0 0 ${frame.w} ${frame.h}`}
      role="img"
      aria-label={`${frame.name}, ${shapes.filter((s) => !s.hidden).length} items`}
      style={{ touchAction: "none" }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <rect x={0} y={0} width={frame.w} height={frame.h} fill={frame.fill} onPointerDown={onBackground} />
      {shapes.map((s) => (
        <ShapeSvg key={s.id} s={s} onPointerDown={shapeHandler?.(s)} />
      ))}
      {children}
    </svg>
  );
}
