// Read-only view over Metrics + Findings + Insights + Profiles + Match
// Metadata. Every report section receives this and touches nothing else.

import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type { IntelligenceFinding } from "@/lib/intelligence/core/intelligence-result";
import type { MatchMetadata } from "@/lib/intelligence/core/intelligence-context";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";
import type { TacticalProfile } from "@/lib/profile/core/profile-result";

export type { MatchMetadata };

export interface ReportContext {
  metrics: ReadonlyMap<string, MetricResult>;
  findings: ReadonlyMap<string, IntelligenceFinding>;
  insights: ReadonlyMap<string, CoachInsight>;
  profiles: ReadonlyMap<string, TacticalProfile>;
  match: MatchMetadata;

  getMetric(id: string): MetricResult | undefined;
  getFinding(id: string): IntelligenceFinding | undefined;
  getInsight(id: string): CoachInsight | undefined;
  getProfile(id: string): TacticalProfile | undefined;

  hasMetric(id: string): boolean;
  hasFinding(id: string): boolean;
  hasInsight(id: string): boolean;
  hasProfile(id: string): boolean;
}

export function buildReportContext(input: {
  metrics: MetricResult[];
  findings: IntelligenceFinding[];
  insights: CoachInsight[];
  profiles: TacticalProfile[];
  match?: MatchMetadata;
}): ReportContext {
  const metricsById = new Map<string, MetricResult>();
  for (const m of input.metrics) metricsById.set(m.metricId, m);

  const findingsById = new Map<string, IntelligenceFinding>();
  for (const f of input.findings) findingsById.set(f.id, f);

  const insightsById = new Map<string, CoachInsight>();
  for (const i of input.insights) insightsById.set(i.id, i);

  const profilesById = new Map<string, TacticalProfile>();
  for (const p of input.profiles) profilesById.set(p.id, p);

  return {
    metrics: metricsById,
    findings: findingsById,
    insights: insightsById,
    profiles: profilesById,
    match: input.match ?? {},

    getMetric: (id) => metricsById.get(id),
    getFinding: (id) => findingsById.get(id),
    getInsight: (id) => insightsById.get(id),
    getProfile: (id) => profilesById.get(id),

    hasMetric: (id) => metricsById.has(id),
    hasFinding: (id) => findingsById.has(id),
    hasInsight: (id) => insightsById.has(id),
    hasProfile: (id) => profilesById.has(id),
  };
}
