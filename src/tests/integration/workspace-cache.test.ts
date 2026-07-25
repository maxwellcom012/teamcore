// Workspace Cache — integration.
//
// cache hits/misses, invalidate(), invalidateFrom(), refreshWorkspace(),
// and stage-dependency invalidation.

import { describe, it, expect } from "vitest";
import { createTestWorkspace } from "@/tests/helpers";
import { smallMatchFixture } from "@/tests/fixtures";
import { refreshWorkspace } from "@/lib/workspace/core/workspace-engine";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import { downstreamKeys } from "@/lib/workspace/core/workspace-manifest";

const SCOPE = { templates: ["match_report"] };

describe("integration: workspace cache", () => {
  it("records misses on first run, hits on the second run", () => {
    const f = smallMatchFixture();
    const handle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: SCOPE,
    });
    handle.run();
    const first = handle.get();
    expect(first.diagnostics.cacheMisses).toBeGreaterThan(0);
    expect(first.diagnostics.cacheHits).toBe(0);

    handle.run();
    const second = handle.get();
    expect(second.diagnostics.cacheHits).toBeGreaterThan(0);
    expect(second.diagnostics.runs).toBe(2);
    // Every stage entry from second run should have cached=true.
    for (const key of [
      "analytics",
      "intelligence",
      "coachInsights",
      "profiles",
      "reportSections",
      "artifacts",
    ] as const) {
      expect(second.stages[key]!.cached).toBe(true);
    }
  });

  it("invalidate(key) clears that slot only", () => {
    const f = smallMatchFixture();
    const handle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: SCOPE,
    });
    handle.run();

    handle.invalidate("intelligence");
    const state = handle.get();
    expect(state.intelligence).toBeUndefined();
    // Sibling slots remain.
    expect(state.analytics).toBeDefined();
    expect(state.profiles).toBeDefined();
    expect(handle.cache.has("intelligence")).toBe(false);
    expect(handle.cache.has("analytics")).toBe(true);
  });

  it("invalidateFrom(key) clears the key and every downstream slot", () => {
    const f = smallMatchFixture();
    const handle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: SCOPE,
    });
    handle.run();

    handle.invalidateFrom("intelligence");
    const state = handle.get();
    expect(state.intelligence).toBeUndefined();
    for (const k of downstreamKeys("intelligence")) {
      expect(handle.cache.has(k)).toBe(false);
    }
    // Analytics is upstream — must survive.
    expect(handle.cache.has("analytics")).toBe(true);
    expect(state.analytics).toBeDefined();
  });

  it("refreshWorkspace(handle, key) invalidates downstream and re-runs", () => {
    const f = smallMatchFixture();
    const handle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: SCOPE,
    });
    handle.run();
    const before = handle.get().diagnostics.runs;

    const refreshed = refreshWorkspace(handle, "coachInsights");
    expect(refreshed.status).toBe(WorkspaceStatus.Completed);
    expect(refreshed.diagnostics.runs).toBe(before + 1);
    // Analytics + intelligence were upstream — should be cached hits.
    expect(refreshed.stages.analytics!.cached).toBe(true);
    expect(refreshed.stages.intelligence!.cached).toBe(true);
    // coachInsights + downstream had to recompute.
    expect(refreshed.stages.coachInsights!.cached).toBe(false);
    expect(refreshed.stages.profiles!.cached).toBe(false);
    expect(refreshed.stages.reportSections!.cached).toBe(false);
    expect(refreshed.stages.artifacts!.cached).toBe(false);
  });

  it("invalidateAll clears every slot", () => {
    const f = smallMatchFixture();
    const handle = createTestWorkspace({
      events: f.events,
      orientation: f.orientation,
      analysisScope: SCOPE,
    });
    handle.run();
    handle.invalidateAll();
    const state = handle.get();
    expect(state.analytics).toBeUndefined();
    expect(state.intelligence).toBeUndefined();
    expect(state.artifacts).toBeUndefined();
    expect(Object.keys(state.stages)).toHaveLength(0);
  });
});
