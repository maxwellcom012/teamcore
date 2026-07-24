// Analysis Workspace Engine — Phase 7B.1 (refined 7B.1.1)
//
// Declarative pipeline manifest. Every stage lists its cache key, its
// dependencies, and its compute + assignment functions. The engine derives
// execution order and downstream invalidation from this manifest — no
// hardcoded chains anywhere else.

import {
  buildAnalyticsContext,
  runMetrics,
} from "@/lib/analytics/core/analytics-engine";
import { runIntelligence } from "@/lib/intelligence/core/intelligence-engine";
import { runCoachInsights } from "@/lib/coach-insights/core/insight-engine";
import { runProfiles } from "@/lib/profile/core/profile-engine";
import { runReport } from "@/lib/report/core/report-engine";
import {
  runTemplate,
  type TemplateRunInput,
} from "@/lib/report-template/core/template-engine";
import type { ReportDocument } from "@/lib/report-template/core/template-result";

import type { WorkspaceCache } from "./workspace-cache";
import type { AnalysisWorkspace } from "./workspace-result";
import type {
  WorkspaceAnalytics,
  WorkspaceArtifacts,
  WorkspaceCacheKey,
  WorkspaceCoachInsights,
  WorkspaceContext,
  WorkspaceIntelligence,
  WorkspaceProfiles,
  WorkspaceReport,
} from "./workspace-types";

// -- Stage descriptor ----------------------------------------------------

export interface StageDeps {
  analytics?: WorkspaceAnalytics;
  intelligence?: WorkspaceIntelligence;
  coachInsights?: WorkspaceCoachInsights;
  profiles?: WorkspaceProfiles;
  reportSections?: WorkspaceReport;
  artifacts?: WorkspaceArtifacts;
}

export interface PipelineStage {
  readonly key: WorkspaceCacheKey;
  readonly version: string;
  readonly dependsOn: readonly WorkspaceCacheKey[];
  compute(context: WorkspaceContext, deps: StageDeps): unknown;
  assign(state: AnalysisWorkspace, value: unknown): void;
}

// -- Stages -------------------------------------------------------------
// NOTE: behaviour identical to the pre-refinement hardcoded chain. Only the
// wiring is now declarative.

const analyticsStage: PipelineStage = {
  key: "analytics",
  version: "1.0.0",
  dependsOn: [],
  compute(context) {
    const ctx = buildAnalyticsContext(context.input);
    const metrics = runMetrics(
      ctx,
      context.metricIds ? [...context.metricIds] : undefined,
    );
    const value: WorkspaceAnalytics = { context: ctx, metrics };
    return value;
  },
  assign(state, value) {
    state.analytics = value as WorkspaceAnalytics;
  },
};

const intelligenceStage: PipelineStage = {
  key: "intelligence",
  version: "1.0.0",
  dependsOn: ["analytics"],
  compute(context, deps) {
    const analytics = deps.analytics!;
    const { findings } = runIntelligence({
      analytics: analytics.context,
      metrics: analytics.metrics,
      match: context.match,
    });
    const value: WorkspaceIntelligence = { findings };
    return value;
  },
  assign(state, value) {
    state.intelligence = value as WorkspaceIntelligence;
  },
};

const coachInsightsStage: PipelineStage = {
  key: "coachInsights",
  version: "1.0.0",
  dependsOn: ["analytics", "intelligence"],
  compute(context, deps) {
    const { insights } = runCoachInsights({
      findings: deps.intelligence!.findings,
      metrics: deps.analytics!.metrics,
      match: context.match,
    });
    const value: WorkspaceCoachInsights = { insights };
    return value;
  },
  assign(state, value) {
    state.coachInsights = value as WorkspaceCoachInsights;
  },
};

const profilesStage: PipelineStage = {
  key: "profiles",
  version: "1.0.0",
  dependsOn: ["analytics", "intelligence", "coachInsights"],
  compute(context, deps) {
    const { profiles } = runProfiles({
      insights: deps.coachInsights!.insights,
      findings: deps.intelligence!.findings,
      metrics: deps.analytics!.metrics,
      match: context.match,
    });
    const value: WorkspaceProfiles = { profiles };
    return value;
  },
  assign(state, value) {
    state.profiles = value as WorkspaceProfiles;
  },
};

const reportStage: PipelineStage = {
  key: "reportSections",
  version: "1.0.0",
  dependsOn: ["analytics", "intelligence", "coachInsights", "profiles"],
  compute(context, deps) {
    const { sections } = runReport({
      metrics: deps.analytics!.metrics,
      findings: deps.intelligence!.findings,
      insights: deps.coachInsights!.insights,
      profiles: deps.profiles!.profiles,
      match: context.match,
    });
    const value: WorkspaceReport = { sections };
    return value;
  },
  assign(state, value) {
    state.report = value as WorkspaceReport;
  },
};

const artifactsStage: PipelineStage = {
  key: "artifacts",
  version: "1.0.0",
  dependsOn: ["reportSections"],
  compute(context, deps) {
    const scope = context.analysisScope;
    const documents: ReportDocument[] = [];
    for (const templateId of scope.templates) {
      const runInput: TemplateRunInput = {
        sections: deps.reportSections!.sections,
        match: context.match,
        scope: scope.reportScope,
      };
      documents.push(runTemplate(templateId, runInput));
    }
    const value: WorkspaceArtifacts = { documents };
    return value;
  },
  assign(state, value) {
    const v = value as WorkspaceArtifacts;
    state.artifacts = v;
    // Backward-compat alias — keep `documents` populated in lockstep.
    state.documents = v;
  },
};

// The full manifest, in declaration order. `orderedStages()` performs a
// topological sort so this array's order does not need to be trusted.
export const PIPELINE_MANIFEST: readonly PipelineStage[] = Object.freeze([
  analyticsStage,
  intelligenceStage,
  coachInsightsStage,
  profilesStage,
  reportStage,
  artifactsStage,
]);

// -- Helpers derived from the manifest ---------------------------------

function stageByKey(): Map<WorkspaceCacheKey, PipelineStage> {
  const m = new Map<WorkspaceCacheKey, PipelineStage>();
  for (const s of PIPELINE_MANIFEST) m.set(s.key, s);
  // Alias.
  const art = m.get("artifacts");
  if (art) m.set("documents", art);
  return m;
}

const STAGE_INDEX = stageByKey();

/** Topologically sorted execution order. */
export function orderedStages(): readonly PipelineStage[] {
  const visited = new Set<WorkspaceCacheKey>();
  const out: PipelineStage[] = [];
  const visit = (stage: PipelineStage) => {
    if (visited.has(stage.key)) return;
    visited.add(stage.key);
    for (const dep of stage.dependsOn) {
      const d = STAGE_INDEX.get(dep);
      if (d) visit(d);
    }
    out.push(stage);
  };
  for (const s of PIPELINE_MANIFEST) visit(s);
  return out;
}

/** Direct (one-hop) downstream stages of `key`. */
function directDownstream(key: WorkspaceCacheKey): PipelineStage[] {
  const canonical = key === "documents" ? "artifacts" : key;
  return PIPELINE_MANIFEST.filter((s) => s.dependsOn.includes(canonical));
}

/** Transitive downstream cache keys of `key`, excluding `key` itself. */
export function downstreamKeys(
  key: WorkspaceCacheKey,
): WorkspaceCacheKey[] {
  const seen = new Set<WorkspaceCacheKey>();
  const stack = directDownstream(key).map((s) => s.key);
  while (stack.length) {
    const k = stack.pop()!;
    if (seen.has(k)) continue;
    seen.add(k);
    for (const next of directDownstream(k)) stack.push(next.key);
  }
  return [...seen];
}

/** All stage keys in canonical form (no aliases). */
export function allStageKeys(): WorkspaceCacheKey[] {
  return PIPELINE_MANIFEST.map((s) => s.key);
}

/** Look up a stage by key (accepts the `documents` alias). */
export function getStage(key: WorkspaceCacheKey): PipelineStage | undefined {
  return STAGE_INDEX.get(key);
}

/** Read every cached slot the given stage depends on. */
export function collectDeps(
  stage: PipelineStage,
  cache: WorkspaceCache,
): StageDeps {
  const deps: StageDeps = {};
  for (const key of stage.dependsOn) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (deps as any)[key === "documents" ? "artifacts" : key] = cache.get(key);
  }
  return deps;
}
