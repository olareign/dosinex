import { type CallLine, SAMPLE_CALL, type Speaker } from "@dosinex/recall";

/*
 * The made-up call. The interviewer speaks out loud: in the natural voice when the account has it, in the browser's own
 * voice otherwise. The person's answers appear word by word, as if they were being said.
 */
type Told = { onText: (who: Speaker, text: string) => void; onLine: (line: CallLine) => void };
export type Sample = { hold: (on: boolean) => void; quiet: (on: boolean) => void; close: () => void };

/** Words a second, for the words on screen and for a line nobody can hear. */
const WORDS = 2.7;
/** Sound that has not finished by this long after it should have is given up on. */
const STUCK = 9000;

export function playSample(natural: boolean, silent: boolean, told: Told): Sample {
  // One player for the whole call: a phone only lets a player speak by itself after a tap has started it once.
  const player = new Audio();
  player.muted = silent;
  let at = 0;
  let turn = 0;
  let timers: ReturnType<typeof setTimeout>[] = [];
  const later = (job: () => void, ms: number) => void timers.push(setTimeout(job, ms));

  const hush = () => {
    turn++;
    timers.forEach(clearTimeout);
    timers = [];
    player.pause();
    window.speechSynthesis?.cancel();
  };
  /** Says a line, then calls back once: when it has been said, or when it cannot be. */
  const say = (line: number, text: string, done: () => void) => {
    const mine = turn;
    let over = false;
    const end = () => {
      if (over || mine !== turn) return;
      over = true;
      done();
    };
    const long = (text.split(" ").length / WORDS) * 1000;
    later(end, long + STUCK);
    const browser = () => {
      if (mine !== turn || over) return;
      if (player.muted || !window.speechSynthesis) return later(end, long);
      let started = false;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en";
      u.onstart = () => (started = true);
      u.onend = u.onerror = end;
      speechSynthesis.speak(u);
      // A browser without a voice says nothing about it. The words still take their time.
      later(() => !started && later(end, Math.max(0, long - 1500)), 1500);
    };
    if (!natural) return browser();
    player.onended = end;
    player.src = `/api/voice/sample/${line}`;
    player.play().catch(browser);
  };
  const next = () => {
    const line = SAMPLE_CALL[at];
    if (!line) return;
    const mine = turn;
    const { who, text } = line;
    const speak = () => {
      if (mine !== turn) return;
      const words = text.split(" ");
      const finish = () => {
        at++;
        told.onText(who, "");
        told.onLine({ who, text });
        turn++;
        timers.forEach(clearTimeout);
        timers = [];
        next();
      };
      words.forEach((_, i) => later(() => told.onText(who, words.slice(0, i + 1).join(" ")), 250 + (i / WORDS) * 1000));
      if (who === "them") say(at, text, finish);
      else later(finish, (words.length / WORDS) * 1000 + 500);
    };
    // The first line starts inside the tap itself, which is what lets it be heard.
    if (line.after) later(speak, line.after);
    else speak();
  };
  next();
  return {
    hold(on) {
      hush();
      // A line that was cut off is said again from its start.
      const line = SAMPLE_CALL[at];
      if (line) told.onText(line.who, "");
      if (!on) next();
    },
    quiet(on) {
      player.muted = on;
      if (on) window.speechSynthesis?.cancel();
    },
    close: hush,
  };
}
