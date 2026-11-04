// Player Analysis — main view (replaces the old Player Comparison view).
//
// Two modes on one page:
//  - Individual Analysis: one card per selected player (radar + key stats +
//    detailed tables).
//  - Player Comparison: shared position radar + comparison table.
//
// Data: one squad-wide dataset fetched once via getPlayerAnalysisDataset;
// all filtering, metric derivation and normalization happen client-side in
// the pure engine. Statistics come exclusively from persisted match/event
// data — nothing is hardcoded.

import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getPlayerAnalysisDataset } from "@/lib/player-analysis.functions";
import {
  createPlayerAnalysisEngine,
  METRICS,
  templateForPosition,
  type AnalysisFilters,
  type PlayerAnalysis,
  type RadarScore,
} from "@/lib/player-analysis";
import { listSeasons } from "@/lib/seasons.functions";
import { LoadingRows } from "@/components/common/loading-state";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { AnalysisPlayerPicker } from "./analysis-player-picker";
import { AnalysisFilterBar } from "./analysis-filter-bar";
import { AnalysisRadar } from "./analysis-radar";
import { IndividualCard } from "./individual-card";
import { ComparisonSectionTable, SECTION_ORDER } from "./analysis-sections";
import { TouchHeatmap } from "./touch-heatmap";
import { AnalysisReportCapture } from "./analysis-report-capture";
import { MultiMatchClipProvider } from "@/components/matches/maps/video/multi-match-clip-provider";
import { useAnalysisExport } from "./use-analysis-export";
import { FileDown, LayoutGrid } from "lucide-react";
import type { DisplayMode } from "./metric-format";

type ViewMode = "individual" | "comparison";

export function PlayerAnalysisView({ initialPlayerIds = [] }: { initialPlayerIds?: string[] }) {
  const [view, setView] = useState<ViewMode>(initialPlayerIds.length > 1 ? "comparison" : "individual");
  const [selectedIds, setSelectedIds] = useState<string[]>(initialPlayerIds);
  const [display, setDisplay] = useState<DisplayMode>("per90");
  const [filters, setFilters] = useState<AnalysisFilters>({});


  const fetchDataset = useServerFn(getPlayerAnalysisDataset);
  const fetchSeasons = useServerFn(listSeasons);

  const datasetQuery = useQuery({
    queryKey: ["player-analysis", "dataset"],
    queryFn: () => fetchDataset(),
    // The dataset is large; the server cache is revision-checked, so a
    // 5-minute client stale window cannot serve stale numbers — it only
    // avoids re-downloading the payload on every tab/player switch.
    staleTime: 5 * 60_000,
  });
  const seasonsQuery = useQuery({
    queryKey: ["player-analysis", "seasons"],
    queryFn: () => fetchSeasons(),
    staleTime: 60_000,
  });

  const engine = useMemo(
    () => (datasetQuery.data ? createPlayerAnalysisEngine(datasetQuery.data, filters) : null),
    [datasetQuery.data, filters],
  );

  const players = useMemo(() => engine?.analyseAll() ?? [], [engine]);
  const selected: PlayerAnalysis[] = useMemo(
    () => selectedIds.map((id) => players.find((p) => p.playerId === id)).filter((p): p is PlayerAnalysis => !!p),
    [players, selectedIds],
  );

  // All hooks above this line must run unconditionally — the early returns
  // for loading/error/empty come AFTER every hook call.

  // Comparison template: shared position template when every selected player
  // maps to the same one; otherwise fall back to a generic template group.
  const templateIds = new Set(selected.map((p) => p.templateId));
  const comparisonTemplate = templateForPosition(selected[0]?.position ?? null);
  void templateIds;

  const radarData = useMemo(
    () => (engine && selected.length > 0 ? engine.radar(selected, comparisonTemplate) : null),
    [engine, selected, comparisonTemplate],
  );

  // Individual cards must be read against EACH player's own position template
  // (never a shared one), so strengths/development areas stay position-aware.
  const individualScores = useMemo(() => {
    const out = new Map<string, RadarScore[]>();
    if (!engine) return out;
    for (const p of selected) {
      const tpl = templateForPosition(p.position);
      out.set(p.playerId, engine.radar([p], tpl).series[0]?.scores ?? []);
    }
    return out;
  }, [engine, selected]);

  const radarSeries = selected.map((p, i) => ({
    id: p.playerId,
    label: p.name,
    scores: radarData?.series[i]?.scores ?? [],
  }));

  // Cover-page scope: the real active filters, resolved to readable labels.
  const reportScope = useMemo(() => {
    const seasonName = (seasonsQuery.data ?? []).find(
      (s: { id: string; name: string }) => s.id === filters.season_id,
    )?.name;
    const chips: string[] = [];
    if (seasonName) chips.push(`Season: ${seasonName}`);
    if (filters.competition_type) chips.push(`Competition: ${filters.competition_type}`);
    if (filters.official_only) chips.push("Official matches only");
    if (filters.venue_type) chips.push(filters.venue_type === "home" ? "Home only" : "Away only");
    if (filters.date_from) chips.push(`From ${filters.date_from}`);
    if (filters.date_to) chips.push(`To ${filters.date_to}`);
    if (filters.match_ids && filters.match_ids.length > 0)
      chips.push(`${filters.match_ids.length} selected match(es)`);
    if (filters.half && filters.half !== "all")
      chips.push(filters.half === "first_half" ? "First half only" : "Second half only");
    return {
      label: chips.length === 0 ? "All recorded matches" : "Filtered scope",
      filters: chips,
      matchCount: engine?.scope.matches.length ?? 0,
    };
  }, [filters, seasonsQuery.data, engine]);

  const exporter = useAnalysisExport({
    selected,
    radarSeries,
    display,
    scope: reportScope,
    templateLabel: comparisonTemplate.label,
  });

  if (datasetQuery.isPending) return <LoadingRows />;
  if (datasetQuery.isError)
    return (
      <ErrorState
        message={
          datasetQuery.error instanceof Error
            ? datasetQuery.error.message
            : "Failed to load match data."
        }
      />
    );

  if (players.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No player data"
        description="No matches or participations match the current filters."
      />
    );
  }

  // Metric ids per section limited to ids present in at least one player.
  const sectionMetricIds = (sectionKey: string): string[] =>
    METRICS.filter(
      (m) =>
        m.section === sectionKey &&
        selected.some((p) => p.metrics[m.id]?.raw != null),
    ).map((m) => m.id);

  // Clip playback is provided once for the whole page: event maps inside the
  // individual cards open the shared clip player, and video source rows are
  // fetched lazily per match only when a clip is actually requested.
  const clipRoster = new Map(
    (datasetQuery.data?.players ?? []).map((p) => [
      p.id,
      {
        id: p.id,
        full_name: p.display_name,
        jersey_number: p.jersey_number,
        primary_position: p.primary_position,
        photo_path: null,
      },
    ]),
  );

  return (
    <MultiMatchClipProvider roster={clipRoster}>
    <div className="flex flex-col gap-5">
      {/* Controls */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* View mode */}
          <div className="flex rounded-md border p-0.5" role="group" aria-label="View mode">
            {(
              [
                ["individual", "Individual Analysis"],
                ["comparison", "Compare Players"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={cn(
                  "rounded px-3 py-1 text-xs font-medium transition-colors",
                  view === key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Display mode */}
          <div className="flex rounded-md border p-0.5" role="group" aria-label="Display mode">
            {(
              [
                ["per90", "Per 90"],
                ["total", "Total"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDisplay(key)}
                className={cn(
                  "rounded px-3 py-1 text-xs font-medium transition-colors",
                  display === key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Export */}
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={selected.length === 0 || exporter.busy !== null}
              onClick={() => exporter.startExport("auto")}
              title={
                selected.length > 1
                  ? "Comparison report for all selected players"
                  : "Individual player report"
              }
            >
              <FileDown className="mr-1 h-3.5 w-3.5" />
              {exporter.busy
                ? "Exporting…"
                : selected.length > 1
                  ? `Comparison PDF (${selected.length})`
                  : "Player PDF Report"}
            </Button>
            {view === "comparison" && (
              <Button
                size="sm"
                variant="outline"
                disabled={selected.length === 0 || exporter.busy !== null}
                onClick={() => exporter.startExport("cards")}
                title="A4 landscape, 2×2 player cards per page"
              >
                <LayoutGrid className="mr-1 h-3.5 w-3.5" />
                Squad Cards
              </Button>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <AnalysisPlayerPicker
              players={players.map((p) => ({
                id: p.playerId,
                name: p.name,
                position: p.position,
              }))}
              selected={selectedIds}
              onChange={setSelectedIds}
              placeholder="Select players"
            />
          </div>
        </div>

        <AnalysisFilterBar
          filters={filters}
          onChange={setFilters}
          matches={datasetQuery.data?.matches ?? []}
          seasons={(seasonsQuery.data ?? []).map((s: { id: string; name: string }) => ({
            id: s.id,
            name: s.name,
          }))}
        />
      </div>

      {selected.length === 0 ? (
        <EmptyState
          icon={Users}
          title={view === "individual" ? "Select one or more players" : "Select two or more players"}
          description="Use the player picker above to build a profile or a comparison."
        />
      ) : view === "individual" ? (
        <div className="flex flex-col gap-5">
          {selected.map((p) => {
            const tpl = templateForPosition(p.position);
            const scores = individualScores.get(p.playerId) ?? [];
            return (
              <IndividualCard
                key={p.playerId}
                player={p}
                template={tpl}
                scores={scores}
                mode={display}
                dataset={datasetQuery.data!}
                matches={engine?.scope.matches ?? []}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Shared radar */}
          <section className="rounded-lg border bg-card">
            <header className="flex flex-wrap items-baseline gap-x-3 border-b px-4 py-3">
              <h3 className="text-base font-semibold">Comparison Radar</h3>
              <span className="text-xs text-muted-foreground">
                {comparisonTemplate.label} · normalized 0–100{" "}
                {templateIds.size > 1 && "· players map to different position templates"}
              </span>
            </header>
            <div className="mx-auto max-w-[520px] px-4 py-4">
              <AnalysisRadar series={radarSeries} />
            </div>
          </section>

          {/* Comparison tables */}
          <div className="flex flex-col gap-4">
            {SECTION_ORDER.map((sec) => (
              <ComparisonSectionTable
                key={sec.key}
                label={sec.label}
                metricIds={sectionMetricIds(sec.key)}
                players={selected}
                mode={display}
              />
            ))}
          </div>

          {/* Individual heatmaps */}
          <section className="rounded-lg border bg-card">
            <header className="border-b px-4 py-3">
              <h3 className="text-base font-semibold">Individual Heatmaps</h3>
            </header>
            <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 xl:grid-cols-3">
              {selected.map((p) => (
                <div key={p.playerId}>
                  <p className="mb-1 text-xs font-medium">{p.name}</p>
                  <TouchHeatmap events={p.events} />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Off-screen capture pass for PDF exports */}
      {exporter.job && (
        <AnalysisReportCapture
          players={exporter.job.players}
          combined={exporter.job.combined}
          onDone={exporter.finishCapture}
        />
      )}
    </div>
    </MultiMatchClipProvider>
  );
}
