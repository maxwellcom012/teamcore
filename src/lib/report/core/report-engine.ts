// Report Engine — Phase 7A.1
//
// Sits above the Tactical Profile Engine. Consumes only:
//   - MetricResult[]
//   - IntelligenceFinding[]
//   - CoachInsight[]
//   - TacticalProfile[]
//   - Optional MatchMetadata
//
// Executes every registered section and returns the assembled report.
// Pure, deterministic, no I/O, no LLM, no UI, no calculations.

import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type { IntelligenceFinding } from "@/lib/intelligence/core/intelligence-result";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";
import type { TacticalProfile } from "@/lib/profile/core/profile-result";
import {
  buildAnalyticsContext,
  runMetrics,
  type EngineInput,
} from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { runCoachInsights } from "@/lib/coach-insights/core/insight-engine";
import { runProfiles } from "@/lib/profile/core/profile-engine";
import { listReportSections } from "./report-registry";
import {
  buildReportContext,
  type ReportContext,
  type MatchMetadata,
} from "./report-context";
import type { ReportSection } from "./report-result";

export interface ReportEngineInput {
  metrics: MetricResult[];
  findings: IntelligenceFinding[];
  insights: CoachInsight[];
  profiles: TacticalProfile[];
  match?: MatchMetadata;
}

export interface ReportRunResult {
  sections: ReportSection[];
  evaluatedSections: number;
  emittedSections: number;
}

function evaluateSection(
  section: ReturnType<typeof listReportSections>[number],
  ctx: ReportContext,
): ReportSection | null {
  try {
    return section.evaluate(ctx) ?? null;
  } catch {
    return null; // section failures must never crash the engine
  }
}

// Run every registered section against pre-computed inputs.
export function runReport(input: ReportEngineInput): ReportRunResult {
  const ctx = buildReportContext(input);
  const sections = listReportSections();
  const out: ReportSection[] = [];
  let emitted = 0;
  for (const s of sections) {
    const rendered = evaluateSection(s, ctx);
    if (rendered) {
      out.push(rendered);
      emitted++;
    }
  }
  // Stable canonical order for downstream consumers.
  out.sort((a, b) => a.order - b.order);
  return { sections: out, evaluatedSections: sections.length, emittedSections: emitted };
}

// One-shot convenience — runs analytics → intelligence → coach insights →
// profiles → report. No new statistics are computed here.
export function runEngine(
  input: EngineInput,
  options?: { metricIds?: string[]; match?: MatchMetadata },
): ReportRunResult {
  const analytics = buildAnalyticsContext(input);
  const metrics = runMetrics(analytics, options?.metricIds);
  const intel = runIntelligence({ analytics, metrics, match: options?.match });
  const coach = runCoachInsights({
    findings: intel.findings,
    metrics,
    match: options?.match,
  });
  const profiles = runProfiles({
    insights: coach.insights,
    findings: intel.findings,
    metrics,
    match: options?.match,
  });
  return runReport({
    metrics,
    findings: intel.findings,
    insights: coach.insights,
    profiles: profiles.profiles,
    match: options?.match,
  });
}

// Ensure built-in report sections self-register on deep imports.
import "../sections";
