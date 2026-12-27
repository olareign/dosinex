import { isLong, videoBits } from "@dosinex/recall";

/*
 * Recording a video in pieces. Every stop makes a piece, and "this part again" cuts the last one back to where the part
 * began, so the finished film holds only what the person kept. Pieces are joined without touching the picture, on the
 * device: nothing is sent anywhere.
 */
type Piece = { data: Promise<Blob>; seconds: number };
export type Mark = { piece: number; at: number };
export type Film = { data: Blob; seconds: number };

const TYPES = [
  // The first three say the same in finer detail: the same size of file looks sharper.
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4;codecs=avc1.4D0028,mp4a.40.2",
  "video/mp4;codecs=avc1.42E028,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4",
];
export const canFilm = () =>
  typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
/** What the finished film may be: its longest length, and the space it should fit online. */
export type Size = { seconds: number; space: number };
export const openCamera = (seconds: number) =>
  navigator.mediaDevices.getUserMedia({
    video: {
      // A long video is HD, so it stays small enough to send.
      width: { ideal: isLong(seconds) ? 1280 : 1920 },
      height: { ideal: isLong(seconds) ? 720 : 1080 },
      frameRate: { ideal: 30 },
      facingMode: "user",
    },
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
/** What went wrong with the camera, in words the person can act on. */
export function cameraProblem(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Your browser is blocking the camera or the microphone. Allow both in the address bar, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No camera or no microphone was found. Plug one in, or open Recall on your phone.";
  if (name === "NotReadableError" || name === "AbortError")
    return "Another app is using the camera. Close it, then try again.";
  return "The camera could not start. Try again, or use another browser.";
}

export class Filming {
  private pieces: Piece[] = [];
  private now: { recorder: MediaRecorder; began: number } | null = null;

  /** `onLost`: the camera stopped by itself, such as when a call comes in. What was recorded is kept. */
  constructor(
    private readonly onLost: () => void,
    private readonly size: Size,
  ) {}

  get rolling() {
    return this.now !== null;
  }
  get seconds() {
    const before = this.pieces.reduce((s, p) => s + p.seconds, 0);
    return before + (this.now ? (performance.now() - this.now.began) / 1000 : 0);
  }
  /** This moment, to come back to. */
  mark(): Mark {
    return { piece: this.pieces.length, at: this.now ? (performance.now() - this.now.began) / 1000 : 0 };
  }
  roll(stream: MediaStream): void {
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    const { width = 1280, height = 720 } = stream.getVideoTracks()[0]?.getSettings() ?? {};
    const recorder = new MediaRecorder(stream, {
      ...(mimeType && { mimeType }),
      videoBitsPerSecond: videoBits(width, height, this.size.seconds, this.size.space),
      audioBitsPerSecond: 128_000,
    });
    const chunks: Blob[] = [];
    const now = { recorder, began: performance.now() };
    recorder.onstart = () => (now.began = performance.now());
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const data = new Promise<Blob>((done) => {
      recorder.onstop = () => {
        const alone = this.now === now;
        if (alone) this.cut();
        done(new Blob(chunks, { type: recorder.mimeType }));
        if (alone) this.onLost();
      };
    });
    this.waiting = data;
    this.now = now;
    recorder.start(1000);
  }
  private waiting: Promise<Blob> = Promise.resolve(new Blob());

  /** Stops for now. */
  cut(): void {
    if (!this.now) return;
    const { recorder, began } = this.now;
    this.pieces.push({ data: this.waiting, seconds: (performance.now() - began) / 1000 });
    this.now = null;
    if (recorder.state !== "inactive") recorder.stop();
  }
  /** Stops, and lets go of everything after the mark. */
  backTo(mark: Mark): void {
    this.cut();
    this.pieces = this.pieces.slice(0, mark.piece + 1);
    const last = this.pieces[mark.piece];
    if (last) last.seconds = Math.min(last.seconds, mark.at);
    if (last && last.seconds < 0.05) this.pieces.pop();
  }
  /** The finished film. When this browser cannot join the pieces, each comes back as its own film, so nothing is lost. */
  async finish(): Promise<Film[]> {
    this.cut();
    const seconds = this.seconds;
    const pieces = await Promise.all(this.pieces.map(async (p) => ({ data: await p.data, seconds: p.seconds })));
    const real = pieces.filter((p) => p.data.size > 0);
    if (!real.length) return [];
    try {
      return [{ data: await join(real), seconds }];
    } catch (err) {
      console.error("[film] could not join", err instanceof Error ? err.message : err);
      return real;
    }
  }
}

/** One file from several pieces, each cut to its length. The sound and picture are copied, not made again. */
export async function join(pieces: Film[]): Promise<Blob> {
  const m = await import("mediabunny");
  const inputs = pieces.map((p) => new m.Input({ formats: m.ALL_FORMATS, source: new m.BlobSource(p.data) }));
  try {
    const tracks = await Promise.all(
      inputs.map(async (i) => ({ video: await i.getPrimaryVideoTrack(), audio: await i.getPrimaryAudioTrack() })),
    );
    const first = tracks[0]!;
    const looks = first.video && (await first.video.getCodec());
    const sounds = first.audio && (await first.audio.getCodec());
    if (!first.video || !looks) throw new Error("no picture");
    const mp4 = looks === "avc" || looks === "hevc";
    const output = new m.Output({
      format: mp4 ? new m.Mp4OutputFormat({ fastStart: "in-memory" }) : new m.WebMOutputFormat(),
      target: new m.BufferTarget(),
    });
    const picture = new m.EncodedVideoPacketSource(looks);
    output.addVideoTrack(picture, { rotation: await first.video.getRotation() });
    const sound = sounds ? new m.EncodedAudioPacketSource(sounds) : null;
    if (sound) output.addAudioTrack(sound);
    await output.start();

    const starts: number[] = [];
    let from = 0;
    for (const p of pieces) {
      starts.push(from);
      from += p.seconds;
    }
    const zero = await Promise.all(inputs.map((i) => i.getFirstTimestamp()));
    // Both at once: a file needs its sound and picture to arrive side by side.
    const copy = async (kind: "video" | "audio") => {
      for (const [n, piece] of pieces.entries()) {
        const track = tracks[n]![kind];
        if (!track) continue;
        const decoderConfig = (await track.getDecoderConfig()) ?? undefined;
        for await (const packet of new m.EncodedPacketSink(track).packets()) {
          const at = packet.timestamp - zero[n]!;
          if (at >= piece.seconds) break;
          const moved = packet.clone({ timestamp: Math.max(0, at) + starts[n]! });
          if (kind === "video") await picture.add(moved, { decoderConfig } as Parameters<typeof picture.add>[1]);
          else await sound?.add(moved, { decoderConfig } as Parameters<NonNullable<typeof sound>["add"]>[1]);
        }
      }
      (kind === "video" ? picture : sound)?.close();
    };
    await Promise.all([copy("video"), copy("audio")]);
    await output.finalize();
    return new Blob([output.target.buffer!], { type: mp4 ? "video/mp4" : "video/webm" });
  } finally {
    inputs.forEach((i) => i.dispose());
  }
}
