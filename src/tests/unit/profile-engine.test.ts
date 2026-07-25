// Tactical Profile Engine — unit tests.

import { describe, it, expect } from "vitest";
import { runProfiles } from "@/lib/profile/core/profile-engine";
import {
  getProfile,
  hasProfile,
  listProfiles,
  registerProfile,
} from "@/lib/profile/core/profile-registry";
import { buildAnalyticsContext, runMetrics } from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { runCoachInsights } from "@/lib/coach-insights/core/insight-engine";
import { mediumMatchFixture } from "@/tests/fixtures";
import { assertNonEmpty } from "@/tests/helpers";

describe("profile: registry", () => {
  it("loads built-in profiles", () => {
    const list = listProfiles();
    assertNonEmpty(list, "listProfiles()");
    const first = list[0]!;
    expect(hasProfile(first.id)).toBe(true);
    expect(getProfile(first.id).id).toBe(first.id);
  });

  it("throws on unknown and rejects duplicates", () => {
    expect(() => getProfile("__missing__")).toThrow(/Unknown tactical profile/);
    const rule = {
      id: "__test_dup_profile__",
      title: "Dup",
      category: "build_up" as const,
      evaluate: () => null,
    };
    registerProfile(rule);
    expect(() => registerProfile(rule)).toThrow(/already registered/);
  });
});

describe("profile: generation & evidence validation", () => {
  it("emits profiles with valid confidence and evidence arrays", () => {
    const f = mediumMatchFixture();
    const analytics = buildAnalyticsContext({ events: f.events, orientation: f.orientation });
    const metrics = runMetrics(analytics);
    const intel = runIntelligence({ analytics, metrics });
    const insights = runCoachInsights({ findings: intel.findings, metrics });
    const result = runProfiles({
      insights: insights.insights,
      findings: intel.findings,
      metrics,
    });

    expect(result.evaluatedRules).toBe(listProfiles().length);
    for (const p of result.profiles) {
      expect(typeof p.id).toBe("string");
      expect(typeof p.style).toBe("string");
      expect(Array.isArray(p.evidence)).toBe(true);
      expect(p.evidence.every((e) => typeof e === "string")).toBe(true);
      expect(p.confidence).toBeGreaterThanOrEqual(0);
      expect(p.confidence).toBeLessThanOrEqual(100);
      expect([
        "build_up",
        "progression",
        "attacking",
        "defensive",
        "transition",
        "possession",
      ]).toContain(p.category);
    }
  });
});
