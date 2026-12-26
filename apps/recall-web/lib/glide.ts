import { CALM, follow, plain } from "./script";

/*
 * How the script moves while someone reads it aloud. It always glides at the reader's own speed, and the voice only
 * corrects it: a listener hears in bursts, late, and sometimes wrongly, so waiting for each word would hold the reader up.
 * Places are counted in words of the script, times in milliseconds.
 */
export type Glide = {
  /** Where the script shows the reader to be. Never goes back by itself. */
  at: number;
  /** The last place the voice was recognised, and when. */
  heard: number;
  heardAt: number;
  /** When anything at all was last heard. Zero: nothing yet. */
  spokeAt: number;
  /** When the reader began here. */
  since: number;
  /** The reader's speed, in words a minute. */
  pace: number;
  places: { word: number; time: number }[];
};

/** How far the script may run ahead of the voice, for what was said but not yet recognised. */
const LEAD = 6;
/** Without a new word for this long, the reader has paused. */
const QUIET = 2000;
/** With nothing heard at all for this long, the listener is not working well enough to wait for. */
const DEAF = 4000;
/** The speed is worked out over the last few seconds. */
const LATELY = 8000;
/** The share of a gap closed each second: quick to catch up, with no jump. */
const CATCH_UP = 2;
/** At a steady pace the reader may be behind the mark, so the voice is looked for a little way back. */
const BACK = 20;

export const glideFrom = (at: number, time: number, pace = CALM): Glide => ({
  at,
  // The script stops part of the way through a word, but only whole words can be recognised.
  heard: Math.floor(at),
  heardAt: time,
  spokeAt: 0,
  since: time,
  pace,
  places: [],
});

/** Something was heard. `said` is the last stretch of speech, as far as it is known. */
export function hear(g: Glide, words: readonly string[], said: string, time: number): Glide {
  if (!said.split(/\s+/).some((w) => plain(w))) return g;
  const heard = follow(words, g.heard, said);
  if (heard === g.heard) return { ...g, spokeAt: time };
  const places = [...g.places.filter((p) => time - p.time < LATELY), { word: heard, time }];
  const first = places[0]!;
  const took = time - first.time;
  const read = heard - first.word;
  const pace = took >= 2000 && read >= 4 ? Math.min(230, Math.max(90, (read / took) * 60_000)) : g.pace;
  return { ...g, heard, heardAt: time, spokeAt: time, places, pace: g.pace + (pace - g.pace) * 0.4 };
}

/** At a steady pace. */
export function steady(g: Glide, total: number, passed: number, pace: number): Glide {
  const at = Math.min(total, g.at + (pace / 60_000) * passed);
  return { ...g, at, heard: Math.max(g.heard, Math.floor(at) - BACK) };
}

/** With a voice. */
export function withVoice(g: Glide, total: number, time: number, passed: number): Glide {
  // Nothing heard yet: wait a moment for the first words, then go on without them.
  if (!g.spokeAt) return time - g.since < DEAF ? g : steady(g, total, passed, g.pace);
  const speed = g.pace / 60_000;
  const quiet = time - g.spokeAt > QUIET;
  const lead = Math.min(LEAD, speed * (time - g.heardAt));
  const gap = g.heard + lead - g.at;
  let step = (speed * (quiet ? 0 : 1) + (gap * CATCH_UP) / 1000) * passed;
  // Talking, but the words are not recognised: keep going gently, so nobody has to stop and wait.
  if (!quiet && time - g.heardAt > QUIET) step = Math.max(step, speed * 0.6 * passed);
  return { ...g, at: Math.min(total, g.at + Math.max(0, step)) };
}
