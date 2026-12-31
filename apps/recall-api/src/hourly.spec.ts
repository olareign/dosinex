import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { everyHour, HOUR_MS, OneTimer, untilNextHour } from "./hourly.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the hourly round", () => {
  it("fires at the top of every hour, so all the backups wake the database together", () => {
    vi.setSystemTime(new Date("2026-12-31T10:17:30Z"));
    expect(untilNextHour()).toBe(42.5 * 60_000);
    const fired: string[] = [];
    const a = everyHour(() => fired.push(`a ${new Date().toISOString().slice(11, 16)}`));
    const b = everyHour(() => fired.push(`b ${new Date().toISOString().slice(11, 16)}`));
    vi.advanceTimersByTime(42 * 60_000);
    expect(fired).toEqual([]);
    vi.advanceTimersByTime(2 * HOUR_MS);
    expect(fired).toEqual(["a 11:00", "b 11:00", "a 12:00", "b 12:00"]);
    a.stop();
    b.stop();
    vi.advanceTimersByTime(3 * HOUR_MS);
    expect(fired).toHaveLength(4);
  });

  it("is never 0, even exactly on the hour", () => {
    vi.setSystemTime(new Date("2026-12-31T10:00:00Z"));
    expect(untilNextHour()).toBe(HOUR_MS);
  });
});

describe("the retry timer", () => {
  it("keeps one timer, moved earlier and never later", () => {
    const run = vi.fn();
    const t = new OneTimer(run);
    t.set(20_000);
    t.set(30_000);
    expect(t.left()).toBe(20_000);
    t.set(5_000);
    expect(t.left()).toBe(5_000);
    vi.advanceTimersByTime(5_000);
    expect(run).toHaveBeenCalledTimes(1);
    expect(t.left()).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("leaves a wait of an hour or more to the round, and can be cleared", () => {
    const run = vi.fn();
    const t = new OneTimer(run);
    t.set(HOUR_MS);
    expect(t.left()).toBeNull();
    t.set(-50);
    expect(t.left()).toBe(0);
    t.clear();
    vi.advanceTimersByTime(10);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("the server", () => {
  it("has no repeating timer left anywhere, so nothing keeps the database awake", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") && !p.endsWith(".spec.ts") ? [p] : [];
      });
    const polling = files(import.meta.dirname).filter((f) => /\bsetInterval\(/.test(readFileSync(f, "utf8")));
    expect(polling).toEqual([]);
  });
});
