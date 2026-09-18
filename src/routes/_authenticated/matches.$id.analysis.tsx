// Phase 10A — Match Analysis Application Integration (rebuild: exporters wiring)
//
// The Match Analysis page. Pure integration layer:
//
//   Match (data) → createWorkspace(...) → workspace.run() →
//   AnalysisWorkspace → AnalysisWorkspaceView
//
// No engines are invoked directly; no metrics, intelligence, insights,
// profiles, report, template, or dashboard runners are called here.
// The workspace is the single source of truth. Reports come from
// `workspace.artifacts.documents`; exports are dispatched through the
// existing Export Manager.

import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { getMatch, listEvents } from "@/lib/matches.functions";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";

import { createWorkspace, disposeWorkspace } from "@/lib/workspace";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { RawMatchEventRow } from "@/lib/football-context";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";
import {
  resolveOrientation,
  type AttackDirectionMap,
} from "@/components/matches/maps/map-engine/orient-events";
import type { OverlayEvent } from "@/components/matches/tagging/event-selection";

import {
  listExporters,
  runExporter,
  type ExporterDefinition,
  type ExportArtifact,
} from "@/lib/export-manager";

import { AnalysisWorkspaceView } from "@/components/integration";
import { MatchReadinessPanel } from "@/components/analysis-readiness/match-readiness";
import { MatchNotFound } from "@/components/matches/match-not-found";
import { TacticalReportView } from "@/components/integration/tactical-report/tactical-report-view";
import type { SummaryMatchInfo } from "@/lib/tactical-report/summary";

export const Route = createFileRoute("/_authenticated/matches/$id/analysis")({
  head: () => ({
    meta: [
      { title: "Match Analysis — SHABANA FC" },
      {
        name: "description",
        content:
          "End-to-end match analysis workspace: analytics, intelligence, tactical profiles, coach insights, reports, and exports.",
      },
      { property: "og:title", content: "Match Analysis — SHABANA FC" },
      {
        property: "og:description",
        content:
          "End-to-end match analysis workspace: analytics, intelligence, tactical profiles, coach insights, reports, and exports.",
      },
    ],
  }),
  component: AnalysisPage,
});


// Attacking direction comes from the SAME resolver the Visualization Center
// uses (analyst's stored setting → auto-detection → sibling half), so maps and
// metrics can never disagree about which way we attacked. In the engine frame
// "btt" means no mirroring (we attack right on the raw canvas) and "ttb" means
// the period is mirrored.
function resolveEngineOrientation(
  events: readonly unknown[],
  stored: AttackDirectionMap | null,
): PeriodOrientationConfig {
  const mirrored = resolveOrientation(events as readonly OverlayEvent[], stored);
  const dir = (period: string): "ttb" | "btt" => (mirrored.get(period) ? "ttb" : "btt");
  return {
    firstHalf: dir("first_half"),
    secondHalf: dir("second_half"),
    extraTimeFirst: dir("extra_time_first"),
    extraTimeSecond: dir("extra_time_second"),
  };
}

// Boundary coercion — the DB returns `numeric` columns (x/y coordinates,
// xG/xA, etc.) as strings via PostgREST. The Football Context guards
// coordinates with Number.isFinite, so uncoerced strings silently drop
// every event and collapse the analytics pipeline to zero metrics.
// This normalizer is purely a data-shape adapter; no engine logic.
function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeEventRows(rows: readonly unknown[]): RawMatchEventRow[] {
  return rows.map((raw) => {
    const r = raw as Record<string, unknown>;
    return {
      ...(r as object),
      id: String(r.id),
      period: r.period as RawMatchEventRow["period"],
      x_start: toNumberOrNull(r.x_start),
      y_start: toNumberOrNull(r.y_start),
      x_end: toNumberOrNull(r.x_end),
      y_end: toNumberOrNull(r.y_end),
      minute: toNumberOrNull(r.minute) ?? undefined,
      second: toNumberOrNull(r.second) ?? undefined,
      event_type: r.event_type as string | undefined,
      outcome: r.outcome as string | undefined,
      player_id: (r.player_id as string | null) ?? null,
      possession_id: (r.possession_id as string | null) ?? null,
    } as RawMatchEventRow;
  });
}

function AnalysisPage() {
  const { id } = Route.useParams();

  const matchQ = useQuery({
    queryKey: qk.matches.detail(id),
    queryFn: () => getMatch({ data: { id } }),
  });
  const eventsQ = useQuery({
    queryKey: qk.matches.events(id),
    queryFn: () => listEvents({ data: { matchId: id } }),
  });
  // Player names for the AI report's best/weakest player ranking.
  const playersQ = useQuery({
    queryKey: qk.players.list({ status: "active" }),
    queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
  });

  // Phase 10C — Session lifecycle. The workspace is created exactly once
  // per (match id + fetched data) session in an effect and disposed on
  // cleanup, so a route unmount or match-id change tears down the old
  // workspace (cache + listeners) before a new one is built. No workspace
  // ever survives past this component's lifetime.
  const [workspace, setWorkspace] = useState<AnalysisWorkspace | null>(null);

  useEffect(() => {
    if (!matchQ.data || !eventsQ.data) {
      setWorkspace(null);
      return;
    }
    const match = matchQ.data as {
      id: string;
      opponent_name?: string | null;
      attack_direction?: AttackDirectionMap | null;
    };
    const events = normalizeEventRows(eventsQ.data as unknown as unknown[]);
    const orientation = resolveEngineOrientation(
      eventsQ.data as unknown as unknown[],
      match.attack_direction ?? null,
    );

    const handle = createWorkspace({
      input: {
        events,
        orientation,
        match: { id: match.id },
      },
      match: { matchId: match.id, opponent: match.opponent_name ?? undefined },
      analysisScope: { templates: ["match_report"] },
    });

    // Reflect status transitions from the workspace itself. Listeners
    // are registered exactly once per session and torn down on cleanup,
    // so no duplicates accumulate across match-id changes.
    const sync = () => setWorkspace({ ...handle.get() });
    const offs = [
      handle.on("workspace:running", sync),
      handle.on("workspace:completed", sync),
      handle.on("workspace:failed", sync),
      handle.on("workspace:updated", sync),
    ];

    setWorkspace(handle.run());

    return () => {
      for (const off of offs) off?.();
      disposeWorkspace(handle);
      setWorkspace((prev) => (prev && prev.id === handle.id ? null : prev));
    };
  }, [id, matchQ.data, eventsQ.data]);

  // Export UI state — presentational only; dispatches through the
  // existing Export Manager against documents already present on the
  // workspace. No report regeneration.
  const exporters = useMemo<readonly ExporterDefinition[]>(() => listExporters(), []);
  const [selectedExporterId, setSelectedExporterId] = useState<string | undefined>(undefined);
  const [artifact, setArtifact] = useState<ExportArtifact | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [history, setHistory] = useState<ExportArtifact[]>([]);
  const [exportStatus, setExportStatus] = useState<"idle" | "running" | "done" | "error">("idle");
  const [exportProgress, setExportProgress] = useState<number>(0);

  // Pre-workspace: data fetching for match/events only. The analysis
  // workspace does not yet exist, so no workspace.status is available.
  if (!workspace) {
    if (matchQ.isSuccess && !matchQ.data) return <MatchNotFound />;
    if (matchQ.error || eventsQ.error) {
      const msg = (matchQ.error ?? eventsQ.error) as Error;
      return <div className="p-6 text-sm text-destructive">{msg.message}</div>;
    }
    return <div className="p-6 text-sm text-muted-foreground">Loading match data…</div>;
  }

  // Once the workspace exists, all analysis loading/error/render state
  // is driven exclusively by workspace.status and workspace.error.
  switch (workspace.status) {
    case WorkspaceStatus.Idle:
      return <div className="p-6 text-sm text-muted-foreground">Analysis workspace is idle.</div>;
    case WorkspaceStatus.Running:
      return <div className="p-6 text-sm text-muted-foreground">Running analysis workspace…</div>;
    case WorkspaceStatus.Failed:
      return (
        <div className="p-6 text-sm text-destructive">
          Workspace failed{workspace.error?.stage ? ` at ${workspace.error.stage}` : ""}:{" "}
          {workspace.error?.message ?? "Unknown error"}
        </div>
      );
    case WorkspaceStatus.Completed:
      break;
  }

  const documents = workspace.artifacts?.documents ?? [];
  const primaryDocument = documents[0];

  // AI Tactical Report inputs — names + match metadata, no recalculation.
  const playerNames = new Map<string, string>(
    ((playersQ.data?.rows ?? []) as Array<Record<string, unknown>>).map((p) => [
      String(p.id),
      ((p.display_name as string) ||
        [p.first_name, p.last_name].filter(Boolean).join(" ") ||
        "Player") as string,
    ]),
  );
  const m = (matchQ.data ?? {}) as Record<string, unknown>;
  const matchInfo: SummaryMatchInfo = {
    opponent: (m.opponent_name ?? m.opponent ?? null) as string | null,
    competition: (m.competition ?? m.competition_name ?? null) as string | null,
    matchDate: (m.match_date ?? m.kickoff_at ?? null) as string | null,
    venue: (m.venue ?? null) as string | null,
    homeAway: (m.home_away ?? m.venue_type ?? null) as string | null,
    goalsFor: (m.goals_for ?? m.score_for ?? m.score_own ?? null) as number | null,
    goalsAgainst: (m.goals_against ?? m.score_against ?? m.score_opponent ?? null) as
      | number
      | null,
    status: (m.status ?? null) as string | null,
  };

  return (
    <AnalysisWorkspaceView
      workspace={workspace}
      title="Match Analysis"
      eyebrow="Match"
      hero={
        <div className="space-y-4">
          <MatchReadinessPanel matchId={id} />
          <TacticalReportView workspace={workspace} match={matchInfo} playerNames={playerNames} />
        </div>
      }
      exportView={{
        exporters,
        selectedExporterId,
        onSelectExporter: (ex) => setSelectedExporterId(ex.id),
        onExport: (ex) => {
          if (!primaryDocument) {
            setExportError("No report document available on the workspace.");
            setArtifact(null);
            setExportStatus("error");
            setExportProgress(0);
            return;
          }
          setExportError(null);
          setArtifact(null);
          setExportStatus("running");
          setExportProgress(50);
          try {
            // Use the ReportDocument already produced by the workspace.
            // No workspace rerun, no report regeneration. The resulting
            // ExportArtifact stays entirely in memory — no download,
            // no Blob, no file write.
            const next = runExporter(ex.id, primaryDocument);
            setArtifact(next);
            setHistory((h) => [next, ...h]);
            setExportStatus("done");
            setExportProgress(100);
          } catch (err) {
            setExportError(err instanceof Error ? err.message : String(err));
            setArtifact(null);
            setExportStatus("error");
            setExportProgress(0);
          }
        },
        status: exportStatus,
        progress: exportProgress,
        artifact,
        error: exportError,
        history,
      }}
    />
  );
}
