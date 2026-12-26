import { describe, expect, it } from "vitest";
import {
  DEFAULT_RECALL_SETTINGS,
  featureWorks,
  RECALL_FEATURE_GROUPS,
  RECALL_FEATURE_LABEL,
  RECALL_FEATURES,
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
  it("never makes a feature need one that needs another", () => {
    for (const { needs } of Object.values(RECALL_FEATURE_LABEL))
      if (needs) expect(RECALL_FEATURE_LABEL[needs].needs).toBeUndefined();
  });
});
