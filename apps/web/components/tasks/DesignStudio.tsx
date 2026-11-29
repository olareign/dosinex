"use client";

import {
  ArrowDown,
  ArrowUp,
  Circle,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  MousePointer2,
  Pencil,
  Play,
  Plus,
  RectangleHorizontal,
  Redo2,
  Slash,
  Square,
  TextCursorInput,
  Trash2,
  Type,
  Undo2,
  Unlock,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  blankScene,
  DEVICES,
  tidyLinks,
  type DesignConfig,
  type Frame,
  type Scene,
  type Shape,
  type ShapeKind,
} from "@/content/design-scene";
import { FrameSvg } from "./SceneSvg";

/*
 * The design studio (canvas B4b). Screens across the top, tools on the left of the canvas, layers and properties at
 * the side. Draw by dragging, move and resize with the handles, nudge with the arrow keys, undo with Ctrl/Cmd+Z.
 * "Play" turns the screens into a clickable prototype: a shape with a link opens its screen. Everything is a small
 * JSON scene (content/design-scene.ts); there is no upload and no drawing outside the screens.
 */

type Tool = "select" | ShapeKind;
const TOOLS: { t: Tool; label: string; key: string; icon: React.ReactNode }[] = [
  { t: "select", label: "Select and move", key: "V", icon: <MousePointer2 size={16} /> },
  { t: "rect", label: "Rectangle", key: "R", icon: <Square size={16} /> },
  { t: "ellipse", label: "Ellipse", key: "O", icon: <Circle size={16} /> },
  { t: "text", label: "Text", key: "T", icon: <Type size={16} /> },
  { t: "button", label: "Button", key: "B", icon: <RectangleHorizontal size={16} /> },
  { t: "input", label: "Input field", key: "I", icon: <TextCursorInput size={16} /> },
  { t: "image", label: "Image placeholder", key: "M", icon: <ImageIcon size={16} /> },
  { t: "line", label: "Line", key: "L", icon: <Slash size={16} /> },
];

const DEFAULTS: Record<ShapeKind, Partial<Shape> & { w: number; h: number }> = {
  rect: { w: 160, h: 100, fill: "#e8eef9", radius: 12 },
  ellipse: { w: 80, h: 80, fill: "#c7d2fe" },
  text: { w: 220, h: 32, fill: "transparent", text: "Heading", fontSize: 22, fontWeight: 700 },
  button: {
    w: 200,
    h: 48,
    fill: "#4338ca",
    color: "#ffffff",
    radius: 12,
    text: "Continue",
    fontWeight: 600,
    align: "center",
  },
  input: {
    w: 300,
    h: 48,
    fill: "#ffffff",
    stroke: "#94a3b8",
    strokeWidth: 1,
    radius: 10,
    text: "Email address",
    color: "#111827",
  },
  image: { w: 300, h: 180, fill: "#dbe3f1", radius: 12 },
  line: { w: 200, h: 1, fill: "#94a3b8", stroke: "#94a3b8", strokeWidth: 2 },
};

const snap = (n: number) => Math.round(n / 4) * 4;
let counter = 0;
const newId = (p: string) => `${p}${Date.now().toString(36)}${(counter++).toString(36)}`;

function makeShape(kind: ShapeKind, frame: string, x: number, y: number, w?: number, h?: number): Shape {
  const d = DEFAULTS[kind];
  return {
    id: newId("s"),
    frame,
    kind,
    name: "",
    x: snap(x),
    y: snap(y),
    w: Math.max(kind === "line" ? 1 : 8, snap(w ?? d.w)),
    h: Math.max(1, snap(h ?? d.h)),
    fill: d.fill ?? "#e8eef9",
    stroke: d.stroke ?? "transparent",
    strokeWidth: d.strokeWidth ?? 0,
    radius: d.radius ?? 0,
    opacity: 1,
    text: d.text ?? "",
    fontSize: d.fontSize ?? 16,
    fontWeight: d.fontWeight ?? 400,
    align: d.align ?? "left",
    color: d.color ?? "#111827",
    hidden: false,
    locked: false,
    link: "",
  };
}

const label = (s: Shape) => s.name || (s.text ? `${s.kind}: ${s.text}` : s.kind[0]!.toUpperCase() + s.kind.slice(1));

type Drag =
  | { mode: "draw"; id: string; x0: number; y0: number }
  | { mode: "move"; id: string; dx: number; dy: number; moved: boolean }
  | { mode: "resize"; id: string; corner: "nw" | "ne" | "sw" | "se"; start: Shape; x0: number; y0: number };

export function DesignStudio({
  config,
  value,
  onChange,
  readOnly = false,
}: {
  config: Pick<DesignConfig, "device" | "maxFrames">;
  value: Scene | null;
  onChange?: (s: Scene) => void;
  readOnly?: boolean;
}) {
  const scene = value ?? blankScene(config.device);
  const [frameId, setFrameId] = useState(scene.frames[0]!.id);
  const frame = scene.frames.find((f) => f.id === frameId) ?? scene.frames[0]!;
  const [tool, setTool] = useState<Tool>("select");
  const [sel, setSel] = useState<string | null>(null);
  const [play, setPlay] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const past = useRef<Scene[]>([]);
  const future = useRef<Scene[]>([]);
  // How deep the undo and redo stacks are, as state, so the buttons enable and disable on time.
  const [depth, setDepth] = useState({ past: 0, future: 0 });
  const sync = () => setDepth({ past: past.current.length, future: future.current.length });

  const shapes = scene.shapes.filter((s) => s.frame === frame.id);
  const selected = scene.shapes.find((s) => s.id === sel) ?? null;

  /** Every change goes through here, so undo always has the step before it. */
  const commit = useCallback(
    (next: Scene, record = true) => {
      if (readOnly || !onChange) return;
      if (record) {
        past.current = [...past.current.slice(-49), scene];
        future.current = [];
        setDepth({ past: past.current.length, future: 0 });
      }
      onChange(tidyLinks(next));
    },
    [onChange, readOnly, scene],
  );
  const patch = (id: string, p: Partial<Shape>, record = true) =>
    commit({ ...scene, shapes: scene.shapes.map((s) => (s.id === id ? { ...s, ...p } : s)) }, record);
  const remove = (id: string) => {
    commit({ ...scene, shapes: scene.shapes.filter((s) => s.id !== id) });
    setSel(null);
  };
  const duplicate = (id: string) => {
    const s = scene.shapes.find((x) => x.id === id);
    if (!s) return;
    const copy = { ...s, id: newId("s"), x: s.x + 16, y: s.y + 16 };
    commit({ ...scene, shapes: [...scene.shapes, copy] });
    setSel(copy.id);
  };
  const reorder = (id: string, dir: 1 | -1) => {
    const list = [...scene.shapes];
    const i = list.findIndex((s) => s.id === id);
    // Find the next shape on the same screen in that direction and swap with it.
    let j = i + dir;
    while (j >= 0 && j < list.length && list[j]!.frame !== list[i]!.frame) j += dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    commit({ ...scene, shapes: list });
  };
  const undo = () => {
    const prev = past.current.pop();
    if (!prev || !onChange) return;
    future.current.push(scene);
    sync();
    onChange(prev);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next || !onChange) return;
    past.current.push(scene);
    sync();
    onChange(next);
  };

  const addFrame = () => {
    if (scene.frames.length >= config.maxFrames) return;
    const d = DEVICES[config.device];
    const f: Frame = { id: newId("f"), name: `Screen ${scene.frames.length + 1}`, w: d.w, h: d.h, fill: "#ffffff" };
    commit({ ...scene, frames: [...scene.frames, f] });
    setFrameId(f.id);
    setSel(null);
  };
  const removeFrame = (id: string) => {
    if (scene.frames.length <= 1) return;
    commit({ frames: scene.frames.filter((f) => f.id !== id), shapes: scene.shapes.filter((s) => s.frame !== id) });
    setFrameId(scene.frames.find((f) => f.id !== id)!.id);
    setSel(null);
  };

  // ── Pointer work on the canvas ──
  const point = (e: React.PointerEvent | PointerEvent) => {
    const el = svg.current!;
    const m = el.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const onBackground = (e: React.PointerEvent) => {
    if (readOnly) return;
    if (tool === "select") {
      setSel(null);
      return;
    }
    const p = point(e);
    const s = makeShape(tool, frame.id, p.x, p.y, 1, tool === "line" ? 1 : 1);
    past.current = [...past.current.slice(-49), scene];
    future.current = [];
    sync();
    onChange?.({ ...scene, shapes: [...scene.shapes, s] });
    drag.current = { mode: "draw", id: s.id, x0: p.x, y0: p.y };
    setSel(s.id);
    svg.current?.setPointerCapture(e.pointerId);
  };
  const onShape = (s: Shape) =>
    readOnly
      ? undefined
      : (e: React.PointerEvent) => {
          e.stopPropagation();
          if (tool !== "select") return onBackground(e);
          setSel(s.id);
          if (s.locked) return;
          const p = point(e);
          drag.current = { mode: "move", id: s.id, dx: p.x - s.x, dy: p.y - s.y, moved: false };
          svg.current?.setPointerCapture(e.pointerId);
        };
  const onHandle = (corner: "nw" | "ne" | "sw" | "se") => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (!selected || selected.locked) return;
    const p = point(e);
    drag.current = { mode: "resize", id: selected.id, corner, start: selected, x0: p.x, y0: p.y };
    svg.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(e);
    if (d.mode === "draw") {
      const kind = scene.shapes.find((s) => s.id === d.id)?.kind;
      const w = p.x - d.x0;
      const h = p.y - d.y0;
      if (kind === "line")
        patch(
          d.id,
          { x: snap(d.x0), y: snap(d.y0), w: Math.max(1, snap(Math.abs(w))), h: Math.max(1, snap(Math.abs(h))) },
          false,
        );
      else
        patch(
          d.id,
          {
            x: snap(Math.min(p.x, d.x0)),
            y: snap(Math.min(p.y, d.y0)),
            w: Math.max(8, snap(Math.abs(w))),
            h: Math.max(8, snap(Math.abs(h))),
          },
          false,
        );
    } else if (d.mode === "move") {
      if (!d.moved) {
        past.current = [...past.current.slice(-49), scene];
        future.current = [];
        sync();
        d.moved = true;
      }
      patch(d.id, { x: snap(p.x - d.dx), y: snap(p.y - d.dy) }, false);
    } else {
      const s = d.start;
      const dx = p.x - d.x0;
      const dy = p.y - d.y0;
      let { x, y, w, h } = s;
      if (d.corner.includes("e")) w = s.w + dx;
      if (d.corner.includes("s")) h = s.h + dy;
      if (d.corner.includes("w")) {
        x = s.x + dx;
        w = s.w - dx;
      }
      if (d.corner.includes("n")) {
        y = s.y + dy;
        h = s.h - dy;
      }
      patch(
        d.id,
        { x: snap(x), y: snap(y), w: Math.max(8, snap(w)), h: Math.max(s.kind === "line" ? 1 : 8, snap(h)) },
        false,
      );
    }
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.mode === "draw") {
      // A click without a drag places the shape at its usual size.
      const s = scene.shapes.find((x) => x.id === d.id);
      if (s && s.w <= 8 && s.h <= 8) {
        const k = DEFAULTS[s.kind];
        patch(s.id, { w: k.w, h: k.h }, false);
      }
      setTool("select");
    }
  };

  // ── Keys ──
  useEffect(() => {
    if (readOnly || play) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable], .cm-editor")) return;
      if (!t.closest(".ds")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "d" && sel) {
        e.preventDefault();
        duplicate(sel);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && sel) {
        e.preventDefault();
        remove(sel);
        return;
      }
      if (e.key === "Escape") return setSel(null);
      if (sel && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const s = scene.shapes.find((x) => x.id === sel);
        if (!s || s.locked) return;
        const step = e.shiftKey ? 10 : 1;
        patch(sel, {
          x: s.x + (e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0),
          y: s.y + (e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0),
        });
        return;
      }
      const tl = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (tl && !mod) setTool(tl.t);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ── Prototype player ──
  if (play) {
    const pf = scene.frames.find((f) => f.id === play) ?? scene.frames[0]!;
    const ps = scene.shapes.filter((s) => s.frame === pf.id);
    return (
      <div className="ds ds--play">
        <div className="tk-bar">
          <b className="tk-fine">Prototype · {pf.name}</b>
          <span className="tk-fine tk-dim">Tap anything with a link to move between screens.</span>
          <span style={{ flex: 1 }} />
          <button type="button" className="sp-btn sp-btn--ghost" onClick={() => setPlay(null)}>
            <Pencil size={15} aria-hidden="true" /> {readOnly ? "Close the prototype" : "Back to editing"}
          </button>
        </div>
        <div className="ds-stage">
          <FrameSvg
            frame={pf}
            shapes={ps}
            className="ds-frame"
            shapeHandler={(s) => (s.link ? () => setPlay(s.link) : undefined)}
          >
            {ps
              .filter((s) => s.link && !s.hidden)
              .map((s) => (
                <rect
                  key={s.id}
                  className="ds-hot"
                  x={s.x}
                  y={s.y}
                  width={s.w}
                  height={s.h}
                  rx={6}
                  onClick={() => setPlay(s.link)}
                />
              ))}
          </FrameSvg>
        </div>
      </div>
    );
  }

  const H = 10; // handle size in scene units, scaled with the frame
  return (
    <div className="ds">
      <div className="ds-screens" role="tablist" aria-label="Screens">
        {scene.frames.map((f) =>
          renaming === f.id && !readOnly ? (
            <input
              key={f.id}
              className="ds-rename"
              defaultValue={f.name}
              autoFocus
              maxLength={40}
              aria-label="Screen name"
              placeholder="Screen name"
              onBlur={(e) => {
                const name = e.target.value.trim() || f.name;
                commit({ ...scene, frames: scene.frames.map((x) => (x.id === f.id ? { ...x, name } : x)) });
                setRenaming(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={f.id === frame.id}
              onClick={() => {
                setFrameId(f.id);
                setSel(null);
              }}
              onDoubleClick={() => setRenaming(f.id)}
              title={readOnly ? f.name : "Double-click to rename"}
            >
              {f.name}
            </button>
          ),
        )}
        {!readOnly && scene.frames.length < config.maxFrames && (
          <button type="button" className="ds-add" onClick={addFrame}>
            <Plus size={14} aria-hidden="true" /> Screen
          </button>
        )}
        <span style={{ flex: 1 }} />
        {!readOnly && (
          <>
            <button type="button" className="tk-icon" onClick={undo} aria-label="Undo" disabled={!depth.past}>
              <Undo2 size={15} />
            </button>
            <button type="button" className="tk-icon" onClick={redo} aria-label="Redo" disabled={!depth.future}>
              <Redo2 size={15} />
            </button>
          </>
        )}
        <button type="button" className="sp-btn sp-btn--ghost ds-play" onClick={() => setPlay(frame.id)}>
          <Play size={15} aria-hidden="true" /> Play
        </button>
      </div>

      <div className={`ds-body${readOnly ? " ds-body--ro" : ""}`}>
        {!readOnly && (
          <div className="ds-tools" role="toolbar" aria-label="Tools" aria-orientation="vertical">
            {TOOLS.map((x) => (
              <button
                key={x.t}
                type="button"
                aria-pressed={tool === x.t}
                title={`${x.label} (${x.key})`}
                aria-label={x.label}
                onClick={() => setTool(x.t)}
              >
                {x.icon}
              </button>
            ))}
          </div>
        )}

        <div className="ds-stage" tabIndex={-1}>
          <FrameSvg
            frame={frame}
            shapes={shapes}
            className={`ds-frame${tool !== "select" ? " ds-frame--draw" : ""}`}
            svgRef={svg}
            onBackground={onBackground}
            shapeHandler={onShape}
            onPointerMove={readOnly ? undefined : onMove}
            onPointerUp={readOnly ? undefined : onUp}
          >
            {selected && selected.frame === frame.id && !readOnly && (
              <g>
                <rect
                  x={selected.x}
                  y={selected.y}
                  width={selected.w}
                  height={Math.max(selected.h, 1)}
                  fill="none"
                  stroke="#4338ca"
                  strokeWidth={2}
                  strokeDasharray={selected.locked ? "6 4" : undefined}
                  pointerEvents="none"
                />
                {!selected.locked &&
                  (["nw", "ne", "sw", "se"] as const).map((c) => (
                    <rect
                      key={c}
                      className={`ds-handle ds-handle--${c}`}
                      x={(c.includes("w") ? selected.x : selected.x + selected.w) - H / 2}
                      y={(c.includes("n") ? selected.y : selected.y + selected.h) - H / 2}
                      width={H}
                      height={H}
                      onPointerDown={onHandle(c)}
                    />
                  ))}
              </g>
            )}
          </FrameSvg>
        </div>

        <aside className="ds-side">
          <section>
            <h3>Layers · {frame.name}</h3>
            {shapes.length === 0 && (
              <p className="tk-dim tk-fine">
                {readOnly ? "Nothing on this screen." : "Pick a tool and drag on the screen to draw."}
              </p>
            )}
            <ol className="ds-layers">
              {[...shapes].reverse().map((s) => (
                <li key={s.id} aria-current={s.id === sel}>
                  <button type="button" className="ds-layer" onClick={() => setSel(s.id)}>
                    {label(s)}
                  </button>
                  {!readOnly && (
                    <span className="ds-layer-tools">
                      <button type="button" aria-label="Bring forward" onClick={() => reorder(s.id, 1)}>
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" aria-label="Send backward" onClick={() => reorder(s.id, -1)}>
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={s.hidden ? "Show" : "Hide"}
                        onClick={() => patch(s.id, { hidden: !s.hidden })}
                      >
                        {s.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                      <button
                        type="button"
                        aria-label={s.locked ? "Unlock" : "Lock"}
                        onClick={() => patch(s.id, { locked: !s.locked })}
                      >
                        {s.locked ? <Lock size={13} /> : <Unlock size={13} />}
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>

          {selected && !readOnly && (
            <section className="ds-props">
              <h3>{label(selected)}</h3>
              <div className="ds-grid4">
                {(["x", "y", "w", "h"] as const).map((k) => (
                  <label key={k}>
                    <span>{k.toUpperCase()}</span>
                    <input
                      type="number"
                      value={Math.round(selected[k])}
                      placeholder="0"
                      onChange={(e) =>
                        patch(selected.id, {
                          [k]: Math.max(k === "w" || k === "h" ? 1 : -2000, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              {(selected.kind === "text" || selected.kind === "button" || selected.kind === "input") && (
                <label className="ds-row">
                  <span>{selected.kind === "input" ? "Placeholder" : "Text"}</span>
                  <textarea
                    rows={2}
                    value={selected.text}
                    maxLength={400}
                    placeholder="Type the words"
                    onChange={(e) => patch(selected.id, { text: e.target.value })}
                  />
                </label>
              )}
              <div className="ds-grid2">
                <label>
                  <span>Fill</span>
                  <span className="ds-colour">
                    <input
                      type="color"
                      value={selected.fill === "transparent" ? "#ffffff" : selected.fill}
                      onChange={(e) => patch(selected.id, { fill: e.target.value })}
                    />
                    <button
                      type="button"
                      className="tk-fine"
                      onClick={() => patch(selected.id, { fill: "transparent" })}
                    >
                      None
                    </button>
                  </span>
                </label>
                <label>
                  <span>Border</span>
                  <span className="ds-colour">
                    <input
                      type="color"
                      value={selected.stroke === "transparent" ? "#94a3b8" : selected.stroke}
                      onChange={(e) =>
                        patch(selected.id, { stroke: e.target.value, strokeWidth: selected.strokeWidth || 1 })
                      }
                    />
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={selected.strokeWidth}
                      aria-label="Border width"
                      placeholder="0"
                      onChange={(e) =>
                        patch(selected.id, { strokeWidth: Math.min(20, Math.max(0, Number(e.target.value) || 0)) })
                      }
                    />
                  </span>
                </label>
                {(selected.kind === "text" || selected.kind === "button" || selected.kind === "input") && (
                  <>
                    <label>
                      <span>Text colour</span>
                      <input
                        type="color"
                        value={selected.color}
                        onChange={(e) => patch(selected.id, { color: e.target.value })}
                      />
                    </label>
                    <label>
                      <span>Size</span>
                      <input
                        type="number"
                        min={8}
                        max={96}
                        value={selected.fontSize}
                        placeholder="16"
                        onChange={(e) =>
                          patch(selected.id, { fontSize: Math.min(96, Math.max(8, Number(e.target.value) || 16)) })
                        }
                      />
                    </label>
                    <label>
                      <span>Weight</span>
                      <select
                        value={selected.fontWeight}
                        onChange={(e) => patch(selected.id, { fontWeight: Number(e.target.value) as 400 | 600 | 700 })}
                      >
                        <option value={400}>Regular</option>
                        <option value={600}>Semibold</option>
                        <option value={700}>Bold</option>
                      </select>
                    </label>
                    <label>
                      <span>Align</span>
                      <select
                        value={selected.align}
                        onChange={(e) => patch(selected.id, { align: e.target.value as Shape["align"] })}
                      >
                        <option value="left">Left</option>
                        <option value="center">Centre</option>
                        <option value="right">Right</option>
                      </select>
                    </label>
                  </>
                )}
                <label>
                  <span>Corners</span>
                  <input
                    type="number"
                    min={0}
                    max={400}
                    value={selected.radius}
                    placeholder="0"
                    onChange={(e) => patch(selected.id, { radius: Math.max(0, Number(e.target.value) || 0) })}
                  />
                </label>
                <label>
                  <span>Opacity</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selected.opacity}
                    onChange={(e) => patch(selected.id, { opacity: Number(e.target.value) })}
                  />
                </label>
              </div>
              <label className="ds-row">
                <span>Name in layers</span>
                <input
                  value={selected.name}
                  maxLength={40}
                  placeholder="e.g. Sign-in button"
                  onChange={(e) => patch(selected.id, { name: e.target.value })}
                />
              </label>
              {scene.frames.length > 1 && (
                <label className="ds-row">
                  <span>When tapped (prototype)</span>
                  <select value={selected.link} onChange={(e) => patch(selected.id, { link: e.target.value })}>
                    <option value="">Do nothing</option>
                    {scene.frames
                      .filter((f) => f.id !== selected.frame)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          Open {f.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="ds-actions">
                <button type="button" className="sp-btn sp-btn--ghost" onClick={() => duplicate(selected.id)}>
                  <Copy size={14} aria-hidden="true" /> Duplicate
                </button>
                <button type="button" className="sp-btn sp-btn--ghost ds-danger" onClick={() => remove(selected.id)}>
                  <Trash2 size={14} aria-hidden="true" /> Delete
                </button>
              </div>
            </section>
          )}
          {!selected && !readOnly && scene.frames.length > 1 && (
            <section>
              <button type="button" className="sp-btn sp-btn--ghost ds-danger" onClick={() => removeFrame(frame.id)}>
                <Trash2 size={14} aria-hidden="true" /> Delete {frame.name}
              </button>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
