// Phase 10A — Match Analysis Application Integration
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

import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { getMatch, listEvents } from "@/lib/matches.functions";
import { qk } from "@/lib/query-keys";

import { createWorkspace } from "@/lib/workspace";
import { WorkspaceStatus } from "@/lib/workspace/core/workspace-types";
import type { AnalysisWorkspace } from "@/lib/workspace/core/workspace-result";
import type { RawMatchEventRow } from "@/lib/football-context";
import type { PeriodOrientationConfig } from "@/lib/pitch-orientation";

import {
  listExporters,
  runExporter,
  type ExporterDefinition,
  type ExportArtifact,
} from "@/lib/export-manager";

import { AnalysisWorkspaceView } from "@/components/integration";

export const Route = createFileRoute("/_authenticated/matches/$id/analysis")({
  head: () => ({
    meta: [
      { title: "Match Analysis — SHABANA FC" },
      { name: "description", content: "End-to-end match analysis workspace: analytics, intelligence, tactical profiles, coach insights, reports, and exports." },
      { property: "og:title", content: "Match Analysis — SHABANA FC" },
      { property: "og:description", content: "End-to-end match analysis workspace: analytics, intelligence, tactical profiles, coach insights, reports, and exports." },
    ],
  }),
  component: AnalysisPage,
});

const DEFAULT_ORIENTATION: PeriodOrientationConfig = {
  firstHalf: "btt",
  secondHalf: "ttb",
};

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

  const workspace: AnalysisWorkspace | null = useMemo(() => {
    if (!matchQ.data || !eventsQ.data) return null;
    const match = matchQ.data as { id: string; opponent_name?: string | null };
    const events = eventsQ.data as unknown as RawMatchEventRow[];
    const handle = createWorkspace({
      input: {
        events,
        orientation: DEFAULT_ORIENTATION,
        match: { id: match.id },
      },
      match: { matchId: match.id, opponent: match.opponent_name ?? undefined },
      analysisScope: { templates: ["match_report"] },
    });
    return handle.run();
  }, [matchQ.data, eventsQ.data]);

  // Export UI state — presentational only; dispatches through the
  // existing Export Manager against documents already present on the
  // workspace. No report regeneration.
  const exporters = useMemo<readonly ExporterDefinition[]>(() => listExporters(), []);
  const [selectedExporterId, setSelectedExporterId] = useState<string | undefined>(undefined);
  const [artifact, setArtifact] = useState<ExportArtifact | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [history, setHistory] = useState<ExportArtifact[]>([]);

  if (matchQ.isLoading || eventsQ.isLoading || !workspace) {
    return <div className="p-6 text-sm text-muted-foreground">Loading analysis workspace…</div>;
  }

  if (matchQ.error || eventsQ.error) {
    const msg = (matchQ.error ?? eventsQ.error) as Error;
    return <div className="p-6 text-sm text-destructive">{msg.message}</div>;
  }

  if (workspace.status === WorkspaceStatus.Failed) {
    return (
      <div className="p-6 text-sm text-destructive">
        Workspace failed{workspace.error?.stage ? ` at ${workspace.error.stage}` : ""}:{" "}
        {workspace.error?.message ?? "Unknown error"}
      </div>
    );
  }

  const documents = workspace.artifacts?.documents ?? [];
  const primaryDocument = documents[0];

  return (
    <AnalysisWorkspaceView
      workspace={workspace}
      title="Match Analysis"
      eyebrow="Match"
      exportView={{
        exporters,
        selectedExporterId,
        onSelectExporter: (ex) => setSelectedExporterId(ex.id),
        onExport: (ex) => {
          if (!primaryDocument) {
            setExportError("No report document available on the workspace.");
            setArtifact(null);
            return;
          }
          try {
            const next = runExporter(ex.id, primaryDocument);
            setArtifact(next);
            setExportError(null);
            setHistory((h) => [next, ...h]);
          } catch (err) {
            setExportError(err instanceof Error ? err.message : String(err));
            setArtifact(null);
          }
        },
        status: exportError ? "error" : artifact ? "success" : "idle",
        artifact,
        error: exportError,
        history,
      }}
    />
  );
}
