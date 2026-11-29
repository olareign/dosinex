import { z } from "zod";

/*
 * System design questions (Phase B6). The person draws a map from a palette of parts and joins them with arrows. Every
 * part has its own shape, so a map reads at a glance. The recruiter can set rules ("has a cache", "the browser never
 * talks to the database directly", "requests can reach the queue"); the map is checked against them as it is drawn,
 * and the recruiter marks the design with the scoring guide. Pure rules here; the editor is
 * components/assess/SystemDesigner.tsx.
 */

export const PARTS = [
  "client",
  "cdn",
  "gateway",
  "balancer",
  "service",
  "worker",
  "queue",
  "cache",
  "database",
  "storage",
  "search",
  "external",
] as const;
export const Part = z.enum(PARTS);
export type Part = z.infer<typeof Part>;

export type Shape =
  | "pill"
  | "cloud"
  | "hexagon"
  | "diamond"
  | "rect"
  | "gear"
  | "pipe"
  | "chip"
  | "cylinder"
  | "folder"
  | "lens"
  | "dashed";

export const PART_INFO: Record<Part, { label: string; shape: Shape; hint: string }> = {
  client: { label: "App or browser", shape: "pill", hint: "Where people use it" },
  cdn: { label: "CDN", shape: "cloud", hint: "Serves files close to people" },
  gateway: { label: "API gateway", shape: "hexagon", hint: "One front door, checks who is calling" },
  balancer: { label: "Load balancer", shape: "diamond", hint: "Shares traffic across copies" },
  service: { label: "Service", shape: "rect", hint: "Runs your code" },
  worker: { label: "Background worker", shape: "gear", hint: "Does slow jobs later" },
  queue: { label: "Queue", shape: "pipe", hint: "Holds jobs until a worker takes them" },
  cache: { label: "Cache", shape: "chip", hint: "Fast copy of hot data" },
  database: { label: "Database", shape: "cylinder", hint: "The record of truth" },
  storage: { label: "File storage", shape: "folder", hint: "Photos, documents, video" },
  search: { label: "Search index", shape: "lens", hint: "Finds things by words" },
  external: { label: "Outside service", shape: "dashed", hint: "Payments, email, maps" },
};

/** The canvas the map is drawn on, in its own units; the editor scales it to the screen. */
export const MAP_W = 1200;
export const MAP_H = 760;

export const MapNode = z.object({
  id: z.string().min(1).max(40),
  part: Part,
  label: z.string().trim().max(40).default(""),
  x: z.number().min(0).max(MAP_W),
  y: z.number().min(0).max(MAP_H),
});
export type MapNode = z.infer<typeof MapNode>;

export const MapEdge = z.object({
  id: z.string().min(1).max(40),
  from: z.string().min(1).max(40),
  to: z.string().min(1).max(40),
  label: z.string().trim().max(40).default(""),
});
export type MapEdge = z.infer<typeof MapEdge>;

export const SystemMap = z.object({
  nodes: z.array(MapNode).max(40),
  edges: z.array(MapEdge).max(80),
});
export type SystemMap = z.infer<typeof SystemMap>;

export const EMPTY_MAP: SystemMap = { nodes: [], edges: [] };

export const Rule = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("has"), part: Part, min: z.number().int().min(1).max(10).default(1) }),
  z.object({ kind: z.literal("no-edge"), from: Part, to: Part }),
  z.object({ kind: z.literal("path"), from: Part, to: Part }),
]);
export type Rule = z.infer<typeof Rule>;

export const SystemConfig = z.object({
  /** The parts offered; empty offers all of them. */
  parts: z.array(Part).max(PARTS.length).default([]),
  rules: z.array(Rule).max(10).default([]),
});
export type SystemConfig = z.infer<typeof SystemConfig>;

export const SystemAnswer = z.object({ map: SystemMap });
export type SystemAnswer = z.infer<typeof SystemAnswer>;

export function ruleText(r: Rule): string {
  const L = (p: Part) => PART_INFO[p].label.toLowerCase();
  switch (r.kind) {
    case "has":
      return r.min > 1 ? `Has at least ${r.min} × ${L(r.part)}` : `Has a ${L(r.part)}`;
    case "no-edge":
      return `No direct arrow from ${L(r.from)} to ${L(r.to)}`;
    case "path":
      return `A request can get from ${L(r.from)} to ${L(r.to)}`;
  }
}

/** Every node a request starting at `start` can reach by following arrows, `start` included. */
export function reachable(map: SystemMap, start: string): Set<string> {
  const seen = new Set<string>([start]);
  const todo = [start];
  while (todo.length) {
    const at = todo.shift()!;
    for (const e of map.edges) {
      if (e.from === at && !seen.has(e.to)) {
        seen.add(e.to);
        todo.push(e.to);
      }
    }
  }
  return seen;
}

/** Each rule with whether the map meets it. The same answer on the person's screen and the recruiter's. */
export function checkRules(map: SystemMap, rules: readonly Rule[]): { rule: Rule; text: string; ok: boolean }[] {
  const partOf = new Map(map.nodes.map((n) => [n.id, n.part]));
  return rules.map((rule) => {
    let ok: boolean;
    if (rule.kind === "has") ok = map.nodes.filter((n) => n.part === rule.part).length >= rule.min;
    else if (rule.kind === "no-edge")
      ok = !map.edges.some((e) => partOf.get(e.from) === rule.from && partOf.get(e.to) === rule.to);
    else {
      const starts = map.nodes.filter((n) => n.part === rule.from);
      ok = starts.some((s) => [...reachable(map, s.id)].some((id) => id !== s.id && partOf.get(id) === rule.to));
    }
    return { rule, text: ruleText(rule), ok };
  });
}

/**
 * The order a request moves through the map from `start`, one wave at a time (breadth first). Used to "run a flow":
 * each wave lights up together, so a fan-out shows as a fan-out.
 */
export function flowWaves(map: SystemMap, start: string): { nodes: string[]; edges: string[] }[] {
  const waves: { nodes: string[]; edges: string[] }[] = [{ nodes: [start], edges: [] }];
  const seen = new Set([start]);
  let front = [start];
  while (front.length) {
    const edges = map.edges.filter((e) => front.includes(e.from) && !seen.has(e.to));
    const next = [...new Set(edges.map((e) => e.to))];
    if (!next.length) break;
    next.forEach((n) => seen.add(n));
    waves.push({ nodes: next, edges: edges.map((e) => e.id) });
    front = next;
  }
  return waves;
}

/** A map is worth showing as answered once it has at least two parts joined by an arrow. */
export const mapAnswered = (m: SystemMap): boolean => m.nodes.length >= 2 && m.edges.length >= 1;

/** Plain text of a map, for the assistant and for the record: "App or browser → API gateway (HTTPS)". */
export function mapText(m: SystemMap): string {
  const name = new Map(m.nodes.map((n) => [n.id, n.label || PART_INFO[n.part].label]));
  const parts = m.nodes.map((n) => `- ${n.label || PART_INFO[n.part].label} (${PART_INFO[n.part].label})`).join("\n");
  const arrows = m.edges
    .map((e) => `- ${name.get(e.from) ?? "?"} → ${name.get(e.to) ?? "?"}${e.label ? ` (${e.label})` : ""}`)
    .join("\n");
  return `Parts:\n${parts || "- none"}\nArrows:\n${arrows || "- none"}`;
}
