/**
 * One clock for every backup round. Each round fires at the top of the hour, so they all reach the database in the same
 * minute and it wakes once an hour for all of them, not once for each. A round is only a backup: real work starts when
 * something is added, and a failed try sets its own timer.
 */
export const HOUR_MS = 3_600_000;

/** Milliseconds until the next top of the hour, never 0. */
export function untilNextHour(now = Date.now()): number {
  return HOUR_MS - (now % HOUR_MS);
}

export function everyHour(run: () => void): { stop(): void } {
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  const next = () => {
    if (stopped) return;
    timer = setTimeout(() => {
      next();
      run();
    }, untilNextHour());
    timer.unref();
  };
  next();
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

/** A single timer that is moved, never added to: the earliest wait wins until it fires. */
export class OneTimer {
  private timer: NodeJS.Timeout | undefined;
  private at = Infinity;
  constructor(private readonly run: () => void) {}

  /** Fires `run` after `ms`, unless it is already due to fire sooner. Waits longer than an hour are left to the round. */
  set(ms: number): void {
    const wait = Math.max(0, Math.ceil(ms));
    if (wait >= HOUR_MS) return;
    const at = Date.now() + wait;
    if (this.timer && at >= this.at) return;
    clearTimeout(this.timer);
    this.at = at;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.at = Infinity;
      this.run();
    }, wait);
    this.timer.unref();
  }
  /** Milliseconds until it fires, or null when nothing is waiting. */
  left(): number | null {
    return this.timer ? Math.max(0, this.at - Date.now()) : null;
  }
  clear(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.at = Infinity;
  }
}
