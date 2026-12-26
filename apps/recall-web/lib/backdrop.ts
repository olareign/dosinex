/*
 * Changing what is behind the person in a video. The person is found in each picture on this device, by a small engine
 * served from our own address, and drawn over the chosen place. No picture leaves the device.
 */
export const BACKDROPS = [
  { id: "none", name: "My room" },
  { id: "blur", name: "Soft blur" },
  { id: "office", name: "Bright office" },
  { id: "study", name: "Study" },
  { id: "meeting", name: "Meeting room" },
  { id: "evening", name: "City evening" },
  { id: "grey", name: "Studio grey" },
  { id: "navy", name: "Studio navy" },
] as const;
export type Backdrop = (typeof BACKDROPS)[number]["id"];
export const isBackdrop = (v: unknown): v is Backdrop => BACKDROPS.some((b) => b.id === v);
export const pictureOf = (id: Backdrop) => `/backdrops/${id}.jpg`;

type Mask = CanvasImageSource;
type Engine = {
  setOptions: (o: { modelSelection: 0 | 1; selfieMode: boolean }) => void;
  onResults: (on: (r: { segmentationMask: Mask }) => void) => void;
  initialize: () => Promise<void>;
  send: (o: { image: HTMLVideoElement | HTMLCanvasElement }) => Promise<void>;
  close: () => Promise<void>;
};
type Loaded = typeof globalThis & { SelfieSegmentation?: new (o: { locateFile: (f: string) => string }) => Engine };
const HOME = "/backdrops/engine/";
/** Two failures closer together than this are not a passing hiccup. */
const TOGETHER = 20_000;

let script: Promise<void> | undefined;
/** The engine is an old-style script that puts itself on the page, so it cannot go through the bundler. */
const loadScript = () =>
  (script ??= new Promise<void>((done, fail) => {
    const s = document.createElement("script");
    s.src = `${HOME}selfie_segmentation.js`;
    s.onload = () => done();
    s.onerror = () => {
      s.remove();
      script = undefined;
      fail(new Error("the background engine did not load"));
    };
    document.head.append(s);
  }));

const loadPicture = async (id: Backdrop) => {
  const picture = new Image();
  picture.src = pictureOf(id);
  await picture.decode();
  return picture;
};

/**
 * What the engine is shown. It only ever looks at a small picture, so a full one was slow for nothing: on an ordinary
 * laptop the page, the script and the film all stuttered. It has one way of looking for wide pictures and one for others.
 */
export function lookAt(w: number, h: number): { w: number; h: number; model: 0 | 1 } {
  const scale = 256 / Math.max(w, h);
  return { w: Math.round(w * scale), h: Math.round(h * scale), model: w > h ? 1 : 0 };
}

/**
 * How long after one picture began the next may begin. Finding the person holds up the whole page, so at least a third of
 * the time is left for the script and the buttons. A slow device gets fewer pictures instead of a page that hangs.
 */
export const spacing = (took: number) => Math.min(200, Math.max(33, took * 1.5));

/** The part of a picture that fills a frame of another shape, cut evenly from both sides. */
export function cover(w: number, h: number, toW: number, toH: number) {
  const scale = Math.max(toW / w, toH / h);
  const sw = toW / scale;
  const sh = toH / scale;
  return { x: (w - sw) / 2, y: (h - sh) / 2, w: sw, h: sh };
}

/**
 * The size of the finished picture. The chosen place is sharper than many laptop cameras, so a 720p camera still gives a
 * 1080p film. A smaller camera is left alone: stretched that far, the person would look worse beside the place.
 */
export function filmSize(w: number, h: number): { w: number; h: number } {
  const long = Math.max(w, h);
  if (long < 1280 || long >= 1920) return { w, h };
  const even = (n: number) => Math.round((n * 1920) / long / 2) * 2;
  return { w: even(w), h: even(h) };
}

/** Draws the camera on a canvas with something else behind the person, for as long as it is open. */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  private readonly pen: CanvasRenderingContext2D;
  private readonly tiny = document.createElement("canvas");
  private readonly small = document.createElement("canvas");
  /** The camera's picture the engine is working on, so the person is cut out of that one and not of a later one. */
  private readonly frame = document.createElement("canvas");
  private readonly look = document.createElement("canvas");
  private readonly edge = document.createElement("canvas");
  private model: 0 | 1 = 1;
  private engine: Engine | null = null;
  private place: Backdrop = "none";
  private picture: HTMLImageElement | null = null;
  private over = false;
  private asked = 0;
  private failedAt = -Infinity;

  constructor(
    private readonly camera: HTMLVideoElement,
    canvas: HTMLCanvasElement,
    /** The engine broke while running. The camera's own picture is shown from then on. */
    private readonly onLost: () => void,
  ) {
    this.canvas = canvas;
    this.pen = canvas.getContext("2d")!;
    void this.run();
  }

  async choose(id: Backdrop): Promise<void> {
    const mine = ++this.asked;
    const [picture] = await Promise.all([
      id === "none" || id === "blur" ? null : loadPicture(id),
      id === "none" ? undefined : this.start(),
    ]);
    // Something else was chosen meanwhile.
    if (mine !== this.asked) return;
    this.picture = picture;
    this.place = id;
  }
  close(): void {
    this.over = true;
    void this.engine?.close().catch(() => undefined);
    this.engine = null;
  }

  private starting: Promise<void> | undefined;
  private start(): Promise<void> {
    this.starting ??= (async () => {
      await loadScript();
      const Engine = (globalThis as Loaded).SelfieSegmentation;
      if (!Engine) throw new Error("the background engine is missing");
      const engine = new Engine({ locateFile: (f) => HOME + f });
      engine.setOptions({ modelSelection: this.model, selfieMode: false });
      engine.onResults((r) => this.draw(r.segmentationMask));
      await engine.initialize();
      if (this.over) return void engine.close();
      this.engine = engine;
    })();
    this.starting.catch(() => (this.starting = undefined));
    return this.starting;
  }

  /** One picture after another, never two at once, and only when the camera has a new one. */
  private async run(): Promise<void> {
    let last = -1;
    let next = 0;
    while (!this.over) {
      await new Promise((r) => requestAnimationFrame(r));
      const { videoWidth: w, videoHeight: h, currentTime, readyState } = this.camera;
      if (this.over || !w || readyState < 2 || currentTime === last) continue;
      // A few milliseconds early is on time: the screen only asks every 16.
      if (this.place !== "none" && performance.now() < next - 8) continue;
      last = currentTime;
      // Changing the size wipes the canvas, so only when it is another camera or the phone was turned.
      const full = filmSize(w, h);
      if (this.canvas.width !== full.w || this.canvas.height !== full.h)
        Object.assign(this.canvas, { width: full.w, height: full.h });
      this.pen.imageSmoothingQuality = "high";
      if (this.place === "none") {
        this.pen.drawImage(this.camera, 0, 0, full.w, full.h);
        continue;
      }
      const began = performance.now();
      try {
        // Being started again after a failure. The last picture stays meanwhile, so the real room is never shown.
        if (!this.engine) await this.start();
        await this.engine?.send({ image: this.shot(w, h) });
        next = began + spacing(performance.now() - began);
      } catch (err) {
        if (this.over) return;
        console.error("[backdrop]", err instanceof Error ? err.message.slice(0, 120) : "stopped");
        void this.engine?.close().catch(() => undefined);
        this.engine = null;
        this.starting = undefined;
        // A busy computer can take the graphics chip away for a moment, so the first time it simply starts again.
        const again = performance.now() - this.failedAt < TOGETHER;
        this.failedAt = performance.now();
        if (!again) continue;
        this.place = "none";
        this.onLost();
      }
    }
  }
  /** Keeps this moment, and gives the small copy of it that the engine looks at. */
  private shot(w: number, h: number): HTMLCanvasElement {
    const { frame, look } = this;
    const to = lookAt(w, h);
    if (frame.width !== w || frame.height !== h) Object.assign(frame, { width: w, height: h });
    if (look.width !== to.w || look.height !== to.h) Object.assign(look, { width: to.w, height: to.h });
    if (to.model !== this.model) {
      this.model = to.model;
      this.engine?.setOptions({ modelSelection: to.model, selfieMode: false });
    }
    frame.getContext("2d")!.drawImage(this.camera, 0, 0, w, h);
    look.getContext("2d")!.drawImage(frame, 0, 0, to.w, to.h);
    return look;
  }
  private draw(mask: Mask): void {
    if (this.over || this.place === "none") return;
    const { pen, canvas } = this;
    const { width: w, height: h } = canvas;
    pen.save();
    pen.globalCompositeOperation = "copy";
    pen.imageSmoothingQuality = "high";
    pen.drawImage(this.sharpened(mask, w, h), 0, 0, w, h);
    // The person, only where the mask says so.
    pen.globalCompositeOperation = "source-in";
    pen.drawImage(this.frame, 0, 0, w, h);
    // And the place, only where the person is not.
    pen.globalCompositeOperation = "destination-over";
    if (this.picture) {
      const { x, y, w: sw, h: sh } = cover(this.picture.naturalWidth, this.picture.naturalHeight, w, h);
      pen.drawImage(this.picture, x, y, sw, sh, 0, 0, w, h);
    } else pen.drawImage(this.blurred(w, h), 0, 0, w, h);
    pen.restore();
  }
  /**
   * The engine's outline is small and fades slowly, which left a glow of the real room around the person. At a middle
   * size, what is mostly person becomes person and what is mostly room goes.
   */
  private sharpened(mask: Mask, w: number, h: number): HTMLCanvasElement {
    const { edge } = this;
    const scale = 768 / Math.max(w, h);
    const to = { width: Math.round(w * scale), height: Math.round(h * scale) };
    if (edge.width !== to.width || edge.height !== to.height) Object.assign(edge, to);
    const e = edge.getContext("2d")!;
    e.imageSmoothingQuality = "high";
    // An even mix of four copies, each a little to one side, so the outline's small squares do not show as teeth.
    e.clearRect(0, 0, to.width, to.height);
    e.globalCompositeOperation = "lighter";
    e.globalAlpha = 0.25;
    for (const [x, y] of [
      [2, 1],
      [-1, 2],
      [-2, -1],
      [1, -2],
    ] as const)
      e.drawImage(mask, x, y, to.width, to.height);
    e.globalAlpha = 1;
    for (let i = 0; i < 2; i++) {
      // Fainter where it was faint, then fuller where it was full.
      e.globalCompositeOperation = "destination-in";
      e.drawImage(edge, 0, 0);
      e.globalCompositeOperation = "source-over";
      e.drawImage(edge, 0, 0);
    }
    return edge;
  }
  /** The room out of focus. Made by shrinking and growing it, because Safari cannot blur on a canvas. */
  private blurred(w: number, h: number): HTMLCanvasElement {
    const { tiny, small } = this;
    const tw = 40;
    const th = Math.max(1, Math.round((tw * h) / w));
    if (tiny.width !== tw || tiny.height !== th) {
      Object.assign(tiny, { width: tw, height: th });
      Object.assign(small, { width: tw * 5, height: th * 5 });
    }
    const a = tiny.getContext("2d")!;
    const b = small.getContext("2d")!;
    a.imageSmoothingQuality = b.imageSmoothingQuality = "high";
    a.globalAlpha = 1;
    a.drawImage(this.frame, 0, 0, tw, th);
    // Spread each spot over its neighbours, so no squares show.
    a.globalAlpha = 0.4;
    for (const [x, y] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      a.drawImage(tiny, x, y);
    b.drawImage(tiny, 0, 0, small.width, small.height);
    return small;
  }
}
