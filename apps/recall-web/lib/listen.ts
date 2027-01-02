/*
 * Turning speech into words online. The microphone opens and starts keeping sound at once; the connection is made
 * meanwhile, and what was said before it was ready is sent first. So nobody waits, and no first word is lost.
 */
import { type ListenPass, NOT_OURS } from "@dosinex/recall";
import { type Run, runsOf, type Word } from "./voices";

/** Online listening is not on offer now, before a word was heard. The device can take over. */
export class NotOnline extends Error {
  override name = "NotOnline";
}
export type Heard = {
  /** The microphone is open: from here on, every word is kept. */
  onOpen: () => void;
  /** The words still being worked out. */
  onText: (text: string) => void;
  /** A finished stretch of speech. `part` names it, for when its voices are known a moment later. */
  onLine: (text: string, part?: string) => void;
  /** Who said what in a stretch that was already told. */
  onVoices?: (part: string, runs: Run[]) => void;
  /** Two voices turned out to be one person. */
  onSame?: (from: string, to: string) => void;
  /**
   * The connection broke, or is back. Whoever hears this waits for as long as it takes: sound is kept meanwhile, and
   * nobody is told that listening ended. Without it, a few tries are made and the device takes over.
   */
  onBreak?: (broken: boolean) => void;
  /** Listening ended by itself. */
  onLost: () => void;
  /** The service will not listen now, however often it is asked. The device can. Without it, listening is lost. */
  onAway?: () => void;
};
/** `apart`: voices are being told apart. */
export type Listener = {
  apart?: boolean;
  mute: (on: boolean) => void;
  /** Makes a fresh connection now. What is said meanwhile is kept. */
  again?: () => void;
  stop: () => Promise<void>;
  close: () => void;
};

const MOST_TERMS = 100;
const MOST_LETTERS = 1000;
/** Names from the job and the person's CV, inside what the service accepts. */
export function terms(hints: string[]): string[] {
  let letters = 0;
  return hints
    .map((h) =>
      h
        .replace(/[<>{}[\]\\]/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((h) => h && h.length < 50 && h.split(" ").length <= 5)
    .slice(0, MOST_TERMS)
    .filter((h) => (letters += h.length) <= MOST_LETTERS);
}
const base64 = (piece: Int16Array): string => {
  let s = "";
  for (const b of new Uint8Array(piece.buffer, piece.byteOffset, piece.byteLength)) s += String.fromCharCode(b);
  return btoa(s);
};
type Told = {
  message_type?: string;
  text?: string;
  error?: unknown;
  segment_index?: number;
  words?: Word[];
  from_speaker_id?: string;
  to_speaker_id?: string;
};
/** About a minute of sound waiting for a connection. Older sound is let go. */
const MOST_WAITING = 600;
const TRIES = 3;
/** While a call goes on, trying never stops. Between two tries nobody waits longer than this. */
const MOST_BETWEEN = 4000;
/** The service itself said no, so asking for ever is no use. */
const REFUSALS = 6;
/**
 * A network that changed or froze does not close a connection: it only stops answering. So it counts as dead when this
 * much is stuck on its way out (about ten seconds of sound) ...
 */
const STUCK = 430_000;
/** ... or when nothing came back for this many loud pieces, a tenth of a second each. */
const DEAF = 150;
const LOUD = 1200;
/** From an open microphone to being heard. After this the device takes over, so nobody is left waiting. */
const MOST_START = 8000;
/** Sound arrives many times a second, even in a silent room. After this long without any, something broke. */
const MOST_QUIET = 3000;
const REWIRES = 4;
// Nothing is played, so no speaker is asked for: one that fails or is unplugged must not stop the listening.
export const NO_SPEAKER = { sinkId: { type: "none" } } as AudioContextOptions;

/** This many connections in a row that end before they hear anything: the service is no use right now. */
const NO_USE = 4;
/** A connection that heard something, or stood this long, was a good one. */
const STOOD = 60_000;
/** The longest wait after connections that end as soon as they start. */
const MOST_AFTER_SHORT = 15_000;

/** `after`: why the last connection ended, for the server's log. Never anything that was said. */
async function pass(after?: string): Promise<string> {
  const res = await fetch("/api/voice/listen", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(after ? { after } : {}),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  const body = res?.ok ? ((await res.json().catch(() => null)) as { pass: ListenPass } | null) : null;
  if (!body?.pass) throw new NotOnline(res && (res.ok || res.status === 401) ? "refused" : "no pass");
  return body.pass.address;
}

/** One person speaking to this device. Anything playing from its speakers is taken out. */
const ONE_PERSON: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};
/**
 * Everyone in the room, with the other side of a call coming out of the speakers. Taking out "echo" would take out
 * exactly that voice, and taking out "noise" would thin it, so neither is asked for.
 */
export const WHOLE_ROOM: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: true,
};
export const microphone = (audio = ONE_PERSON) => navigator.mediaDevices.getUserMedia({ audio });

export async function listenOnline(
  hints: string[],
  heard: Heard,
  open = () => microphone(),
  /** Several people share this sound, so say which voice each word is in. */
  apart = false,
): Promise<Listener> {
  // Refused or missing: the person is told, and no other listener would do better.
  let media = await open();
  let sound = new AudioContext(NO_SPEAKER);
  let lastSound = 0;
  let rewired = 0;
  let guard: ReturnType<typeof setInterval> | undefined;
  let socket: WebSocket | null = null;
  let waiting: Int16Array[] = [];
  let muted = false;
  let over = false;
  let failed = 0;
  /** Connections in a row that ended before they heard anything. Without a pause they would use up a day's share in minutes. */
  let short = 0;
  let why = "";
  let since = 0;
  let wasGood = false;
  const good = () => {
    wasGood = true;
    short = 0;
  };
  const patient = heard.onBreak !== undefined;
  let trying = false;
  /** Ends the wait before the next try. */
  let hurry: (() => void) | null = null;
  let loud = 0;
  let deaf = DEAF;
  const online = () => hurry?.();
  if (patient) globalThis.addEventListener?.("online", online);
  let live = "";
  let ending: (() => void) | null = null;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let flushed: (() => void) | null = null;
  let node: AudioWorkletNode | null = null;

  const close = () => {
    over = true;
    hurry?.();
    globalThis.removeEventListener?.("online", online);
    clearInterval(guard);
    media.getTracks().forEach((t) => t.stop());
    socket?.close();
    socket = null;
    if (sound.state !== "closed") void sound.close();
  };
  const away = () => {
    if (over) return;
    line(live);
    const had = socket;
    close();
    // Turned away before it had begun: whoever is starting hears it as a failure to start.
    if (!had && !since) return;
    (heard.onAway ?? heard.onLost)();
  };
  const send = (piece: Int16Array | null) =>
    socket!.send(
      JSON.stringify({
        message_type: "input_audio_chunk",
        audio_base_64: piece ? base64(piece) : "",
        commit: !piece,
        sample_rate: 16_000,
      }),
    );
  const take = (piece: Int16Array) => {
    lastSound = performance.now();
    rewired = 0;
    if (muted || over) return;
    if (socket) {
      if (piece.some((v) => v > LOUD)) loud++;
      return send(piece);
    }
    waiting.push(piece);
    if (waiting.length > MOST_WAITING) waiting.shift();
  };
  const line = (text: string, part?: string) => {
    live = "";
    heard.onText("");
    if (text.trim()) heard.onLine(text.trim(), part);
  };
  const connect = async (address?: string): Promise<void> => {
    const at = new URL(address ?? (await pass(why)));
    for (const t of terms(hints)) at.searchParams.append("keyterms", t);
    if (apart) at.searchParams.set("diarize", "true");
    // Voices are numbered from nought again on every connection.
    const session = crypto.randomUUID().slice(0, 8);
    const ws = new WebSocket(at);
    await new Promise<void>((ready, fail) => {
      const slow = setTimeout(() => (ws.close(), fail(new NotOnline("slow"))), 8000);
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as Told;
        loud = 0;
        if (m.message_type === "session_started") {
          clearTimeout(slow);
          if (over) return ws.close();
          socket = ws;
          failed = 0;
          since = performance.now();
          wasGood = false;
          const kept = waiting;
          waiting = [];
          kept.forEach(send);
          ready();
        } else if (m.message_type === "partial_transcript") {
          deaf = DEAF;
          if (m.text) good();
          live = m.text ?? "";
          heard.onText(live);
        } else if (m.message_type === "committed_transcript") {
          if (m.text) good();
          // At the end an empty reply must not wipe out words the person already saw.
          line(ending ? m.text || live : (m.text ?? ""), `${session}/${m.segment_index}`);
          // A stretch finished just before stopping can arrive first, so wait a moment for the last one.
          if (ending) {
            clearTimeout(settle);
            settle = setTimeout(ending, 250);
          }
        } else if (m.message_type === "diarized_transcript") {
          if (m.words) heard.onVoices?.(`${session}/${m.segment_index}`, runsOf(m.words, session));
        } else if (m.message_type === "speakers_merged") {
          if (m.from_speaker_id && m.to_speaker_id)
            heard.onSame?.(`${session}:${m.from_speaker_id}`, `${session}:${m.to_speaker_id}`);
        } else if (m.error !== undefined) {
          console.error("[speech]", m.message_type);
          why = m.message_type ?? "";
          if (NOT_OURS.includes(why)) {
            // Asking again would only end the same way. The server is told, so an admin can put it right.
            void pass(`${why} after ${since ? Math.round((performance.now() - since) / 1000) : 0}s`).catch(
              () => undefined,
            );
            return away();
          }
          ws.close();
        }
      };
      ws.onclose = (e) => {
        clearTimeout(slow);
        const stood = since ? Math.round((performance.now() - since) / 1000) : 0;
        if (socket !== ws) return fail(new NotOnline("closed"));
        socket = null;
        if (ending) return ending();
        if (over) return;
        if (performance.now() - since > STOOD) good();
        if (!wasGood) short++;
        why = `${why || `closed_${e.code}`} after ${stood}s`;
        // What was still being worked out would be lost with the connection.
        line(live);
        void again();
      };
    });
  };
  /** Waits, unless the person or the network says that now is a good time. */
  const rest = (ms: number) =>
    new Promise<void>((r) => {
      const t = setTimeout(r, ms);
      hurry = () => (clearTimeout(t), r());
    }).finally(() => (hurry = null));
  const again = async () => {
    // While paused nothing is lost; the line is picked up again when the person carries on.
    if (muted || trying) return;
    trying = true;
    let refused = 0;
    let told = false;
    while (!over && !socket && !muted && refused < REFUSALS && short < NO_USE && (patient || failed < TRIES)) {
      // A side that only had nothing to say is not a call that broke.
      if (!told && !why.startsWith("insufficient_audio_activity")) heard.onBreak?.((told = true));
      if (short > 1) await rest(Math.min(500 * 2 ** (short - 1), MOST_AFTER_SHORT));
      if (over || muted) break;
      failed++;
      try {
        await connect();
      } catch (err) {
        if (err instanceof NotOnline && err.message === "refused") refused++;
        await rest(Math.min(400 * failed, MOST_BETWEEN));
      }
      why = "";
    }
    trying = false;
    if (over || muted) return;
    if (socket) return heard.onBreak?.(false);
    if (short >= NO_USE) return away();
    close();
    heard.onLost();
  };
  /** Leaves a connection behind without waiting for its goodbye, which a dead one never says. */
  const renew = () => {
    const old = socket;
    if (!old) return hurry?.();
    socket = null;
    old.onmessage = old.onclose = null;
    old.close();
    loud = 0;
    line(live);
    void again();
  };

  /** From the microphone to `take`. */
  const wire = async () => {
    const mine = sound;
    await mine.audioWorklet.addModule("/mic.js");
    // Closed, or replaced, while that loaded.
    if (over || mine !== sound) return;
    node = new AudioWorkletNode(mine, "mic", { numberOfOutputs: 0 });
    node.port.onmessage = (e: MessageEvent<Int16Array | "flushed">) =>
      e.data === "flushed" ? flushed?.() : take(e.data);
    mine.createMediaStreamSource(media).connect(node);
    lastSound = performance.now();
    void mine.resume();
  };
  /** The page must never say "Listening" while nothing is heard. */
  const check = async () => {
    if (over) return;
    if (patient && socket && !muted) {
      if (loud > deaf) {
        // Loud, but perhaps only music. Each time it was no use, the next try waits twice as long.
        deaf *= 2;
        console.warn("[speech] no answer, connecting again");
        return renew();
      }
      if (socket.bufferedAmount > STUCK) return renew();
    }
    // A source that ended, such as a headset that was unplugged, can go on giving silence.
    const gone = () => media.getTracks().every((t) => t.readyState === "ended");
    if (!gone() && performance.now() - lastSound < MOST_QUIET) return;
    // A microphone that was unplugged, or a headset that took over: the one in use now is opened instead.
    if (patient && gone()) media = await open().catch(() => media);
    if (over) return media.getTracks().forEach((t) => t.stop());
    if (++rewired > REWIRES || gone()) {
      line(live);
      close();
      return heard.onLost();
    }
    console.warn("[speech] no sound, listening again");
    lastSound = performance.now();
    if (sound.state !== "closed") void sound.close();
    sound = new AudioContext(NO_SPEAKER);
    await wire().catch(() => undefined);
  };

  const begin = async () => {
    const address = pass();
    // Its failure is dealt with below, after the microphone is set up.
    address.catch(() => undefined);
    await wire();
    heard.onOpen();
    guard = setInterval(() => void check(), 1000);
    await connect(await address).catch((err: unknown) => {
      // Hearing the call matters more than knowing who spoke.
      if (!apart || over) throw err;
      console.warn("[speech] voices cannot be told apart, listening without");
      apart = false;
      return connect();
    });
  };
  let late: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      begin(),
      new Promise<never>((_, fail) => (late = setTimeout(() => fail(new NotOnline("slow")), MOST_START))),
    ]);
  } catch (err) {
    close();
    throw err instanceof NotOnline ? err : new NotOnline("could not start", { cause: err });
  } finally {
    clearTimeout(late);
  }
  return {
    apart,
    mute(on) {
      muted = on;
      if (on) return;
      // A connection that sat still through a pause may be long dead, so carrying on starts with a fresh one.
      if (socket && patient) renew();
      else if (!socket) void again();
    },
    again: renew,
    async stop() {
      // The last syllables are still in the microphone's hands.
      await new Promise<void>((done) => {
        flushed = done;
        setTimeout(done, 200);
        node?.port.postMessage("flush");
      });
      media.getTracks().forEach((t) => t.stop());
      if (socket)
        await new Promise<void>((done) => {
          ending = done;
          setTimeout(done, 2500);
          send(null);
        });
      if (live) line(live);
      close();
    },
    close,
  };
}
