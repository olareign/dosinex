import { describe, expect, it } from "vitest";
import {
  DEFAULT_FIELDS,
  DEFAULT_RECALL_SETTINGS,
  describeRecallChanges,
  featureWorks,
  RECALL_FEATURE_GROUPS,
  RECALL_FEATURE_LABEL,
  RECALL_FEATURES,
  type RecallFeature,
  RecallSettings,
  speedFor,
} from "./admin.js";

describe("the feature switches", () => {
  it("has every feature in exactly one group, so none can go missing from the dashboard", () => {
    expect(RECALL_FEATURE_GROUPS.flatMap((g) => g.features).toSorted()).toEqual([...RECALL_FEATURES].toSorted());
  });
  it("counts a feature as working only while the one it needs is on", () => {
    const on = DEFAULT_RECALL_SETTINGS.features;
    expect(featureWorks(on, "screenshots")).toBe(true);
    expect(featureWorks({ ...on, live: false }, "screenshots")).toBe(false);
    expect(featureWorks({ ...on, screenshots: false }, "screenshots")).toBe(false);
  });
  it("follows what a feature needs all the way, and never in a circle", () => {
    const { features } = DEFAULT_RECALL_SETTINGS;
    const on = { ...features, passes: true, sharing: true, shareEmails: true };
    expect(featureWorks(on, "shareEmails")).toBe(true);
    expect(featureWorks({ ...on, passes: false }, "shareEmails")).toBe(false);
    for (const start of RECALL_FEATURES) {
      const seen = new Set<string>();
      for (let f: RecallFeature | undefined = start; f; f = RECALL_FEATURE_LABEL[f].needs) {
        expect(seen).not.toContain(f);
        seen.add(f);
      }
    }
  });
});

describe("video in each plan", () => {
  it("fills in what settings saved before it leave out", () => {
    const { freeVideo: _, ...older } = structuredClone(DEFAULT_RECALL_SETTINGS);
    const passes = older.passes.map(({ videoMinutes, videoDownloads, videoSpaceMb, ...p }) => p);
    expect(RecallSettings.parse({ ...older, passes })).toEqual(DEFAULT_RECALL_SETTINGS);
  });
  it("says each change in plain words, and refuses a length the recorder cannot make", () => {
    const now = structuredClone(DEFAULT_RECALL_SETTINGS);
    now.passes[2].videoSpaceMb = 2000;
    now.freeVideo.videoDownloads = 2;
    expect(describeRecallChanges(DEFAULT_RECALL_SETTINGS, now)).toEqual([
      "30-day pass, online space: 1 GB to 2 GB",
      "Without a pass, videos to download: 1 to 2",
    ]);
    now.passes[0].videoMinutes = 21;
    expect(RecallSettings.safeParse(now).success).toBe(false);
  });
});

describe("the speeds on the desktop card", () => {
  const { speeds } = DEFAULT_RECALL_SETTINGS;
  it("changes only how hard the AI thinks, and runs as calls always did when no speed is sent", () => {
    expect(speedFor(DEFAULT_RECALL_SETTINGS, "fast")).toEqual({ effort: "low", cap: null });
    expect(speedFor(DEFAULT_RECALL_SETTINGS, "balanced").effort).toBe("medium");
    expect(speedFor(DEFAULT_RECALL_SETTINGS, "deep").effort).toBe("high");
    expect(speedFor(DEFAULT_RECALL_SETTINGS, undefined).effort).toBe("low");
    expect(speedFor({ speeds: { ...speeds, shown: false } }, "deep").effort).toBe("low");
  });
  it("refuses speeds that do not really differ, so Deep never secretly means Balanced", () => {
    const same = { ...DEFAULT_RECALL_SETTINGS, speeds: { ...speeds, deep: { effort: "medium", cap: null } } };
    const r = RecallSettings.safeParse(same);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/more thinking than the one before/);
    const backwards = { ...DEFAULT_RECALL_SETTINGS, speeds: { ...speeds, fast: { effort: "max", cap: null } } };
    expect(RecallSettings.safeParse(backwards).success).toBe(false);
  });
  it("keeps a limit within reason", () => {
    const at = (cap: number) => ({ ...DEFAULT_RECALL_SETTINGS, speeds: { ...speeds, fast: { effort: "low", cap } } });
    expect(RecallSettings.safeParse(at(999)).success).toBe(false);
    expect(RecallSettings.safeParse(at(8001)).success).toBe(false);
    expect(RecallSettings.safeParse(at(2000)).success).toBe(true);
  });
  it("lets a dashboard from before speeds still save, and says each change in plain words", () => {
    const { speeds: _, ...older } = DEFAULT_RECALL_SETTINGS;
    expect(RecallSettings.parse(older).speeds).toEqual(speeds);
    const now = {
      ...DEFAULT_RECALL_SETTINGS,
      speeds: { ...speeds, shown: false, deep: { effort: "max" as const, cap: 6000 } },
    };
    expect(describeRecallChanges(DEFAULT_RECALL_SETTINGS, now)).toEqual([
      "Speeds on the card: Shown to Hidden",
      "Deep thinking: High to Highest",
      "Deep limit: usual limit to 6,000 words of thinking and answer",
    ]);
  });
});

describe("the fields of work on the desktop card", () => {
  const base = DEFAULT_RECALL_SETTINGS;
  it("start with the usual list, and an older dashboard can still save", () => {
    const { fields: _, ...older } = base;
    expect(RecallSettings.parse(older).fields).toEqual(DEFAULT_FIELDS);
  });
  it("refuse an empty list, a field twice, or one letter", () => {
    expect(RecallSettings.safeParse({ ...base, fields: [] }).success).toBe(false);
    expect(RecallSettings.safeParse({ ...base, fields: ["Mobile", "mobile"] }).success).toBe(false);
    expect(RecallSettings.safeParse({ ...base, fields: ["A"] }).success).toBe(false);
  });
  it("say in history what was added, removed or moved", () => {
    expect(describeRecallChanges(base, { ...base, fields: [...base.fields, "Security"] })).toContain(
      "Fields of work added: Security",
    );
    expect(describeRecallChanges(base, { ...base, fields: base.fields.slice(1) })).toContain(
      "Fields of work removed: General",
    );
    expect(describeRecallChanges(base, { ...base, fields: [...base.fields].reverse() })).toContain(
      "Fields of work put in a new order",
    );
  });
});
