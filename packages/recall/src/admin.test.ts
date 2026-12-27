import { describe, expect, it } from "vitest";
import {
  DEFAULT_RECALL_SETTINGS,
  describeRecallChanges,
  featureWorks,
  RECALL_FEATURE_GROUPS,
  RECALL_FEATURE_LABEL,
  RECALL_FEATURES,
  type RecallFeature,
  RecallSettings,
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
