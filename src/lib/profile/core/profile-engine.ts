// Tactical Profile Engine — Phase 6E.2
//
// Sits above the Coach Insights Engine. Consumes only:
//   - CoachInsight[]
//   - IntelligenceFinding[]
//   - MetricResult[]
//   - Optional MatchMetadata
//
// Executes every registered profile and returns the emitted tactical
// identities. Pure, deterministic, no I/O, no LLM, no UI.

import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type { IntelligenceFinding } from "@/lib/intelligence/core/intelligence-result";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";
import {
  buildAnalyticsContext,
  runMetrics,
  type EngineInput,
} from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { runCoachInsights } from "@/lib/coach-insights/core/insight-engine";
import { listProfiles } from "./profile-registry";
import {
  buildProfileContext,
  type ProfileContext,
  type MatchMetadata,
} from "./profile-context";
import type { TacticalProfile } from "./profile-result";

export interface ProfileEngineInput {
  insights: CoachInsight[];
  findings: IntelligenceFinding[];
  metrics: MetricResult[];
  match?: MatchMetadata;
}

export interface ProfileRunResult {
  profiles: TacticalProfile[];
  evaluatedRules: number;
  emittedRules: number;
}

function evaluateRule(
  rule: ReturnType<typeof listProfiles>[number],
  ctx: ProfileContext,
): TacticalProfile | null {
  try {
    return rule.evaluate(ctx) ?? null;
  } catch {
    return null; // rule failures must never crash the engine
  }
}

// Run every registered profile against pre-computed inputs.
export function runProfiles(input: ProfileEngineInput): ProfileRunResult {
  const ctx = buildProfileContext(input);
  const rules = listProfiles();
  const profiles: TacticalProfile[] = [];
  let emitted = 0;
  for (const rule of rules) {
    const p = evaluateRule(rule, ctx);
    if (p) {
      profiles.push(p);
      emitted++;
    }
  }
  return { profiles, evaluatedRules: rules.length, emittedRules: emitted };
}

// One-shot convenience — runs analytics → intelligence → coach insights →
// tactical profiles. No new statistics are computed here.
export function runEngine(
  input: EngineInput,
  options?: { metricIds?: string[]; match?: MatchMetadata },
): ProfileRunResult {
  const analytics = buildAnalyticsContext(input);
  const metrics = runMetrics(analytics, options?.metricIds);
  const intel = runIntelligence({ analytics, metrics, match: options?.match });
  const coach = runCoachInsights({
    findings: intel.findings,
    metrics,
    match: options?.match,
  });
  return runProfiles({
    insights: coach.insights,
    findings: intel.findings,
    metrics,
    match: options?.match,
  });
}

// Ensure built-in tactical profiles self-register on deep imports.
import "../profiles";
