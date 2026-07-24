// Analysis Workspace Engine — Phase 7B.1
//
// The single entry point for football analysis. Orchestrates every
// engine below it exactly once, caches their outputs on the workspace,
// and emits lifecycle events. Never computes football metrics, never
// interprets football, never reads raw events. Pure orchestration.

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

import {
  buildWorkspaceContext,
  type WorkspaceContextInput,
} from "./workspace-context";
import {
  createWorkspaceCache,
  type WorkspaceCache,
} from "./workspace-cache";
import {
  createWorkspaceEmitter,
  makeEvent,
  type WorkspaceEmitter,
  type WorkspaceEventListener,
} from "./workspace-events";
import type { AnalysisWorkspace } from "./workspace-result";
import {
  WorkspaceStatus,
  type WorkspaceCacheKey,
  type WorkspaceEventName,
} from "./workspace-types";

// ------------------------------------------------------------------------
// Handle — the object callers keep around. Holds the workspace state, its
// cache, and its emitter.
// ------------------------------------------------------------------------

export interface WorkspaceHandle {
  readonly id: string;
  readonly cache: WorkspaceCache;
  readonly emitter: WorkspaceEmitter;
  get(): AnalysisWorkspace;
  on(type: WorkspaceEventName, listener: WorkspaceEventListener): () => void;
}

const workspaces = new Map<string, InternalWorkspace>();

interface InternalWorkspace {
  state: AnalysisWorkspace;
  cache: WorkspaceCache;
  emitter: WorkspaceEmitter;
}

function nextId(): string {
  // Deterministic-ish, dependency-free id. Uniqueness is enforced by the
  // registry Map; collisions retry.
  const rand = Math.random().toString(36).slice(2, 10);
  const t = Date.now().toString(36);
  return `ws_${t}_${rand}`;
}

// ------------------------------------------------------------------------
// createWorkspace — allocates state, cache, and emitter. Does not run
// the pipeline.
// ------------------------------------------------------------------------

export interface CreateWorkspaceInput extends WorkspaceContextInput {
  id?: string;
  metadata?: Record<string, unknown>;
}

export function createWorkspace(input: CreateWorkspaceInput): WorkspaceHandle {
  let id = input.id ?? nextId();
  while (workspaces.has(id)) id = nextId();

  const now = new Date().toISOString();
  const context = buildWorkspaceContext({
    input: input.input,
    match: input.match,
    analysisScope: input.analysisScope,
    metricIds: input.metricIds,
  });

  const state: AnalysisWorkspace = {
    id,
    match: context.match,
    createdAt: now,
    updatedAt: now,
    status: WorkspaceStatus.Idle,
    context,
    metadata: input.metadata ?? {},
  };

  const cache = createWorkspaceCache();
  const emitter = createWorkspaceEmitter();

  const internal: InternalWorkspace = { state, cache, emitter };
  workspaces.set(id, internal);

  emitter.emit(makeEvent("workspace:created", id));

  return {
    id,
    cache,
    emitter,
    get: () => workspaces.get(id)!.state,
    on: (type, listener) => emitter.on(type, listener),
  };
}

// ------------------------------------------------------------------------
// runWorkspace — executes the full pipeline exactly once per invocation
// and hydrates the workspace's cache and state. If a cache slot is
// already populated (e.g. after a partial refresh), it is reused.
// ------------------------------------------------------------------------

function touch(state: AnalysisWorkspace) {
  state.updatedAt = new Date().toISOString();
}

function ensureAnalytics(internal: InternalWorkspace): NonNullable<AnalysisWorkspace["analytics"]> {
  const cached = internal.cache.get("analytics");
  if (cached) return cached;
  const ctx = buildAnalyticsContext(internal.state.context.input);
  const metrics = runMetrics(
    ctx,
    internal.state.context.metricIds
      ? [...internal.state.context.metricIds]
      : undefined,
  );
  const value = { context: ctx, metrics };
  internal.cache.set("analytics", value);
  internal.state.analytics = value;
  return value;
}

function ensureIntelligence(internal: InternalWorkspace): NonNullable<AnalysisWorkspace["intelligence"]> {
  const cached = internal.cache.get("intelligence");
  if (cached) return cached;
  const analytics = ensureAnalytics(internal);
  const { findings } = runIntelligence({
    analytics: analytics.context,
    metrics: analytics.metrics,
    match: internal.state.context.match,
  });
  const value = { findings };
  internal.cache.set("intelligence", value);
  internal.state.intelligence = value;
  return value;
}

function ensureCoachInsights(internal: InternalWorkspace): NonNullable<AnalysisWorkspace["coachInsights"]> {
  const cached = internal.cache.get("coachInsights");
  if (cached) return cached;
  const analytics = ensureAnalytics(internal);
  const intel = ensureIntelligence(internal);
  const { insights } = runCoachInsights({
    findings: intel.findings,
    metrics: analytics.metrics,
    match: internal.state.context.match,
  });
  const value = { insights };
  internal.cache.set("coachInsights", value);
  internal.state.coachInsights = value;
  return value;
}

function ensureProfiles(internal: InternalWorkspace): NonNullable<AnalysisWorkspace["profiles"]> {
  const cached = internal.cache.get("profiles");
  if (cached) return cached;
  const analytics = ensureAnalytics(internal);
  const intel = ensureIntelligence(internal);
  const coach = ensureCoachInsights(internal);
  const { profiles } = runProfiles({
    insights: coach.insights,
    findings: intel.findings,
    metrics: analytics.metrics,
    match: internal.state.context.match,
  });
  const value = { profiles };
  internal.cache.set("profiles", value);
  internal.state.profiles = value;
  return value;
}

function ensureReport(internal: InternalWorkspace): NonNullable<AnalysisWorkspace["report"]> {
  const cached = internal.cache.get("reportSections");
  if (cached) return cached;
  const analytics = ensureAnalytics(internal);
  const intel = ensureIntelligence(internal);
  const coach = ensureCoachInsights(internal);
  const profiles = ensureProfiles(internal);
  const { sections } = runReport({
    metrics: analytics.metrics,
    findings: intel.findings,
    insights: coach.insights,
    profiles: profiles.profiles,
    match: internal.state.context.match,
  });
  const value = { sections };
  internal.cache.set("reportSections", value);
  internal.state.report = value;
  return value;
}

function ensureDocuments(internal: InternalWorkspace): NonNullable<AnalysisWorkspace["documents"]> {
  const cached = internal.cache.get("documents");
  if (cached) return cached;
  const report = ensureReport(internal);
  const scope = internal.state.context.analysisScope;
  const documents: ReportDocument[] = [];
  for (const templateId of scope.templates) {
    const runInput: TemplateRunInput = {
      sections: report.sections,
      match: internal.state.context.match,
      scope: scope.reportScope,
    };
    documents.push(runTemplate(templateId, runInput));
  }
  const value = { documents };
  internal.cache.set("documents", value);
  internal.state.documents = value;
  return value;
}

export function runWorkspace(handle: WorkspaceHandle): AnalysisWorkspace {
  const internal = workspaces.get(handle.id);
  if (!internal) throw new Error(`Unknown workspace: ${handle.id}`);

  internal.state.status = WorkspaceStatus.Running;
  internal.state.error = undefined;
  touch(internal.state);
  internal.emitter.emit(makeEvent("workspace:running", handle.id));

  let stage: WorkspaceCacheKey = "analytics";
  try {
    stage = "analytics";       ensureAnalytics(internal);
    stage = "intelligence";    ensureIntelligence(internal);
    stage = "coachInsights";   ensureCoachInsights(internal);
    stage = "profiles";        ensureProfiles(internal);
    stage = "reportSections";  ensureReport(internal);
    stage = "documents";       ensureDocuments(internal);

    internal.state.status = WorkspaceStatus.Completed;
    touch(internal.state);
    internal.emitter.emit(makeEvent("workspace:completed", handle.id));
    return internal.state;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    internal.state.status = WorkspaceStatus.Failed;
    internal.state.error = { message, stage };
    touch(internal.state);
    internal.emitter.emit(
      makeEvent("workspace:failed", handle.id, { key: stage, error: message }),
    );
    return internal.state;
  }
}

// ------------------------------------------------------------------------
// refreshWorkspace — invalidate one cache slot (and everything downstream
// derived from it), then re-run the pipeline so the workspace is
// consistent again. `key === undefined` refreshes everything.
// ------------------------------------------------------------------------

export function refreshWorkspace(
  handle: WorkspaceHandle,
  key?: WorkspaceCacheKey,
): AnalysisWorkspace {
  const internal = workspaces.get(handle.id);
  if (!internal) throw new Error(`Unknown workspace: ${handle.id}`);

  if (key) {
    internal.cache.invalidateFrom(key);
    // Also drop the mirrored fields on state so downstream reads reflect
    // the invalidation before the re-run completes.
    switch (key) {
      case "analytics":       internal.state.analytics = undefined; /* falls through */
      // eslint-disable-next-line no-fallthrough
      case "intelligence":    internal.state.intelligence = undefined; /* falls through */
      // eslint-disable-next-line no-fallthrough
      case "coachInsights":   internal.state.coachInsights = undefined; /* falls through */
      // eslint-disable-next-line no-fallthrough
      case "profiles":        internal.state.profiles = undefined; /* falls through */
      // eslint-disable-next-line no-fallthrough
      case "reportSections":  internal.state.report = undefined; /* falls through */
      // eslint-disable-next-line no-fallthrough
      case "documents":       internal.state.documents = undefined; break;
    }
    internal.emitter.emit(makeEvent("workspace:updated", handle.id, { key }));
  } else {
    internal.cache.clear();
    internal.state.analytics = undefined;
    internal.state.intelligence = undefined;
    internal.state.coachInsights = undefined;
    internal.state.profiles = undefined;
    internal.state.report = undefined;
    internal.state.documents = undefined;
    internal.emitter.emit(makeEvent("workspace:updated", handle.id));
  }

  return runWorkspace(handle);
}

// ------------------------------------------------------------------------
// getWorkspace / disposeWorkspace
// ------------------------------------------------------------------------

export function getWorkspace(id: string): AnalysisWorkspace | undefined {
  return workspaces.get(id)?.state;
}

export function disposeWorkspace(handle: WorkspaceHandle | string): void {
  const id = typeof handle === "string" ? handle : handle.id;
  const internal = workspaces.get(id);
  if (!internal) return;
  internal.cache.clear();
  internal.emitter.clear();
  workspaces.delete(id);
}

// Test-only.
export function __clearWorkspacesForTests(): void {
  for (const [, w] of workspaces) {
    w.cache.clear();
    w.emitter.clear();
  }
  workspaces.clear();
}
