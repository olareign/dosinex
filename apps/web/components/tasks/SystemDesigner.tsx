"use client";

import { Box, Check, Link2, MousePointer2, Play, Square, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  checkRules,
  EMPTY_MAP,
  flowWaves,
  MAP_H,
  MAP_W,
  PART_INFO,
  PARTS,
  type MapNode,
  type Part,
  type Rule,
  type Shape,
  type SystemMap,
} from "@/content/system-design";

/*
 * The system design board (canvas B6). Parts from the palette, each with its own shape; arrows show which part calls
 * which. The recruiter's rules are checked live. "3D" tilts the same map to see layers at a glance; "Run a flow" sends
 * a request from a starting part and lights up everything it reaches, wave by wave.
 */

const NW = 148;
const NH = 64;

/** The outline of each part's shape, centred on (0, 0). */
export function PartShape({ shape, active }: { shape: Shape; active?: boolean }) {
  const cls = `sd-shape${active ? " sd-shape--on" : ""}`;
  const w = NW / 2;
  const h = NH / 2;
  switch (shape) {
    case "pill":
      return <rect className={cls} x={-w} y={-h} width={NW} height={NH} rx={h} />;
    case "cloud":
      return (
        <path
          className={cls}
          d={`M${-w + 20} ${h} H${w - 20} A22 22 0 0 0 ${w - 8} ${-2} A26 26 0 0 0 ${w - 46} ${-h + 4} A30 30 0 0 0 ${-w + 40} ${-h + 8} A24 24 0 0 0 ${-w + 6} ${4} A20 20 0 0 0 ${-w + 20} ${h} Z`}
        />
      );
    case "hexagon":
      return (
        <polygon
          className={cls}
          points={`${-w},0 ${-w + 18},${-h} ${w - 18},${-h} ${w},0 ${w - 18},${h} ${-w + 18},${h}`}
        />
      );
    case "diamond":
      return <polygon className={cls} points={`0,${-h - 4} ${w},0 0,${h + 4} ${-w},0`} />;
    case "gear":
      return (
        <g>
          <rect className={cls} x={-w} y={-h} width={NW} height={NH} rx={10} strokeDasharray="10 4" />
        </g>
      );
    case "pipe":
      return (
        <g>
          <rect className={cls} x={-w} y={-h + 6} width={NW} height={NH - 12} rx={8} />
          {[-36, -12, 12, 36].map((x) => (
            <line key={x} className="sd-detail" x1={x} y1={-h + 10} x2={x} y2={h - 10} />
          ))}
        </g>
      );
    case "chip":
      return (
        <g>
          <rect className={cls} x={-w} y={-h} width={NW} height={NH} rx={4} />
          <path className="sd-detail" d={`M${-w + 12} ${-h + 10} l10 0 -10 10 Z`} />
        </g>
      );
    case "cylinder":
      return (
        <g>
          <path
            className={cls}
            d={`M${-w} ${-h + 10} A${w} 10 0 0 1 ${w} ${-h + 10} V${h - 10} A${w} 10 0 0 1 ${-w} ${h - 10} Z`}
          />
          <path className="sd-detail" d={`M${-w} ${-h + 10} A${w} 10 0 0 0 ${w} ${-h + 10}`} />
        </g>
      );
    case "folder":
      return <path className={cls} d={`M${-w} ${-h + 10} V${h} H${w} V${-h + 10} H${-8} L${-18} ${-h} H${-w + 8} Z`} />;
    case "lens":
      return (
        <g>
          <rect className={cls} x={-w} y={-h} width={NW} height={NH} rx={14} />
          <circle className="sd-detail" cx={-w + 18} cy={-h + 16} r={6} />
        </g>
      );
    case "dashed":
      return <rect className={cls} x={-w} y={-h} width={NW} height={NH} rx={10} strokeDasharray="6 5" />;
    default:
      return <rect className={cls} x={-w} y={-h} width={NW} height={NH} rx={10} />;
  }
}

/** Where an arrow between two parts starts and ends: on the edge of each box, not its centre. */
function edgePoints(a: MapNode, b: MapNode) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const clip = (sx: number, sy: number) => {
    const tx = Math.abs(sx) > 0 ? NW / 2 / Math.abs(sx) : Infinity;
    const ty = Math.abs(sy) > 0 ? NH / 2 / Math.abs(sy) : Infinity;
    return Math.min(tx, ty);
  };
  const t = clip(dx, dy);
  return { x1: a.x + dx * t, y1: a.y + dy * t, x2: b.x - dx * t, y2: b.y - dy * t };
}

type Mode = "select" | "connect";
let n = 0;
const newId = (p: string) => `${p}${Date.now().toString(36)}${(n++).toString(36)}`;

export function SystemDesigner({
  parts,
  rules,
  value,
  onChange,
  readOnly = false,
}: {
  parts: Part[];
  rules: Rule[];
  value: SystemMap | null;
  onChange?: (m: SystemMap) => void;
  readOnly?: boolean;
}) {
  const map = value ?? EMPTY_MAP;
  const palette = parts.length ? parts : [...PARTS];
  const [mode, setMode] = useState<Mode>("select");
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [sel, setSel] = useState<{ type: "node" | "edge"; id: string } | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [flow, setFlow] = useState<{ nodes: Set<string>; edges: Set<string>; done: boolean; start: string } | null>(
    null,
  );
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const set = (m: SystemMap) => !readOnly && onChange?.(m);
  const pt = (e: React.PointerEvent) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const clampX = (x: number) => Math.min(MAP_W - NW / 2, Math.max(NW / 2, Math.round(x / 8) * 8));
  const clampY = (y: number) => Math.min(MAP_H - NH / 2, Math.max(NH / 2, Math.round(y / 8) * 8));

  const add = (part: Part) => {
    if (map.nodes.length >= 40) return;
    // New parts land in a free spot, left to right, so nothing is stacked on top of another.
    const k = map.nodes.length;
    const node: MapNode = {
      id: newId("n"),
      part,
      label: "",
      x: clampX(140 + (k % 6) * 180),
      y: clampY(110 + Math.floor(k / 6) * 140),
    };
    set({ ...map, nodes: [...map.nodes, node] });
    setSel({ type: "node", id: node.id });
    setFlow(null);
  };
  const removeSel = () => {
    if (!sel) return;
    if (sel.type === "node")
      set({
        nodes: map.nodes.filter((x) => x.id !== sel.id),
        edges: map.edges.filter((e) => e.from !== sel.id && e.to !== sel.id),
      });
    else set({ ...map, edges: map.edges.filter((e) => e.id !== sel.id) });
    setSel(null);
    setFlow(null);
  };
  const connect = (to: string) => {
    if (!from || from === to) return setFrom(to);
    if (!map.edges.some((e) => e.from === from && e.to === to) && map.edges.length < 80)
      set({ ...map, edges: [...map.edges, { id: newId("e"), from, to, label: "" }] });
    setFrom(null);
    setFlow(null);
  };

  const onNodeDown = (node: MapNode) => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (readOnly || view === "3d") return setSel({ type: "node", id: node.id });
    if (mode === "connect") return connect(node.id);
    setSel({ type: "node", id: node.id });
    const p = pt(e);
    drag.current = { id: node.id, dx: p.x - node.x, dy: p.y - node.y };
    svg.current?.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = pt(e);
    set({
      ...map,
      nodes: map.nodes.map((x) => (x.id === d.id ? { ...x, x: clampX(p.x - d.dx), y: clampY(p.y - d.dy) } : x)),
    });
  };
  const onUp = () => {
    drag.current = null;
  };

  const runFlow = () => {
    if (timer.current) clearTimeout(timer.current);
    // From the selected part when it calls something; otherwise from the app, so a fresh "add" never starts a dead end.
    const picked = sel?.type === "node" && map.edges.some((e) => e.from === sel.id) ? sel.id : undefined;
    const start = picked || map.nodes.find((x) => x.part === "client")?.id || map.nodes[0]?.id;
    if (!start) return;
    const waves = flowWaves(map, start);
    const state = { nodes: new Set<string>(), edges: new Set<string>(), done: false, start };
    let i = 0;
    const step = () => {
      const w = waves[i]!;
      w.nodes.forEach((x) => state.nodes.add(x));
      w.edges.forEach((x) => state.edges.add(x));
      i += 1;
      setFlow({ ...state, nodes: new Set(state.nodes), edges: new Set(state.edges), done: i >= waves.length });
      if (i < waves.length) timer.current = setTimeout(step, 650);
    };
    step();
  };

  const checks = checkRules(map, rules);
  const selNode = sel?.type === "node" ? map.nodes.find((x) => x.id === sel.id) : undefined;
  const selEdge = sel?.type === "edge" ? map.edges.find((x) => x.id === sel.id) : undefined;
  const byId = new Map(map.nodes.map((x) => [x.id, x]));
  const name = (x: MapNode) => x.label || PART_INFO[x.part].label;

  return (
    <div className="sd">
      <div className="tk-bar">
        {!readOnly && (
          <div className="tk-seg" role="radiogroup" aria-label="What a click does">
            <button
              type="button"
              role="radio"
              aria-checked={mode === "select"}
              onClick={() => (setMode("select"), setFrom(null))}
              disabled={view === "3d"}
            >
              <MousePointer2 size={14} aria-hidden="true" /> Move
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === "connect"}
              onClick={() => setMode("connect")}
              disabled={view === "3d"}
            >
              <Link2 size={14} aria-hidden="true" /> Connect
            </button>
          </div>
        )}
        <div className="tk-seg" role="radiogroup" aria-label="View">
          <button type="button" role="radio" aria-checked={view === "2d"} onClick={() => setView("2d")}>
            <Square size={14} aria-hidden="true" /> 2D
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={view === "3d"}
            onClick={() => (setView("3d"), setMode("select"), setFrom(null))}
          >
            <Box size={14} aria-hidden="true" /> 3D
          </button>
        </div>
        <span className="tk-fine tk-dim sd-hint">
          {readOnly
            ? `${map.nodes.length} parts, ${map.edges.length} arrows`
            : mode === "connect"
              ? from
                ? `From ${name(byId.get(from)!)}: now click the part it calls.`
                : "Click the part that makes the call, then the part it calls."
              : "Add parts from the list, drag to arrange, then Connect them."}
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" className="sp-btn sp-btn--ghost" onClick={runFlow} disabled={map.nodes.length === 0}>
          <Play size={14} aria-hidden="true" /> Run a flow
        </button>
      </div>

      <div className={`sd-body${readOnly ? " sd-body--ro" : ""}`}>
        {!readOnly && (
          <div className="sd-palette" aria-label="Parts">
            {palette.map((p) => (
              <button key={p} type="button" onClick={() => add(p)} title={PART_INFO[p].hint}>
                <svg viewBox={`${-NW / 2 - 4} ${-NH / 2 - 6} ${NW + 8} ${NH + 12}`} aria-hidden="true">
                  <PartShape shape={PART_INFO[p].shape} />
                </svg>
                <span>
                  <b>{PART_INFO[p].label}</b>
                  <small>{PART_INFO[p].hint}</small>
                </span>
              </button>
            ))}
          </div>
        )}

        <div className={`sd-stage sd-stage--${view}`}>
          <svg
            ref={svg}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="sd-map"
            role="img"
            aria-label={`System map: ${map.nodes.map(name).join(", ") || "empty"}`}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerDown={() => (setSel(null), setFrom(null))}
            style={{ touchAction: "none" }}
          >
            <defs>
              <pattern id="sd-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.4" className="sd-dot" />
              </pattern>
              <marker
                id="sd-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="8"
                markerHeight="8"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L10 5 L0 10 Z" className="sd-arrowhead" />
              </marker>
              <marker
                id="sd-arrow-on"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="8"
                markerHeight="8"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L10 5 L0 10 Z" className="sd-arrowhead sd-arrowhead--on" />
              </marker>
            </defs>
            <rect width={MAP_W} height={MAP_H} fill="url(#sd-dots)" className="sd-ground" />
            {map.edges.map((e) => {
              const a = byId.get(e.from);
              const b = byId.get(e.to);
              if (!a || !b) return null;
              const p = edgePoints(a, b);
              const on = flow?.edges.has(e.id);
              const picked = sel?.type === "edge" && sel.id === e.id;
              return (
                <g key={e.id} onPointerDown={(ev) => (ev.stopPropagation(), setSel({ type: "edge", id: e.id }))}>
                  <line {...p} className="sd-hit" />
                  <line
                    {...p}
                    className={`sd-edge${on ? " sd-edge--on" : ""}${picked ? " sd-edge--sel" : ""}`}
                    markerEnd={`url(#${on ? "sd-arrow-on" : "sd-arrow"})`}
                  />
                  {e.label && (
                    <text x={(p.x1 + p.x2) / 2} y={(p.y1 + p.y2) / 2 - 8} className="sd-elabel" textAnchor="middle">
                      {e.label}
                    </text>
                  )}
                </g>
              );
            })}
            {map.nodes.map((x) => {
              const on = flow?.nodes.has(x.id);
              const picked = (sel?.type === "node" && sel.id === x.id) || from === x.id;
              return (
                <g
                  key={x.id}
                  transform={`translate(${x.x} ${x.y})`}
                  className={`sd-node${picked ? " sd-node--sel" : ""}${flow?.start === x.id ? " sd-node--start" : ""}`}
                  onPointerDown={onNodeDown(x)}
                  style={{ cursor: readOnly ? "default" : mode === "connect" ? "crosshair" : "move" }}
                >
                  {view === "3d" && (
                    <g transform="translate(0 12)" className="sd-plinth">
                      <PartShape shape={PART_INFO[x.part].shape} />
                    </g>
                  )}
                  <PartShape shape={PART_INFO[x.part].shape} active={on} />
                  <text className="sd-label" textAnchor="middle" y={x.label ? -2 : 5}>
                    {x.label || PART_INFO[x.part].label}
                  </text>
                  {x.label && (
                    <text className="sd-sub" textAnchor="middle" y={16}>
                      {PART_INFO[x.part].label}
                    </text>
                  )}
                </g>
              );
            })}
            {map.nodes.length === 0 && (
              <text x={MAP_W / 2} y={MAP_H / 2} textAnchor="middle" className="sd-empty">
                {readOnly ? "No map was drawn." : "Add a part from the list to start your design."}
              </text>
            )}
          </svg>
        </div>

        <aside className="sd-side">
          {rules.length > 0 && (
            <section>
              <h3>Checks</h3>
              <ul className="sd-checks">
                {checks.map((c, i) => (
                  <li key={i} className={c.ok ? "sd-ok" : "sd-no"}>
                    {c.ok ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
                    <span>{c.text}</span>
                    <span className="sp-visually-hidden">{c.ok ? "met" : "not met yet"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {flow && (
            <section aria-live="polite">
              <h3>Flow</h3>
              <p className="tk-fine">
                From <b>{name(byId.get(flow.start)!)}</b>: {flow.done ? "reached" : "reaching"} {flow.nodes.size - 1} of{" "}
                {map.nodes.length - 1} other parts.
              </p>
              {flow.done && map.nodes.filter((x) => !flow.nodes.has(x.id)).length > 0 && (
                <p className="tk-fine tk-dim">
                  Not reached:{" "}
                  {map.nodes
                    .filter((x) => !flow.nodes.has(x.id))
                    .map(name)
                    .join(", ")}
                  .
                </p>
              )}
            </section>
          )}
          {selNode && !readOnly && (
            <section className="ds-props">
              <h3>{PART_INFO[selNode.part].label}</h3>
              <label className="ds-row">
                <span>Name</span>
                <input
                  value={selNode.label}
                  maxLength={40}
                  placeholder={`e.g. ${selNode.part === "service" ? "Orders service" : PART_INFO[selNode.part].label}`}
                  onChange={(e) =>
                    set({
                      ...map,
                      nodes: map.nodes.map((x) => (x.id === selNode.id ? { ...x, label: e.target.value } : x)),
                    })
                  }
                />
              </label>
              <p className="tk-fine tk-dim">
                Calls:{" "}
                {map.edges
                  .filter((e) => e.from === selNode.id)
                  .map((e) => name(byId.get(e.to)!))
                  .join(", ") || "nothing yet"}
              </p>
              <button type="button" className="sp-btn sp-btn--ghost ds-danger" onClick={removeSel}>
                <Trash2 size={14} aria-hidden="true" /> Remove this part
              </button>
            </section>
          )}
          {selEdge && !readOnly && (
            <section className="ds-props">
              <h3>
                {name(byId.get(selEdge.from)!)} → {name(byId.get(selEdge.to)!)}
              </h3>
              <label className="ds-row">
                <span>What it sends</span>
                <input
                  value={selEdge.label}
                  maxLength={40}
                  placeholder="e.g. HTTPS, order created"
                  onChange={(e) =>
                    set({
                      ...map,
                      edges: map.edges.map((x) => (x.id === selEdge.id ? { ...x, label: e.target.value } : x)),
                    })
                  }
                />
              </label>
              <button type="button" className="sp-btn sp-btn--ghost ds-danger" onClick={removeSel}>
                <Trash2 size={14} aria-hidden="true" /> Remove this arrow
              </button>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
