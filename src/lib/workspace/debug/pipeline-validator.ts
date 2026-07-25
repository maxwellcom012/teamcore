// Pipeline Diagnostics — Phase 10D
//
// Pure validator over an existing AnalysisWorkspace. Never reruns
// engines, never mutates, never writes cache. Inspects already-produced
// artifacts and reports gaps and dangling references.

import type { AnalysisWorkspace } from "../core/workspace-result";
import { WorkspaceStatus, type WorkspaceCacheKey } from "../core/workspace-types";
import { buildPipelineSummary } from "./pipeline-debug";
import type {
  PipelineError,
  PipelineWarning,
  ValidationResult,
  RegistryCounts,
} from "./pipeline-summary";

function checkRegistries(
  registries: RegistryCounts,
  warnings: PipelineWarning[],
): void {
  (Object.keys(registries) as Array<keyof RegistryCounts>).forEach((k) => {
    if (registries[k] === 0) {
      warnings.push({
        kind: "registry_empty",
        registry: k,
        message: `Registry "${k}" is empty — plugin side-effects may not have loaded.`,
      });
    }
  });
}

function checkStageOutputs(
  workspace: AnalysisWorkspace,
  warnings: PipelineWarning[],
): void {
  const empties: Array<[WorkspaceCacheKey, number]> = [
    ["analytics", workspace.analytics?.metrics.length ?? 0],
    ["intelligence", workspace.intelligence?.findings.length ?? 0],
    ["coachInsights", workspace.coachInsights?.insights.length ?? 0],
    ["profiles", workspace.profiles?.profiles.length ?? 0],
    ["reportSections", workspace.report?.sections.length ?? 0],
    ["artifacts", workspace.artifacts?.documents.length ?? 0],
  ];
  for (const [stage, count] of empties) {
    if (count === 0) {
      warnings.push({
        kind: "empty_stage",
        stage,
        message: `Stage "${stage}" produced 0 items.`,
      });
    }
  }
}

function checkDependencies(
  workspace: AnalysisWorkspace,
  warnings: PipelineWarning[],
): void {
  const metricIds = new Set(
    (workspace.analytics?.metrics ?? []).map((m) => m.metricId),
  );
  const findingIds = new Set(
    (workspace.intelligence?.findings ?? []).map((f) => f.id),
  );
  const insightIds = new Set(
    (workspace.coachInsights?.insights ?? []).map((i) => i.id),
  );
  const profileIds = new Set(
    (workspace.profiles?.profiles ?? []).map((p) => p.id),
  );
  const sectionIds = new Set(
    (workspace.report?.sections ?? []).map((s) => s.id),
  );

  // Insight → supporting findings & metrics
  for (const insight of workspace.coachInsights?.insights ?? []) {
    for (const fid of insight.supportingFindings ?? []) {
      if (!findingIds.has(fid)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `insight:${insight.id}`,
          refKind: "finding",
          refId: fid,
          message: `Insight "${insight.id}" references missing finding "${fid}".`,
        });
      }
    }
    for (const mid of insight.supportingMetrics ?? []) {
      if (!metricIds.has(mid)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `insight:${insight.id}`,
          refKind: "metric",
          refId: mid,
          message: `Insight "${insight.id}" references missing metric "${mid}".`,
        });
      }
    }
  }

  // Profile → evidence (insights / findings / metrics)
  for (const profile of workspace.profiles?.profiles ?? []) {
    for (const ref of profile.evidence ?? []) {
      if (
        !insightIds.has(ref) &&
        !findingIds.has(ref) &&
        !metricIds.has(ref)
      ) {
        warnings.push({
          kind: "missing_dependency",
          owner: `profile:${profile.id}`,
          refKind: "evidence",
          refId: ref,
          message: `Profile "${profile.id}" references unknown evidence id "${ref}".`,
        });
      }
    }
  }

  // Report section → profiles / metrics / findings / insights
  for (const section of workspace.report?.sections ?? []) {
    for (const pid of section.profiles ?? []) {
      if (!profileIds.has(pid)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `section:${section.id}`,
          refKind: "profile",
          refId: pid,
          message: `Report section "${section.id}" references missing profile "${pid}".`,
        });
      }
    }
    for (const mid of section.metrics ?? []) {
      if (!metricIds.has(mid)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `section:${section.id}`,
          refKind: "metric",
          refId: mid,
          message: `Report section "${section.id}" references missing metric "${mid}".`,
        });
      }
    }
    for (const fid of section.findings ?? []) {
      if (!findingIds.has(fid)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `section:${section.id}`,
          refKind: "finding",
          refId: fid,
          message: `Report section "${section.id}" references missing finding "${fid}".`,
        });
      }
    }
    for (const iid of section.insights ?? []) {
      if (!insightIds.has(iid)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `section:${section.id}`,
          refKind: "insight",
          refId: iid,
          message: `Report section "${section.id}" references missing insight "${iid}".`,
        });
      }
    }
  }

  // Documents → sections
  for (const doc of workspace.artifacts?.documents ?? []) {
    for (const s of doc.sections) {
      if (!sectionIds.has(s.id)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `document:${doc.id}`,
          refKind: "section",
          refId: s.id,
          message: `Document "${doc.id}" contains section "${s.id}" not present in report sections.`,
        });
      }
    }
    for (const entry of doc.tableOfContents ?? []) {
      if (!doc.sections.some((s) => s.id === entry.id)) {
        warnings.push({
          kind: "missing_dependency",
          owner: `document:${doc.id}`,
          refKind: "toc",
          refId: entry.id,
          message: `Document "${doc.id}" TOC entry "${entry.id}" has no matching section.`,
        });
      }
    }
  }
}

function checkErrors(
  workspace: AnalysisWorkspace,
  errors: PipelineError[],
): void {
  if (workspace.status === WorkspaceStatus.Failed) {
    errors.push({
      kind: "workspace_failed",
      stage: workspace.error?.stage,
      message: workspace.error?.message ?? "Workspace reported failed status.",
    });
  }
  const stages = workspace.stages ?? {};
  for (const key of Object.keys(stages) as WorkspaceCacheKey[]) {
    const meta = stages[key];
    if (meta?.error) {
      errors.push({
        kind: "stage_error",
        stage: meta.key,
        message: meta.error,
      });
    }
  }
  for (const failed of workspace.diagnostics?.failedStages ?? []) {
    if (!errors.some((e) => e.kind === "stage_error" && e.stage === failed)) {
      errors.push({
        kind: "stage_error",
        stage: failed,
        message: `Stage "${failed}" listed as failed in workspace diagnostics.`,
      });
    }
  }
}

export function validateWorkspace(
  workspace: AnalysisWorkspace,
): ValidationResult {
  const summary = buildPipelineSummary(workspace);
  const warnings: PipelineWarning[] = [];
  const errors: PipelineError[] = [];

  checkRegistries(summary.registries, warnings);
  checkStageOutputs(workspace, warnings);
  checkDependencies(workspace, warnings);
  checkErrors(workspace, errors);

  return {
    summary,
    warnings,
    errors,
    ok: errors.length === 0,
  };
}
