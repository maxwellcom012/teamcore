// Assertion helpers for engine outputs. Framework-agnostic: they throw
// plain Errors on failure so they work under vitest/jest/node:test alike.

import type { MetricResult } from "@/lib/analytics/core/metric-result";
import type { IntelligenceFinding } from "@/lib/intelligence/core/intelligence-result";
import type { CoachInsight } from "@/lib/coach-insights/core/insight-result";
import type { TacticalProfile } from "@/lib/profile/core/profile-result";
import type { ReportSection } from "@/lib/report/core/report-result";

function fail(msg: string): never {
  throw new Error(`[test-assert] ${msg}`);
}

// -- Metric ---------------------------------------------------------------

export function assertMetric(metrics: MetricResult[], id: string): MetricResult {
  const m = metrics.find((x) => x.metricId === id);
  if (!m) fail(`Metric not found: ${id}`);
  return m;
}

export function assertMetricTotal(metrics: MetricResult[], id: string, expected: number): void {
  const m = assertMetric(metrics, id);
  if (m.total !== expected) fail(`Metric ${id} total ${m.total} !== ${expected}`);
}

export function assertMetricSuccessRate(
  metrics: MetricResult[],
  id: string,
  min: number,
  max = 1,
): void {
  const m = assertMetric(metrics, id);
  const r = m.successRate;
  if (r == null) fail(`Metric ${id} has no successRate`);
  if (r < min || r > max) fail(`Metric ${id} successRate ${r} outside [${min}, ${max}]`);
}

// -- Finding --------------------------------------------------------------

export function assertFinding(findings: IntelligenceFinding[], id: string): IntelligenceFinding {
  const f = findings.find((x) => x.id === id);
  if (!f) fail(`Finding not found: ${id}`);
  return f;
}

export function assertNoFinding(findings: IntelligenceFinding[], id: string): void {
  if (findings.some((f) => f.id === id)) fail(`Unexpected finding present: ${id}`);
}

// -- Insight --------------------------------------------------------------

export function assertInsight(insights: CoachInsight[], id: string): CoachInsight {
  const i = insights.find((x) => x.id === id);
  if (!i) fail(`Insight not found: ${id}`);
  return i;
}

// -- Profile --------------------------------------------------------------

export function assertProfile(profiles: TacticalProfile[], id: string): TacticalProfile {
  const p = profiles.find((x) => x.id === id);
  if (!p) fail(`Profile not found: ${id}`);
  return p;
}

// -- Report Section -------------------------------------------------------

export function assertSection(sections: ReportSection[], id: string): ReportSection {
  const s = sections.find((x) => x.id === id);
  if (!s) fail(`Report section not found: ${id}`);
  return s;
}

export function assertSectionOrder(sections: ReportSection[], expectedIds: string[]): void {
  const actual = sections.map((s) => s.id);
  const filtered = actual.filter((id) => expectedIds.includes(id));
  const expected = expectedIds.filter((id) => actual.includes(id));
  if (filtered.join(",") !== expected.join(",")) {
    fail(`Section order mismatch: expected ${expected.join(",")}, got ${filtered.join(",")}`);
  }
}

// -- Generic --------------------------------------------------------------

export function assertNonEmpty<T>(arr: readonly T[], label: string): void {
  if (arr.length === 0) fail(`${label} is empty`);
}

export function assertLength<T>(arr: readonly T[], length: number, label: string): void {
  if (arr.length !== length) fail(`${label} length ${arr.length} !== ${length}`);
}
