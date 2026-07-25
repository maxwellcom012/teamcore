// Pipeline Diagnostics — Phase 10D
//
// Pure read-only inspection helpers. Never mutate. Never rerun engines.

import { listMetrics } from "@/lib/analytics/core/metric-registry";
import { listIntelligence } from "@/lib/intelligence/core/intelligence-registry";
import { listInsights } from "@/lib/coach-insights/core/insight-registry";
import { listProfiles } from "@/lib/profile/core/profile-registry";
import { listReportSections } from "@/lib/report/core/report-registry";
import { listReportTemplates } from "@/lib/report-template/core/template-registry";
import { listExporters } from "@/lib/export-manager/core/export-registry";

import type { AnalysisWorkspace } from "../core/workspace-result";
import type {
  StageExecutionMeta,
  WorkspaceCacheKey,
} from "../core/workspace-types";
import type {
  PipelineSummary,
  RegistryCounts,
  StageTimingSummary,
} from "./pipeline-summary";

export function readRegistryCounts(): RegistryCounts {
  return {
    metrics: listMetrics().length,
    intelligence: listIntelligence().length,
    insights: listInsights().length,
    profiles: listProfiles().length,
    reportSections: listReportSections().length,
    reportTemplates: listReportTemplates().length,
    exporters: listExporters().length,
  };
}

export function summarizeMetricsByCategory(
  workspace: AnalysisWorkspace,
): Record<string, number> {
  const out: Record<string, number> = {};
  const metrics = workspace.analytics?.metrics ?? [];
  for (const m of metrics) {
    const key = m.category ?? "other";
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

export function readStageTimings(
  workspace: AnalysisWorkspace,
): StageTimingSummary[] {
  const out: StageTimingSummary[] = [];
  const stages = workspace.stages ?? {};
  for (const key of Object.keys(stages) as WorkspaceCacheKey[]) {
    const meta: StageExecutionMeta | undefined = stages[key];
    if (!meta) continue;
    out.push({
      key: meta.key,
      version: meta.version,
      duration: meta.duration,
      cached: meta.cached,
      startedAt: meta.startedAt,
      finishedAt: meta.finishedAt,
      error: meta.error,
    });
  }
  return out;
}

export function buildPipelineSummary(
  workspace: AnalysisWorkspace,
): PipelineSummary {
  const analytics = workspace.analytics;
  const events = analytics?.context.events ?? [];
  const possessions = analytics?.context.possessions ?? [];
  const metrics = analytics?.metrics ?? [];

  const stages = readStageTimings(workspace);
  const totalDuration = stages.reduce((acc, s) => acc + (s.duration || 0), 0);

  return {
    workspaceId: workspace.id,
    status: workspace.status,
    eventCount: events.length,
    possessionCount: possessions.length,
    metricCount: metrics.length,
    metricsByCategory: summarizeMetricsByCategory(workspace),
    findingCount: workspace.intelligence?.findings.length ?? 0,
    insightCount: workspace.coachInsights?.insights.length ?? 0,
    profileCount: workspace.profiles?.profiles.length ?? 0,
    reportSectionCount: workspace.report?.sections.length ?? 0,
    documentCount: workspace.artifacts?.documents.length ?? 0,
    registries: readRegistryCounts(),
    stages,
    totalDuration,
  };
}
