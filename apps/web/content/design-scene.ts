import { z } from "zod";

/*
 * Design questions (Phase B4). Two ways to ask:
 * - "studio": the person designs screens in the design studio (frames, shapes, text, layers, properties) and can link
 *   a shape to another screen to make a clickable prototype. Saved as a small JSON scene, never as an image.
 * - "critique": the recruiter attaches a screen; the person drops numbered pins on it, each with a note.
 * Reviewers can pin their own notes on either kind of answer (assessment_pins). Pure shapes and rules here.
 */

export const DESIGN_MODES = ["studio", "critique"] as const;
export const DesignMode = z.enum(DESIGN_MODES);
export type DesignMode = z.infer<typeof DesignMode>;

export const DEVICES = {
  phone: { w: 390, h: 844 },
  tablet: { w: 820, h: 1180 },
  desktop: { w: 1280, h: 800 },
} as const;
export type Device = keyof typeof DEVICES;

export const DesignConfig = z.object({
  mode: DesignMode.default("studio"),
  device: z.enum(["phone", "tablet", "desktop"]).default("phone"),
  /** Studio: how many screens they may make. */
  maxFrames: z.number().int().min(1).max(6).default(3),
});
export type DesignConfig = z.infer<typeof DesignConfig>;

const Colour = z.string().regex(/^#[0-9a-fA-F]{6}$|^transparent$/, "A colour like #1f6feb");

export const SHAPE_KINDS = ["rect", "ellipse", "text", "line", "button", "input", "image"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

export const Shape = z.object({
  id: z.string().min(1).max(40),
  frame: z.string().min(1).max(40),
  kind: z.enum(SHAPE_KINDS),
  name: z.string().max(40).default(""),
  x: z.number().min(-2000).max(4000),
  y: z.number().min(-2000).max(4000),
  w: z.number().min(1).max(4000),
  h: z.number().min(1).max(4000),
  fill: Colour.default("#e8eef9"),
  stroke: Colour.default("transparent"),
  strokeWidth: z.number().min(0).max(20).default(0),
  radius: z.number().min(0).max(400).default(0),
  opacity: z.number().min(0).max(1).default(1),
  text: z.string().max(400).default(""),
  fontSize: z.number().min(8).max(96).default(16),
  fontWeight: z.union([z.literal(400), z.literal(600), z.literal(700)]).default(400),
  align: z.enum(["left", "center", "right"]).default("left"),
  color: Colour.default("#111827"),
  hidden: z.boolean().default(false),
  locked: z.boolean().default(false),
  /** Prototype: tapping this shape opens that screen. */
  link: z.string().max(40).default(""),
});
export type Shape = z.infer<typeof Shape>;

export const Frame = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  w: z.number().min(200).max(2000),
  h: z.number().min(200).max(3000),
  fill: Colour.default("#ffffff"),
});
export type Frame = z.infer<typeof Frame>;

export const Scene = z.object({
  frames: z.array(Frame).min(1).max(6),
  shapes: z.array(Shape).max(300),
});
export type Scene = z.infer<typeof Scene>;

export const Pin = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  note: z.string().trim().min(1, "Write a note for this pin").max(500),
});
export type Pin = z.infer<typeof Pin>;

export const DesignAnswer = z.union([z.object({ scene: Scene }), z.object({ pins: z.array(Pin).max(30) })]);
export type DesignAnswer = z.infer<typeof DesignAnswer>;

/** A first screen sized for the device, so the studio never opens on nothing. */
export function blankScene(device: Device): Scene {
  const d = DEVICES[device];
  return { frames: [{ id: "f1", name: "Screen 1", w: d.w, h: d.h, fill: "#ffffff" }], shapes: [] };
}

/** Every link points at a screen that exists; links to deleted screens are dropped rather than left broken. */
export function tidyLinks(s: Scene): Scene {
  const ids = new Set(s.frames.map((f) => f.id));
  return {
    ...s,
    shapes: s.shapes.filter((x) => ids.has(x.frame)).map((x) => (x.link && !ids.has(x.link) ? { ...x, link: "" } : x)),
  };
}

/** A scene counts as answered once something is drawn; pins once one is placed. */
export function designAnswered(a: DesignAnswer): boolean {
  return "scene" in a ? a.scene.shapes.length > 0 : a.pins.length > 0;
}

/** Plain text of a scene for the assistant: screens, then what is on each, top to bottom. */
export function sceneText(s: Scene): string {
  return s.frames
    .map((f) => {
      const on = s.shapes
        .filter((x) => x.frame === f.id && !x.hidden)
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map(
          (x) =>
            `  - ${x.kind}${x.text ? `: "${x.text}"` : ""}${x.link ? ` (opens ${s.frames.find((g) => g.id === x.link)?.name ?? "a screen"})` : ""}`,
        );
      return `${f.name} (${f.w}×${f.h}):\n${on.join("\n") || "  - empty"}`;
    })
    .join("\n");
}
