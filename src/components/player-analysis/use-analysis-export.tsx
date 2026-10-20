// Export wiring for Player Analysis.
//
// One capture pass mounts the real radars / touch maps off-screen, then the
// rasterized images are handed to the pdfmake report builders.
//
// Report routing is decided by the SELECTION, not by the on-screen view mode:
//   1 player   → Individual Player Report
//   2+ players → Player Comparison Report
// The "exactly one player" rule therefore applies only to the individual
// report, and never blocks a multi-player comparison.

import { useCallback, useState } from "react";
import { toast } from "sonner";

import type { PlayerAnalysis, RadarScore } from "@/lib/player-analysis";
import { useClubBranding } from "@/hooks/use-club-branding";
import { fetchLogoDataUrl } from "@/lib/wellness-report-pdf";
import type { AnalysisReportScope } from "@/lib/player-analysis-pdf";
import type { DisplayMode } from "./metric-format";
import type { CaptureResult } from "./analysis-report-capture";

/** What the user asked for. "auto" lets the selection decide. */
export type ExportRequest = "auto" | "cards";
export type ReportKind = "individual" | "comparison" | "cards";

export interface CaptureJob {
  kind: ReportKind;
  players: {
    playerId: string;
    label: string;
    scores: RadarScore[];
    events: PlayerAnalysis["events"];
  }[];
  combined?: { id: string; label: string; scores: RadarScore[] }[];
}

/**
 * Pure routing rule — the single place that decides which report runs.
 * Returns null when the selection cannot produce a report.
 */
export function resolveReportKind(request: ExportRequest, selectedCount: number): ReportKind | null {
  if (selectedCount === 0) return null;
  if (request === "cards") return "cards";
  return selectedCount === 1 ? "individual" : "comparison";
}

export function useAnalysisExport(opts: {
  selected: PlayerAnalysis[];
  radarSeries: { id: string; label: string; scores: RadarScore[] }[];
  display: DisplayMode;
  scope: AnalysisReportScope;
  templateLabel: string;
}) {
  const { selected, radarSeries, display, scope, templateLabel } = opts;
  const branding = useClubBranding();
  const [job, setJob] = useState<CaptureJob | null>(null);
  const [busy, setBusy] = useState<ReportKind | null>(null);

  const getBranding = useCallback(async () => {
    return {
      clubName: branding.name || "SHABANA FC",
      logoDataUrl: branding.logoUrl ? await fetchLogoDataUrl(branding.logoUrl) : null,
    };
  }, [branding]);

  const startExport = useCallback(
    (request: ExportRequest) => {
      const kind = resolveReportKind(request, selected.length);
      if (!kind) {
        toast.info("Select at least one player to export a report.");
        return;
      }
      setBusy(kind);
      setJob({
        kind,
        players: selected.map((p) => ({
          playerId: p.playerId,
          label: p.name,
          scores: radarSeries.find((s) => s.id === p.playerId)?.scores ?? [],
          events: p.events,
        })),
        ...(kind === "comparison"
          ? {
              combined: selected.map((p) => ({
                id: p.playerId,
                label: p.name,
                scores: radarSeries.find((s) => s.id === p.playerId)?.scores ?? [],
              })),
            }
          : {}),
      });
    },
    [selected, radarSeries],
  );

  const finishCapture = useCallback(
    (out: CaptureResult) => {
      const current = job;
      setJob(null);
      if (!current) return;
      const byId = new Map(out.players.map((o) => [o.playerId, o]));
      const scoresById = new Map(radarSeries.map((s) => [s.id, s.scores]));
      void (async () => {
        try {
          const mod = await import("@/lib/player-analysis-pdf");
          const brand = await getBranding();
          if (current.kind === "individual") {
            const p = selected[0]!;
            const img = byId.get(p.playerId);
            await mod.downloadIndividualAnalysisPdf({
              player: p,
              radar: scoresById.get(p.playerId) ?? [],
              mode: display,
              scope,
              radarImage: img?.radar ?? null,
              heatmapImage: img?.heatmap ?? null,
              branding: brand,
            });
            toast.success("Individual player report downloaded.");
          } else if (current.kind === "comparison") {
            await mod.downloadComparisonAnalysisPdf({
              players: selected,
              mode: display,
              scope,
              branding: brand,
              radarScores: scoresById,
              radarImage: out.combinedRadar,
              radarPalette: out.palette,
              heatmapImages: new Map(
                out.players
                  .filter((o) => o.heatmap)
                  .map((o) => [o.playerId, o.heatmap!] as const),
              ),
              templateLabel,
            });
            toast.success(`Comparison report downloaded (${selected.length} players).`);
          } else {
            await mod.downloadSquadCardsPdf({
              players: selected,
              mode: display,
              scope,
              radarImages: new Map(
                out.players.filter((o) => o.radar).map((o) => [o.playerId, o.radar!] as const),
              ),
              branding: brand,
            });
            toast.success("Squad cards downloaded.");
          }
        } catch (err) {
          toast.error("Export failed", { description: String(err) });
        } finally {
          setBusy(null);
        }
      })();
    },
    [job, selected, radarSeries, display, scope, templateLabel, getBranding],
  );

  return { job, busy, startExport, finishCapture };
}
