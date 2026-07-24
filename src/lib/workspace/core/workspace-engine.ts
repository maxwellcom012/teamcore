// Analysis Workspace Engine — Phase 7B.1 (refined 7B.1.1)
//
// Single entry point for football analysis. Orchestrates every engine
// below it exactly once per invocation via a declarative pipeline
// manifest, caches their outputs, records per-stage execution metadata,
// updates diagnostics, and emits lifecycle events. No football logic.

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
import {
  PIPELINE_MANIFEST,
  allStageKeys,
  collectDeps,
  downstreamKeys,
  getStage,
  orderedStages,
} from "./workspace-manifest";
import type { AnalysisWorkspace } from "./workspace-result";
import {
  PIPELINE_VERSION,
  SCHEMA_VERSION,
  WORKSPACE_VERSION,
  WorkspaceStatus,
  type AnalysisSession,
  type StageExecutionMeta,
  type WorkspaceCacheKey,
  type WorkspaceDiagnostics,
  type WorkspaceEventName,
} from "./workspace-types";

// ------------------------------------------------------------------------
// Handle — the object callers keep around.
// ------------------------------------------------------------------------

export interface WorkspaceHandle {
  readonly id: string;
  readonly cache: WorkspaceCache;
  readonly emitter: WorkspaceEmitter;
  get(): AnalysisWorkspace;
  on(type: WorkspaceEventName, listener: WorkspaceEventListener): () => void;

  // Explicit cache-invalidation API (7B.1.1). Do not call run() from these —
  // callers decide when to re-execute the pipeline.
  invalidate(key: WorkspaceCacheKey): void;
  invalidateFrom(key: WorkspaceCacheKey): void;
  invalidateAll(): void;
  run(): AnalysisWorkspace;
}

const workspaces = new Map<string, InternalWorkspace>();

interface InternalWorkspace {
  state: AnalysisWorkspace;
  cache: WorkspaceCache;
  emitter: WorkspaceEmitter;
}

function nextId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const t = Date.now().toString(36);
  return `ws_${t}_${rand}`;
}

function emptyDiagnostics(): WorkspaceDiagnostics {
  return {
    cacheHits: 0,
    cacheMisses: 0,
    failedStages: [],
    warnings: [],
    executionDuration: 0,
    runs: 0,
  };
}

// ------------------------------------------------------------------------
// createWorkspace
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

  const session: AnalysisSession = Object.freeze({
    id,
    createdAt: now,
    workspaceVersion: WORKSPACE_VERSION,
    pipelineVersion: PIPELINE_VERSION,
    schemaVersion: SCHEMA_VERSION,
  });

  const state: AnalysisWorkspace = {
    id,
    match: context.match,
    createdAt: now,
    updatedAt: now,
    status: WorkspaceStatus.Idle,
    session,
    workspaceVersion: WORKSPACE_VERSION,
    pipelineVersion: PIPELINE_VERSION,
    schemaVersion: SCHEMA_VERSION,
    context,
    stages: {},
    diagnostics: emptyDiagnostics(),
    metadata: input.metadata ?? {},
  };

  const cache = createWorkspaceCache();
  const emitter = createWorkspaceEmitter();

  const internal: InternalWorkspace = { state, cache, emitter };
  workspaces.set(id, internal);

  emitter.emit(makeEvent("workspace:created", id));

  const handle: WorkspaceHandle = {
    id,
    cache,
    emitter,
    get: () => workspaces.get(id)!.state,
    on: (type, listener) => emitter.on(type, listener),
    invalidate: (key) => invalidateWorkspace(handle, key),
    invalidateFrom: (key) => invalidateWorkspaceFrom(handle, key),
    invalidateAll: () => invalidateWorkspaceAll(handle),
    run: () => runWorkspace(handle),
  };
  return handle;
}

// ------------------------------------------------------------------------
// Pipeline execution
// ------------------------------------------------------------------------

function touch(state: AnalysisWorkspace) {
  state.updatedAt = new Date().toISOString();
}

const STATE_FIELD_BY_KEY: Record<WorkspaceCacheKey, keyof AnalysisWorkspace> = {
  analytics: "analytics",
  intelligence: "intelligence",
  coachInsights: "coachInsights",
  profiles: "profiles",
  reportSections: "report",
  artifacts: "artifacts",
  documents: "documents",
};

function clearStateSlot(state: AnalysisWorkspace, key: WorkspaceCacheKey) {
  const field = STATE_FIELD_BY_KEY[key];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (state as any)[field] = undefined;
  if (key === "artifacts") state.documents = undefined;
  if (key === "documents") state.artifacts = undefined;
  delete state.stages[key === "documents" ? "artifacts" : key];
}

export function runWorkspace(handle: WorkspaceHandle): AnalysisWorkspace {
  const internal = workspaces.get(handle.id);
  if (!internal) throw new Error(`Unknown workspace: ${handle.id}`);

  const { state, cache, emitter } = internal;

  state.status = WorkspaceStatus.Running;
  state.error = undefined;
  state.diagnostics.runs += 1;
  touch(state);
  emitter.emit(makeEvent("workspace:running", handle.id));

  const runStartedAt = Date.now();
  let currentStage: WorkspaceCacheKey = "analytics";

  try {
    for (const stage of orderedStages()) {
      currentStage = stage.key;
      const startedAt = new Date();
      const t0 = Date.now();

      const cached = cache.has(stage.key);
      let value: unknown;
      if (cached) {
        value = cache.get(stage.key);
        state.diagnostics.cacheHits += 1;
      } else {
        const deps = collectDeps(stage, cache);
        value = stage.compute(state.context, deps);
        cache.set(stage.key, value as never);
        state.diagnostics.cacheMisses += 1;
      }
      stage.assign(state, value);

      const finishedAt = new Date();
      const meta: StageExecutionMeta = {
        key: stage.key,
        version: stage.version,
        startedAt: startedAt.toISOString(),
        finishedAt: finishedAt.toISOString(),
        duration: Date.now() - t0,
        cached,
      };
      state.stages[stage.key] = meta;
    }

    state.diagnostics.executionDuration = Date.now() - runStartedAt;
    state.status = WorkspaceStatus.Completed;
    touch(state);
    emitter.emit(makeEvent("workspace:completed", handle.id));
    return state;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    state.status = WorkspaceStatus.Failed;
    state.error = { message, stage: currentStage };
    if (!state.diagnostics.failedStages.includes(currentStage)) {
      state.diagnostics.failedStages.push(currentStage);
    }
    state.stages[currentStage] = {
      key: currentStage,
      version: getStage(currentStage)?.version ?? "0.0.0",
      startedAt: new Date(runStartedAt).toISOString(),
      finishedAt: new Date().toISOString(),
      duration: Date.now() - runStartedAt,
      cached: false,
      error: message,
    };
    state.diagnostics.executionDuration = Date.now() - runStartedAt;
    touch(state);
    emitter.emit(
      makeEvent("workspace:failed", handle.id, {
        key: currentStage,
        error: message,
      }),
    );
    return state;
  }
}

// ------------------------------------------------------------------------
// Explicit invalidation APIs — no automatic re-run.
// ------------------------------------------------------------------------

export function invalidateWorkspace(
  handle: WorkspaceHandle,
  key: WorkspaceCacheKey,
): void {
  const internal = workspaces.get(handle.id);
  if (!internal) throw new Error(`Unknown workspace: ${handle.id}`);
  internal.cache.invalidate(key);
  clearStateSlot(internal.state, key);
  touch(internal.state);
  internal.emitter.emit(makeEvent("workspace:updated", handle.id, { key }));
}

export function invalidateWorkspaceFrom(
  handle: WorkspaceHandle,
  key: WorkspaceCacheKey,
): void {
  const internal = workspaces.get(handle.id);
  if (!internal) throw new Error(`Unknown workspace: ${handle.id}`);
  internal.cache.invalidateFrom(key, (k) => downstreamKeys(k));
  clearStateSlot(internal.state, key);
  for (const k of downstreamKeys(key)) clearStateSlot(internal.state, k);
  touch(internal.state);
  internal.emitter.emit(makeEvent("workspace:updated", handle.id, { key }));
}

export function invalidateWorkspaceAll(handle: WorkspaceHandle): void {
  const internal = workspaces.get(handle.id);
  if (!internal) throw new Error(`Unknown workspace: ${handle.id}`);
  internal.cache.clear();
  for (const k of allStageKeys()) clearStateSlot(internal.state, k);
  internal.state.stages = {};
  touch(internal.state);
  internal.emitter.emit(makeEvent("workspace:updated", handle.id));
}

// ------------------------------------------------------------------------
// refreshWorkspace — LEGACY. Kept for backward compatibility. New callers
// should use invalidate*(...) followed by handle.run(). Behaviour is
// identical to the pre-refinement implementation.
// ------------------------------------------------------------------------

export function refreshWorkspace(
  handle: WorkspaceHandle,
  key?: WorkspaceCacheKey,
): AnalysisWorkspace {
  if (key) invalidateWorkspaceFrom(handle, key);
  else invalidateWorkspaceAll(handle);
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

// Re-export the manifest for consumers that want to introspect the pipeline
// (Dashboard/AI/export can walk stages generically without importing the
// engine internals).
export { PIPELINE_MANIFEST, orderedStages };

// Test-only.
export function __clearWorkspacesForTests(): void {
  for (const [, w] of workspaces) {
    w.cache.clear();
    w.emitter.clear();
  }
  workspaces.clear();
}
