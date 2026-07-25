// Phase 13A — End-to-End Testing Infrastructure
//
// Application-level E2E helpers. These do NOT drive a real browser.
// Instead, they simulate the sequence of application-layer operations
// that occur as the user navigates:
//
//   Matches List → Match Details → Match Analysis → Dashboard →
//   Report → Export
//
// The workspace lifecycle mirrors the production route
// (`_authenticated/matches.$id.analysis.tsx`): one workspace per
// session, dispose on unmount, no engine reruns while navigating.
//
// Pure functions. No I/O. No fetching. No side effects on production
// code. Consumers of these helpers assert on the returned session
// snapshot.

import type { RawMatchEventRow } from "@/lib/football-context";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import type { AnalysisScope } from "@/lib/workspace/core/workspace-types";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { DashboardResult } from "@/lib/dashboard/core/dashboard-result";
import type { ReportDocument } from "@/lib/report-template/core/template-result";
import type { ExportArtifact, ExporterDefinition } from "@/lib/export-manager";

import {
  createWorkspace,
  disposeWorkspace,
  type WorkspaceHandle,
} from "@/lib/workspace/core/workspace-engine";
import { runDashboard } from "@/lib/dashboard/core/dashboard-engine";
import {
  listExporters,
  runExporter,
} from "@/lib/export-manager";
// Ensure every plugin registry is populated regardless of import order.
import "@/lib/analytics";
import "@/lib/intelligence";
import "@/lib/coach-insights";
import "@/lib/profile";
import "@/lib/report";
import "@/lib/report-template";
import "@/lib/dashboard";
import "@/lib/export-manager";

import { DEFAULT_ORIENTATION } from "../fixtures/match-fixtures";
import { buildMatchMetadata } from "../builders/match-metadata-builder";

// -- Route model ----------------------------------------------------------

// Application routes involved in the Match Analysis journey. Modeling
// them as an enum keeps the navigation helpers stringly-typed but
// discoverable.
export type E2ERoute =
  | "/matches"
  | "/matches/:id"
  | "/matches/:id/analysis";

export interface NavigationEntry {
  route: E2ERoute;
  matchId?: string;
  at: number; // monotonically increasing tick
}

// -- Session --------------------------------------------------------------

export interface E2ESessionOptions {
  events?: RawMatchEventRow[];
  orientation?: PeriodOrientationConfig;
  analysisScope?: AnalysisScope;
  matchId?: string;
  opponent?: string;
  sessionId?: string;
}

// An E2ESession models the lifetime of the Match Analysis route:
// exactly one workspace, plus a navigation history and derived views
// (dashboard/report) computed lazily from the workspace.
export interface E2ESession {
  readonly matchId: string;
  readonly handle: WorkspaceHandle;
  readonly history: NavigationEntry[];
  workspace: AnalysisWorkspace | null;
  disposed: boolean;
}

let _tick = 0;
function nextTick(): number {
  _tick += 1;
  return _tick;
}

// -- Journey primitives ---------------------------------------------------

// Simulates landing on `/matches`. Returns an empty session (no
// workspace yet) — the route lists matches without touching the
// analysis pipeline.
export function visitMatchesList(): { history: NavigationEntry[] } {
  return { history: [{ route: "/matches", at: nextTick() }] };
}

// Simulates opening `/matches/:id`. Still no workspace: the parent
// route only fetches match metadata.
export function visitMatchDetails(
  matchId: string,
  history: NavigationEntry[] = [],
): NavigationEntry[] {
  return [...history, { route: "/matches/:id", matchId, at: nextTick() }];
}

// Simulates opening `/matches/:id/analysis`. This is where the
// production route creates the workspace via `createWorkspace(...)`
// and immediately calls `handle.run()`. Mirrors the effect in
// `matches.$id.analysis.tsx` exactly.
export function openMatchAnalysis(
  opts: E2ESessionOptions & { history?: NavigationEntry[] } = {},
): E2ESession {
  const matchId = opts.matchId ?? "match_test";
  const handle = createWorkspace({
    id: opts.sessionId,
    input: {
      events: opts.events ?? [],
      orientation: opts.orientation ?? DEFAULT_ORIENTATION,
      match: { id: matchId },
    },
    match: buildMatchMetadata({
      matchId,
      opponentId: opts.opponent ? "opponent" : undefined,
    }),
    analysisScope: opts.analysisScope,
  });

  const state = handle.run();

  return {
    matchId,
    handle,
    history: [
      ...(opts.history ?? []),
      { route: "/matches/:id/analysis", matchId, at: nextTick() },
    ],
    workspace: state,
    disposed: false,
  };
}

// Simulates leaving the analysis route (component unmount). Mirrors
// the cleanup in `matches.$id.analysis.tsx`: dispose the workspace.
export function leaveMatchAnalysis(session: E2ESession): E2ESession {
  if (!session.disposed) {
    disposeWorkspace(session.handle);
    session.disposed = true;
    session.workspace = null;
  }
  return session;
}

// -- Derived views (read-only) --------------------------------------------

// Simulates the Dashboard sub-page reading from the shared workspace.
// Must never rerun the pipeline.
export function readDashboard(session: E2ESession): DashboardResult {
  const ws = requireWorkspace(session);
  return runDashboard(ws);
}

// Simulates the Report sub-page reading from `workspace.artifacts.documents`.
export function readReport(session: E2ESession): ReportDocument | undefined {
  const ws = requireWorkspace(session);
  return ws.artifacts?.documents[0];
}

// Simulates picking + running an exporter against the workspace's
// existing ReportDocument. Never regenerates the report.
export function runExportFromSession(
  session: E2ESession,
  exporterId?: string,
): ExportArtifact {
  const doc = readReport(session);
  if (!doc) {
    throw new Error("No ReportDocument available on the workspace.");
  }
  const exporters = listExporters();
  if (exporters.length === 0) {
    throw new Error("No exporters registered.");
  }
  const chosen: ExporterDefinition =
    (exporterId ? exporters.find((e) => e.id === exporterId) : undefined) ??
    exporters[0]!;
  return runExporter(chosen.id, doc);
}

// -- Assertions -----------------------------------------------------------

// Snapshot of the number of workspace runs (as recorded by diagnostics).
// Used to prove that navigation between sub-views does NOT retrigger
// the pipeline.
export function runCount(session: E2ESession): number {
  return session.handle.get().diagnostics.runs;
}

export function requireWorkspace(session: E2ESession): AnalysisWorkspace {
  if (session.disposed) {
    throw new Error("E2E session is already disposed.");
  }
  const ws = session.handle.get();
  return ws;
}

// Convenience: navigate Back through the history stack. Since routing
// in this suite is modeled purely as a list, "back" simply pops the
// last entry. The workspace lifetime is unaffected as long as the
// analysis route is not popped.
export function navigateBack(session: E2ESession): E2ESession {
  if (session.history.length === 0) return session;
  const next = session.history.slice(0, -1);
  session.history.length = 0;
  session.history.push(...next);
  return session;
}

// Convenience: navigate Forward by re-pushing a route. Used to prove
// that browser Back/Forward do not create a second workspace.
export function navigateForward(
  session: E2ESession,
  entry: NavigationEntry,
): E2ESession {
  session.history.push({ ...entry, at: nextTick() });
  return session;
}
